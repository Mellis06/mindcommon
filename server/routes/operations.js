const express = require("express");
const mongoose = require("mongoose");
const CommunityMembership = require("../models/CommunityMembership");
const GovernanceMeeting = require("../models/GovernanceMeeting");
const GovernanceAttendance = require("../models/GovernanceAttendance");
const GovernanceResolution = require("../models/GovernanceResolution");
const GovernanceActionItem = require("../models/GovernanceActionItem");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  createMeetingSchema,
  scheduleMeetingSchema,
  cancelMeetingSchema,
  attendanceBatchSchema,
  meetingMinutesSchema,
  resolutionCreateSchema,
  actionItemCreateSchema,
  actionItemUpdateSchema
} = require("../validation/schemas");
const { recordAudit } = require("../services/audit");
const {
  getCommunityPolicy,
  getOperationsSettings,
  defaultOperationsSettings
} = require("../services/communityPolicy");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated);

const DECISION_METHODS = ["deliberation", "consensus", "election", "appointment", "other"];

function isModerator(user) {
  return ["reviewer", "admin"].includes(user.role);
}

function validId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function normaliseKey(value) {
  return String(value || "").trim().toLocaleLowerCase();
}

async function requireCommunityMembership(user, communityKey) {
  if (isModerator(user)) return true;
  const membership = await CommunityMembership.exists({
    userId: user._id,
    communityKey: normaliseKey(communityKey),
    status: "active"
  });
  return Boolean(membership);
}

async function accessibleCommunityKeys(user) {
  if (isModerator(user)) return null;
  const memberships = await CommunityMembership.find({
    userId: user._id,
    status: "active"
  }).distinct("communityKey");
  return memberships;
}

function policyConfigurationAtVersion(policy, version) {
  if (!policy || !version) return null;
  if (Number(policy.activeVersion) === Number(version)) return policy.activeConfiguration || null;
  const history = (policy.history || []).find((entry) => Number(entry.version) === Number(version));
  return history ? history.configuration : null;
}

function operationsSettingsAtVersion(policy, version) {
  const configuration = policyConfigurationAtVersion(policy, version);
  return {
    ...defaultOperationsSettings(),
    ...((configuration && configuration.operations) || {})
  };
}

function decisionMethodsAtVersion(policy, version) {
  const configuration = policyConfigurationAtVersion(policy, version);
  const methods = configuration && configuration.decisionMaking && configuration.decisionMaking.allowedMethods;
  return Array.isArray(methods) && methods.length ? methods : DECISION_METHODS;
}

function safeMeeting(meeting, counts, creatorName, currentUserId) {
  return {
    id: meeting._id.toString(),
    communityName: meeting.communityName,
    communityKey: meeting.communityKey,
    title: meeting.title,
    purpose: meeting.purpose,
    startsAt: meeting.startsAt,
    endsAt: meeting.endsAt,
    format: meeting.format,
    venueDetails: meeting.venueDetails || "",
    agendaItems: meeting.agendaItems || [],
    status: meeting.status,
    policyVersion: Number(meeting.policyVersion || 0),
    createdByName: creatorName || "Community member",
    createdByMe: Boolean(meeting.createdBy && currentUserId &&
      (meeting.createdBy._id || meeting.createdBy).toString() === currentUserId.toString()),
    scheduledAt: meeting.scheduledAt || null,
    attendanceFinalizedAt: meeting.attendanceFinalizedAt || null,
    minutesSummary: meeting.minutesSummary || "",
    completedAt: meeting.completedAt || null,
    cancellationNote: meeting.cancellationNote || "",
    attendanceCounts: counts || { total: 0, present: 0, apology: 0, absent: 0, observer: 0 },
    createdAt: meeting.createdAt,
    updatedAt: meeting.updatedAt
  };
}

function tallyAttendance(records) {
  const counts = { total: records.length, present: 0, apology: 0, absent: 0, observer: 0 };
  for (const record of records) {
    switch (record.status) {
      case "present": counts.present += 1; break;
      case "apology": counts.apology += 1; break;
      case "absent": counts.absent += 1; break;
      case "observer": counts.observer += 1; break;
      default: break;
    }
  }
  return counts;
}

async function loadMeetingAttendanceCounts(meetingIds) {
  if (!meetingIds.length) return new Map();
  const rows = await GovernanceAttendance.aggregate([
    { $match: { meetingId: { $in: meetingIds } } },
    { $group: { _id: { meetingId: "$meetingId", status: "$status" }, count: { $sum: 1 } } }
  ]);
  const counts = new Map();
  for (const row of rows) {
    const id = row._id.meetingId.toString();
    if (!counts.has(id)) counts.set(id, { total: 0, present: 0, apology: 0, absent: 0, observer: 0 });
    const entry = counts.get(id);
    entry.total += row.count;
    entry[row._id.status] = row.count;
  }
  return counts;
}

function publicAction(action, ownerName, currentUserId, moderator) {
  const latest = Array.isArray(action.updates) && action.updates.length
    ? action.updates[action.updates.length - 1]
    : null;
  const populatedOwnerId = action.ownerUserId && action.ownerUserId._id
    ? action.ownerUserId._id
    : action.ownerUserId;
  const ownerId = populatedOwnerId.toString();
  return {
    id: action._id.toString(),
    meetingId: action.meetingId.toString(),
    resolutionId: action.resolutionId.toString(),
    communityName: action.communityName,
    communityKey: action.communityKey,
    title: action.title,
    description: action.description,
    ownerUserId: ownerId,
    ownerName: ownerName || "Community member",
    dueAt: action.dueAt,
    status: action.status,
    latestUpdate: latest ? {
      status: latest.status,
      note: latest.note,
      updatedAt: latest.updatedAt
    } : null,
    updates: (action.updates || []).map((update) => ({
      status: update.status,
      note: update.note,
      updatedAt: update.updatedAt
    })),
    canUpdate: ownerId === currentUserId.toString() || Boolean(moderator),
    canModerate: Boolean(moderator),
    createdAt: action.createdAt,
    completedAt: action.completedAt || null
  };
}

// GET /meetings — members see their active community meetings; moderators can filter or view all.
router.get("/meetings", async (req, res, next) => {
  try {
    const requestedKey = req.query.communityKey ? normaliseKey(req.query.communityKey) : "";
    let filter = {};
    if (requestedKey) {
      if (!(await requireCommunityMembership(req.user, requestedKey))) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "You need active membership in this community to view its operations." });
      }
      filter.communityKey = requestedKey;
    } else if (!isModerator(req.user)) {
      const keys = await accessibleCommunityKeys(req.user);
      filter.communityKey = { $in: keys || [] };
    }

    const meetings = await GovernanceMeeting.find(filter)
      .sort({ startsAt: -1, createdAt: -1 })
      .limit(200)
      .populate("createdBy", "name")
      .lean();
    const counts = await loadMeetingAttendanceCounts(meetings.map((meeting) => meeting._id));

    res.json({
      meetings: meetings.map((meeting) => safeMeeting(
        meeting,
        counts.get(meeting._id.toString()),
        meeting.createdBy && meeting.createdBy.name,
        req.user._id
      ))
    });
  } catch (error) {
    next(error);
  }
});

// A member proposes a meeting. A reviewer/admin can create a scheduled meeting directly.
router.post("/meetings", validateBody(createMeetingSchema), async (req, res, next) => {
  try {
    const values = req.validatedBody;
    const communityKey = normaliseKey(values.communityName);
    if (!(await requireCommunityMembership(req.user, communityKey))) {
      return res.status(403).json({ error: "ACTIVE_MEMBERSHIP_REQUIRED", message: "Only an active community member or authorised moderator can propose a meeting." });
    }

    const start = new Date(values.startsAt);
    const end = new Date(values.endsAt);
    const now = new Date();
    if (start <= now) {
      return res.status(400).json({ error: "MEETING_MUST_BE_FUTURE", message: "A meeting must be proposed for a future date and time." });
    }

    const policy = await getCommunityPolicy(communityKey);
    const settings = operationsSettingsAtVersion(policy, policy ? policy.activeVersion : 0);
    if (settings.agendaRequired && values.agendaItems.length === 0) {
      return res.status(400).json({ error: "AGENDA_REQUIRED", message: "The active community operations policy requires an agenda." });
    }

    const moderator = isModerator(req.user);
    if (moderator && settings.minimumMeetingNoticeHours !== null) {
      const noticeHours = (start.getTime() - now.getTime()) / 3600000;
      if (noticeHours < settings.minimumMeetingNoticeHours) {
        return res.status(400).json({
          error: "INSUFFICIENT_MEETING_NOTICE",
          message: "The proposed start time does not meet the community's minimum meeting notice period."
        });
      }
    }

    const meeting = await GovernanceMeeting.create({
      communityName: values.communityName.trim(),
      communityKey,
      title: values.title,
      purpose: values.purpose,
      startsAt: start,
      endsAt: end,
      format: values.format,
      venueDetails: values.venueDetails,
      agendaItems: values.agendaItems.map((item, index) => ({ ...item, position: index + 1 })),
      status: moderator ? "scheduled" : "proposed",
      policyVersion: policy ? policy.activeVersion : 0,
      createdBy: req.user._id,
      ...(moderator ? { scheduledBy: req.user._id, scheduledAt: now } : {})
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: moderator ? "operations.meeting_scheduled" : "operations.meeting_proposed",
      resourceType: "governance_meeting",
      resourceId: meeting._id.toString(),
      details: { communityKey, status: meeting.status, policyVersion: meeting.policyVersion }
    });

    res.status(201).json({
      meeting: safeMeeting(meeting.toObject(), null, req.user.name, req.user._id),
      message: moderator ? "Meeting scheduled." : "Meeting proposal submitted for community review."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/meetings/:id/schedule", requireRole("reviewer", "admin"), validateBody(scheduleMeetingSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The meeting ID is invalid." });
    const meeting = await GovernanceMeeting.findById(req.params.id);
    if (!meeting || meeting.status !== "proposed") {
      return res.status(409).json({ error: "MEETING_NOT_PROPOSABLE", message: "Only a proposed meeting can be scheduled." });
    }

    const start = new Date(req.validatedBody.startsAt);
    const end = new Date(req.validatedBody.endsAt);
    const now = new Date();
    if (start <= now) return res.status(400).json({ error: "MEETING_MUST_BE_FUTURE", message: "A meeting must be scheduled for a future date and time." });

    const policy = await getCommunityPolicy(meeting.communityKey);
    const policyVersion = policy ? policy.activeVersion : 0;
    const settings = operationsSettingsAtVersion(policy, policyVersion);
    const agendaItems = req.validatedBody.agendaItems
      ? req.validatedBody.agendaItems.map((item, index) => ({ ...item, position: index + 1 }))
      : meeting.agendaItems;

    if (settings.agendaRequired && !agendaItems.length) {
      return res.status(400).json({ error: "AGENDA_REQUIRED", message: "The active community operations policy requires an agenda before scheduling." });
    }

    const noticeHours = (start.getTime() - now.getTime()) / 3600000;
    if (settings.minimumMeetingNoticeHours !== null && noticeHours < settings.minimumMeetingNoticeHours) {
      return res.status(400).json({
        error: "INSUFFICIENT_MEETING_NOTICE",
        message: "The requested time does not meet the community's minimum meeting notice period."
      });
    }

    const updated = await GovernanceMeeting.findOneAndUpdate(
      { _id: meeting._id, status: "proposed" },
      {
        $set: {
          startsAt: start,
          endsAt: end,
          format: req.validatedBody.format,
          venueDetails: req.validatedBody.venueDetails,
          agendaItems,
          status: "scheduled",
          policyVersion,
          scheduledBy: req.user._id,
          scheduledAt: now
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "MEETING_STATUS_CHANGED", message: "This meeting was already scheduled or cancelled." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: meeting.createdBy,
      action: "operations.meeting_scheduled",
      resourceType: "governance_meeting",
      resourceId: meeting._id.toString(),
      details: { policyVersion }
    });

    res.json({ meeting: safeMeeting(updated.toObject(), null, "Community member", req.user._id), message: "Meeting scheduled under the current community policy." });
  } catch (error) {
    next(error);
  }
});

router.post("/meetings/:id/cancel", validateBody(cancelMeetingSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The meeting ID is invalid." });
    const meeting = await GovernanceMeeting.findById(req.params.id);
    if (!meeting || !["proposed", "scheduled"].includes(meeting.status)) {
      return res.status(409).json({ error: "MEETING_NOT_CANCELLABLE", message: "Only a proposed or scheduled meeting can be cancelled." });
    }
    const creator = meeting.createdBy.toString() === req.user._id.toString();
    if (!creator && !isModerator(req.user)) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only the proposer or an authorised moderator can cancel this meeting." });
    }

    const updated = await GovernanceMeeting.findOneAndUpdate(
      { _id: meeting._id, status: { $in: ["proposed", "scheduled"] } },
      { $set: { status: "cancelled", cancellationNote: req.validatedBody.note, cancelledBy: req.user._id, cancelledAt: new Date() } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "MEETING_STATUS_CHANGED", message: "This meeting was already updated." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: meeting.createdBy,
      action: "operations.meeting_cancelled",
      resourceType: "governance_meeting",
      resourceId: meeting._id.toString(),
      details: { status: updated.status }
    });
    res.json({ meeting: { id: updated._id.toString(), status: updated.status } });
  } catch (error) {
    next(error);
  }
});

// Individual attendance is restricted to authorised moderators. Members receive aggregate counts only.
router.get("/meetings/:id/attendance", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The meeting ID is invalid." });
    const meeting = await GovernanceMeeting.findById(req.params.id).lean();
    if (!meeting) return res.status(404).json({ error: "MEETING_NOT_FOUND", message: "Meeting not found." });
    if (!(await requireCommunityMembership(req.user, meeting.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "You need active community membership to view this meeting." });
    }

    const filter = { meetingId: meeting._id };
    if (!isModerator(req.user)) filter.userId = req.user._id;
    const records = await GovernanceAttendance.find(filter)
      .sort({ status: 1 })
      .populate("userId", "name")
      .lean();
    const allRecords = isModerator(req.user)
      ? records
      : await GovernanceAttendance.find({ meetingId: meeting._id }).lean();

    res.json({
      counts: tallyAttendance(allRecords),
      attendanceFinalizedAt: meeting.attendanceFinalizedAt || null,
      records: isModerator(req.user) ? records.map((record) => ({
        userId: record.userId && record.userId._id ? record.userId._id.toString() : "",
        name: record.userId && record.userId.name ? record.userId.name : "Former community member",
        status: record.status,
        recordedAt: record.recordedAt
      })) : records.map((record) => ({
        userId: req.user._id.toString(),
        status: record.status
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/meetings/:id/attendance", requireRole("reviewer", "admin"), validateBody(attendanceBatchSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The meeting ID is invalid." });
    const meeting = await GovernanceMeeting.findById(req.params.id);
    if (!meeting || meeting.status !== "scheduled") {
      return res.status(409).json({ error: "MEETING_NOT_SCHEDULED", message: "Attendance can only be finalised for a scheduled meeting." });
    }

    const activeMemberships = await CommunityMembership.find({
      communityKey: meeting.communityKey,
      status: "active"
    }).select("userId").lean();
    const activeIds = new Set(activeMemberships.map((membership) => membership.userId.toString()));
    const submittedIds = new Set(req.validatedBody.records.map((record) => record.userId.toLowerCase()));
    const unknown = Array.from(submittedIds).filter((id) => !activeIds.has(id));
    const missing = Array.from(activeIds).filter((id) => !submittedIds.has(id));
    if (unknown.length || missing.length) {
      return res.status(400).json({
        error: "ATTENDANCE_ROSTER_INCOMPLETE",
        message: "The attendance register must contain each currently active community member exactly once.",
        missingCount: missing.length,
        unknownCount: unknown.length
      });
    }

    const now = new Date();
    const operations = req.validatedBody.records.map((record) => ({
      updateOne: {
        filter: { meetingId: meeting._id, userId: record.userId },
        update: {
          $set: {
            communityKey: meeting.communityKey,
            status: record.status,
            recordedBy: req.user._id,
            recordedAt: now
          },
          $setOnInsert: {
            meetingId: meeting._id,
            userId: record.userId
          },
          $push: {
            history: {
              status: record.status,
              changedBy: req.user._id,
              changedAt: now
            }
          }
        },
        upsert: true
      }
    }));

    await GovernanceAttendance.bulkWrite(operations, { ordered: true });
    const updatedMeeting = await GovernanceMeeting.findByIdAndUpdate(
      meeting._id,
      { $set: { attendanceFinalizedBy: req.user._id, attendanceFinalizedAt: now } },
      { new: true }
    );

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "operations.attendance_finalized",
      resourceType: "governance_meeting",
      resourceId: meeting._id.toString(),
      details: { recordedMembers: req.validatedBody.records.length }
    });

    res.json({
      attendanceFinalizedAt: updatedMeeting.attendanceFinalizedAt,
      counts: tallyAttendance(req.validatedBody.records),
      message: "Attendance register saved and finalised."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/meetings/:id/minutes", requireRole("reviewer", "admin"), validateBody(meetingMinutesSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The meeting ID is invalid." });
    const meeting = await GovernanceMeeting.findById(req.params.id);
    if (!meeting || meeting.status !== "scheduled") {
      return res.status(409).json({ error: "MEETING_NOT_SCHEDULED", message: "Minutes can only be published for a scheduled meeting." });
    }

    const settings = await getOperationsSettings(meeting.communityKey, meeting.policyVersion);
    const minutesSummary = req.validatedBody.minutesSummary || "";
    if (settings.minutesRequired && minutesSummary.trim().length < 40) {
      return res.status(400).json({
        error: "MINUTES_REQUIRED",
        message: "The active community policy requires a substantive public minutes summary."
      });
    }
    if (settings.attendanceRecordRequired && !meeting.attendanceFinalizedAt) {
      return res.status(409).json({
        error: "ATTENDANCE_NOT_FINALISED",
        message: "The community policy requires the attendance register to be finalised before the meeting can be completed."
      });
    }

    const updated = await GovernanceMeeting.findOneAndUpdate(
      { _id: meeting._id, status: "scheduled" },
      {
        $set: {
          status: "completed",
          minutesSummary,
          minutesPublishedBy: req.user._id,
          minutesPublishedAt: minutesSummary ? new Date() : null,
          completedBy: req.user._id,
          completedAt: new Date()
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "MEETING_STATUS_CHANGED", message: "This meeting was already completed or cancelled." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: meeting.createdBy,
      action: "operations.meeting_completed",
      resourceType: "governance_meeting",
      resourceId: meeting._id.toString(),
      details: { minutesPublished: Boolean(minutesSummary) }
    });
    res.json({ meeting: { id: updated._id.toString(), status: updated.status, minutesPublishedAt: updated.minutesPublishedAt || null } });
  } catch (error) {
    next(error);
  }
});

// A recorded resolution must be linked to a completed meeting and its agenda under the policy version used for that meeting.
router.get("/resolutions", async (req, res, next) => {
  try {
    const requestedKey = req.query.communityKey ? normaliseKey(req.query.communityKey) : "";
    let filter = {};
    if (requestedKey) {
      if (!(await requireCommunityMembership(req.user, requestedKey))) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "You need active membership in this community to view resolutions." });
      }
      filter.communityKey = requestedKey;
    } else if (!isModerator(req.user)) {
      const keys = await accessibleCommunityKeys(req.user);
      filter.communityKey = { $in: keys || [] };
    }

    const resolutions = await GovernanceResolution.find(filter)
      .sort({ recordedAt: -1 })
      .limit(300)
      .populate("recordedBy", "name")
      .lean();
    res.json({
      resolutions: resolutions.map((resolution) => ({
        id: resolution._id.toString(),
        meetingId: resolution.meetingId.toString(),
        communityName: resolution.communityName,
        communityKey: resolution.communityKey,
        policyVersion: resolution.policyVersion,
        agendaItemTitle: resolution.agendaItemTitle || "",
        title: resolution.title,
        publicSummary: resolution.publicSummary,
        decisionMethod: resolution.decisionMethod,
        outcome: resolution.outcome,
        recordedByName: resolution.recordedBy && resolution.recordedBy.name ? resolution.recordedBy.name : "Moderator",
        recordedAt: resolution.recordedAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/meetings/:id/resolutions", requireRole("reviewer", "admin"), validateBody(resolutionCreateSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The meeting ID is invalid." });
    const meeting = await GovernanceMeeting.findById(req.params.id);
    if (!meeting || meeting.status !== "completed") {
      return res.status(409).json({ error: "MEETING_NOT_COMPLETED", message: "Resolutions can only be recorded after the meeting has been completed." });
    }

    const configuration = await getCommunityPolicy(meeting.communityKey);
    const allowedMethods = decisionMethodsAtVersion(configuration, meeting.policyVersion);
    const values = req.validatedBody;
    if (!allowedMethods.includes(values.decisionMethod)) {
      return res.status(400).json({ error: "POLICY_DECISION_METHOD_NOT_ALLOWED", message: "This decision method is not permitted by the policy version used for the meeting." });
    }

    const settings = operationsSettingsAtVersion(configuration, meeting.policyVersion);
    const agendaTitle = values.agendaItemTitle.trim();
    if (settings.resolutionsRequireAgendaItem) {
      const exists = agendaTitle && meeting.agendaItems.some((item) => item.title.trim().toLocaleLowerCase() === agendaTitle.toLocaleLowerCase());
      if (!exists) {
        return res.status(400).json({ error: "AGENDA_ITEM_REQUIRED", message: "The resolution must refer to an item in the published meeting agenda." });
      }
    }

    const resolution = await GovernanceResolution.create({
      meetingId: meeting._id,
      communityName: meeting.communityName,
      communityKey: meeting.communityKey,
      policyVersion: meeting.policyVersion,
      agendaItemTitle: agendaTitle,
      title: values.title,
      publicSummary: values.publicSummary,
      decisionMethod: values.decisionMethod,
      outcome: values.outcome,
      recordedBy: req.user._id
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "operations.resolution_recorded",
      resourceType: "governance_resolution",
      resourceId: resolution._id.toString(),
      details: { outcome: resolution.outcome, decisionMethod: resolution.decisionMethod, policyVersion: resolution.policyVersion }
    });

    res.status(201).json({ resolution: { id: resolution._id.toString(), title: resolution.title, outcome: resolution.outcome } });
  } catch (error) {
    next(error);
  }
});

router.get("/members", async (req, res, next) => {
  try {
    const communityKey = normaliseKey(req.query.communityKey);
    if (!communityKey) return res.status(400).json({ error: "COMMUNITY_REQUIRED", message: "A community key is required." });
    if (!(await requireCommunityMembership(req.user, communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Only active community members can view the community operations directory." });
    }

    const memberships = await CommunityMembership.find({ communityKey, status: "active" })
      .populate("userId", "name")
      .sort({ createdAt: 1 })
      .lean();
    res.json({
      members: memberships.filter((membership) => membership.userId).map((membership) => ({
        userId: membership.userId._id.toString(),
        name: membership.userId.name || "Community member",
        participationType: membership.participationType
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.get("/actions", async (req, res, next) => {
  try {
    const requestedKey = req.query.communityKey ? normaliseKey(req.query.communityKey) : "";
    let filter = {};
    if (requestedKey) {
      if (!(await requireCommunityMembership(req.user, requestedKey))) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "You need active membership in this community to view action items." });
      }
      filter.communityKey = requestedKey;
    } else if (!isModerator(req.user)) {
      const keys = await accessibleCommunityKeys(req.user);
      filter.communityKey = { $in: keys || [] };
    }

    const actions = await GovernanceActionItem.find(filter)
      .sort({ dueAt: 1, createdAt: -1 })
      .limit(500)
      .populate("ownerUserId", "name")
      .lean();
    res.json({
      actions: actions.map((action) => publicAction(
        action,
        action.ownerUserId && action.ownerUserId.name,
        req.user._id.toString(),
        isModerator(req.user)
      ))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/resolutions/:id/actions", requireRole("reviewer", "admin"), validateBody(actionItemCreateSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The resolution ID is invalid." });
    const resolution = await GovernanceResolution.findById(req.params.id);
    if (!resolution) return res.status(404).json({ error: "RESOLUTION_NOT_FOUND", message: "Resolution not found." });

    const ownerUserId = new mongoose.Types.ObjectId(req.validatedBody.ownerUserId);
    const membership = await CommunityMembership.findOne({
      communityKey: resolution.communityKey,
      userId: ownerUserId,
      status: "active"
    });
    if (!membership) {
      return res.status(400).json({ error: "ACTION_OWNER_NOT_ACTIVE", message: "The action owner must have active membership in the resolution's community." });
    }

    const action = await GovernanceActionItem.create({
      meetingId: resolution.meetingId,
      resolutionId: resolution._id,
      communityName: resolution.communityName,
      communityKey: resolution.communityKey,
      policyVersion: resolution.policyVersion,
      title: req.validatedBody.title,
      description: req.validatedBody.description,
      ownerUserId,
      dueAt: new Date(req.validatedBody.dueAt),
      status: "open",
      assignedBy: req.user._id,
      updates: [{
        status: "open",
        note: "Action assigned from a recorded community resolution.",
        updatedBy: req.user._id,
        updatedAt: new Date()
      }]
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: action.ownerUserId,
      action: "operations.action_assigned",
      resourceType: "governance_action_item",
      resourceId: action._id.toString(),
      details: { resolutionId: resolution._id.toString(), policyVersion: action.policyVersion }
    });

    res.status(201).json({ action: { id: action._id.toString(), title: action.title, status: action.status } });
  } catch (error) {
    next(error);
  }
});

router.post("/actions/:id/update", validateBody(actionItemUpdateSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The action item ID is invalid." });
    const action = await GovernanceActionItem.findById(req.params.id);
    if (!action) return res.status(404).json({ error: "ACTION_NOT_FOUND", message: "Action item not found." });

    const moderator = isModerator(req.user);
    const isOwner = action.ownerUserId.toString() === req.user._id.toString();
    if (!moderator && !isOwner) {
      return res.status(403).json({ error: "ACTION_OWNER_OR_MODERATOR_REQUIRED", message: "Only the assigned action owner or an authorised moderator can update this action." });
    }
    if (!moderator && ["completed", "cancelled"].includes(action.status)) {
      return res.status(409).json({ error: "ACTION_CLOSED", message: "A completed or cancelled action can only be changed by an authorised moderator." });
    }
    if (req.validatedBody.status === "cancelled" && !moderator) {
      return res.status(403).json({ error: "MODERATOR_REQUIRED", message: "Only an authorised moderator can cancel an action item." });
    }

    const now = new Date();
    const updated = await GovernanceActionItem.findOneAndUpdate(
      { _id: action._id, status: action.status },
      {
        $set: {
          status: req.validatedBody.status,
          completedAt: req.validatedBody.status === "completed" ? now : null
        },
        $push: {
          updates: {
            status: req.validatedBody.status,
            note: req.validatedBody.note,
            updatedBy: req.user._id,
            updatedAt: now
          }
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "ACTION_CHANGED", message: "This action was updated by someone else. Refresh and try again." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: action.ownerUserId,
      action: "operations.action_updated",
      resourceType: "governance_action_item",
      resourceId: action._id.toString(),
      details: { status: updated.status }
    });

    res.json({ action: { id: updated._id.toString(), status: updated.status, completedAt: updated.completedAt || null } });
  } catch (error) {
    next(error);
  }
});

router.get("/reports/:communityKey", async (req, res, next) => {
  try {
    const communityKey = normaliseKey(req.params.communityKey);
    if (!(await requireCommunityMembership(req.user, communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "You need active community membership to view this operations report." });
    }

    const policy = await getCommunityPolicy(communityKey);
    const activePolicyVersion = policy ? policy.activeVersion : 0;
    const currentSettings = operationsSettingsAtVersion(policy, activePolicyVersion);
    const [meetings, resolutions, actions] = await Promise.all([
      GovernanceMeeting.find({ communityKey }).sort({ startsAt: -1 }).limit(200).lean(),
      GovernanceResolution.find({ communityKey }).sort({ recordedAt: -1 }).limit(300).lean(),
      GovernanceActionItem.find({ communityKey }).sort({ dueAt: 1 }).limit(500).lean()
    ]);

    const findings = [];
    const addFinding = (code, severity, message, resourceType, resourceId) => {
      findings.push({ code, severity, message, resourceType, resourceId: resourceId.toString() });
    };

    for (const meeting of meetings) {
      const settings = operationsSettingsAtVersion(policy, meeting.policyVersion);
      if (settings.agendaRequired && (!meeting.agendaItems || meeting.agendaItems.length === 0)) {
        addFinding("AGENDA_MISSING", "warning", "A meeting record has no agenda under the policy version that governed it.", "meeting", meeting._id);
      }
      if (["scheduled", "completed"].includes(meeting.status) && settings.minimumMeetingNoticeHours !== null && meeting.scheduledAt) {
        const noticeHours = (new Date(meeting.startsAt).getTime() - new Date(meeting.scheduledAt).getTime()) / 3600000;
        if (noticeHours < settings.minimumMeetingNoticeHours) {
          addFinding("NOTICE_PERIOD_SHORT", "warning", "A meeting was scheduled with less than the required notice period.", "meeting", meeting._id);
        }
      }
      if (meeting.status === "completed" && settings.minutesRequired && !(meeting.minutesSummary || "").trim()) {
        addFinding("MINUTES_MISSING", "warning", "A completed meeting has no published minutes summary.", "meeting", meeting._id);
      }
      if (meeting.status === "completed" && settings.attendanceRecordRequired && !meeting.attendanceFinalizedAt) {
        addFinding("ATTENDANCE_NOT_FINALISED", "warning", "A completed meeting has no finalised attendance register.", "meeting", meeting._id);
      }
    }

    const agendaLookup = new Map(meetings.map((meeting) => [
      meeting._id.toString(),
      (meeting.agendaItems || []).map((item) => item.title.trim().toLocaleLowerCase())
    ]));
    for (const resolution of resolutions) {
      const settings = operationsSettingsAtVersion(policy, resolution.policyVersion);
      const methods = decisionMethodsAtVersion(policy, resolution.policyVersion);
      if (!methods.includes(resolution.decisionMethod)) {
        addFinding("DECISION_METHOD_NOT_ALLOWED", "warning", "A resolution uses a decision method not allowed by its recorded policy version.", "resolution", resolution._id);
      }
      if (settings.resolutionsRequireAgendaItem &&
          (!resolution.agendaItemTitle || !((agendaLookup.get(resolution.meetingId.toString()) || []).includes(resolution.agendaItemTitle.trim().toLocaleLowerCase())))) {
        addFinding("RESOLUTION_NOT_ON_AGENDA", "warning", "A resolution is not linked to an item in the published meeting agenda.", "resolution", resolution._id);
      }
    }

    const now = new Date();
    const ownerIds = actions.map((action) => action.ownerUserId).filter(Boolean);
    const activeOwnerIds = new Set((await CommunityMembership.find({
      communityKey,
      status: "active",
      userId: { $in: ownerIds }
    }).distinct("userId")).map((id) => id.toString()));

    for (const action of actions) {
      if (!action.ownerUserId) {
        addFinding("ACTION_OWNER_MISSING", "warning", "An action item has no assigned owner.", "action", action._id);
      } else if (!activeOwnerIds.has(action.ownerUserId.toString()) && !["completed", "cancelled"].includes(action.status)) {
        addFinding("ACTION_OWNER_INACTIVE", "warning", "An open action is assigned to an account without active membership in this community.", "action", action._id);
      }
      if (!action.dueAt) {
        addFinding("ACTION_DUE_DATE_MISSING", "warning", "An action item has no due date.", "action", action._id);
      } else if (new Date(action.dueAt) < now && !["completed", "cancelled"].includes(action.status)) {
        addFinding("ACTION_OVERDUE", "warning", "An action item is past its due date and remains open.", "action", action._id);
      }
    }

    const actionStatuses = { open: 0, "in-progress": 0, blocked: 0, completed: 0, cancelled: 0 };
    for (const action of actions) if (Object.prototype.hasOwnProperty.call(actionStatuses, action.status)) actionStatuses[action.status] += 1;
    const resolutionOutcomes = { adopted: 0, deferred: 0, "not-adopted": 0, referred: 0 };
    for (const resolution of resolutions) if (Object.prototype.hasOwnProperty.call(resolutionOutcomes, resolution.outcome)) resolutionOutcomes[resolution.outcome] += 1;

    res.json({
      report: {
        communityName: policy ? policy.communityName : communityKey,
        communityKey,
        generatedAt: now,
        activePolicyVersion,
        meetingCounts: {
          total: meetings.length,
          proposed: meetings.filter((meeting) => meeting.status === "proposed").length,
          scheduled: meetings.filter((meeting) => meeting.status === "scheduled").length,
          completed: meetings.filter((meeting) => meeting.status === "completed").length,
          cancelled: meetings.filter((meeting) => meeting.status === "cancelled").length,
          attendanceFinalised: meetings.filter((meeting) => Boolean(meeting.attendanceFinalizedAt)).length
        },
        resolutionCounts: resolutionOutcomes,
        actionCounts: actionStatuses,
        overdueActions: findings.filter((finding) => finding.code === "ACTION_OVERDUE").length,
        compliance: {
          status: findings.length ? "review-needed" : "no-findings",
          findings
        },
        policySettings: currentSettings
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
