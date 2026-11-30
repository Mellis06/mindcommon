const express = require("express");
const CommunityMembership = require("../models/CommunityMembership");
const RepresentativeNomination = require("../models/RepresentativeNomination");
const ConflictOfInterest = require("../models/ConflictOfInterest");
const GovernanceDecision = require("../models/GovernanceDecision");
const GovernanceAppeal = require("../models/GovernanceAppeal");
const ResearchAccessGrant = require("../models/ResearchAccessGrant");
const ResearchProposal = require("../models/ResearchProposal");
const { recordAudit } = require("../services/audit");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  membershipSchema,
  membershipReviewSchema,
  nominationSchema,
  nominationDecisionSchema,
  nominationEndSchema,
  conflictDeclarationSchema,
  conflictReviewSchema,
  appealSchema,
  appealReviewSchema
} = require("../validation/schemas");
const { recordAudit } = require("../services/audit");
const { recordGovernanceDecision } = require("../services/governanceDecisions");
const {
  getActiveCommunityConfiguration,
  getAppealSettings,
  termDurationInMonths,
  validateDecisionMethod
} = require("../services/communityPolicy");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated);

function validId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function isModerator(user) {
  return ["reviewer", "admin"].includes(user.role);
}

function publicDecision(decision, userId) {
  const canAppeal = Boolean(
    decision.affectedUserId &&
    decision.affectedUserId.toString() === userId.toString() &&
    decision.appealOpen &&
    (!decision.appealDeadline || new Date(decision.appealDeadline).getTime() >= Date.now())
  );

  return {
    id: decision._id.toString(),
    reference: "DEC-" + decision._id.toString().slice(-8).toUpperCase(),
    decisionType: decision.decisionType,
    communityName: decision.communityName,
    title: decision.title,
    publicSummary: decision.publicSummary,
    outcome: decision.outcome,
    decidedAt: decision.decidedAt,
    decidingRole: decision.decidedBy && decision.decidedBy.role ? decision.decidedBy.role : "moderator",
    appealOpen: Boolean(decision.appealOpen),
    decisionMethod: decision.decisionMethod || null,
    policyVersion: Number(decision.policyVersion || 0),
    appealDeadline: decision.appealDeadline || null,
    canAppeal
  };
}

// Membership is a self-requested association label. It is not proof of identity,
// lived experience, community endorsement, or authority to represent a group.
router.get("/memberships", async (req, res, next) => {
  try {
    const filter = isModerator(req.user) ? {} : { userId: req.user._id };
    const memberships = await CommunityMembership.find(filter)
      .sort({ createdAt: -1 })
      .populate("userId", "name role")
      .populate("reviewedBy", "name role")
      .lean();

    res.json({
      memberships: memberships.map((membership) => ({
        id: membership._id.toString(),
        user: membership.userId ? { name: membership.userId.name, role: membership.userId.role } : null,
        communityName: membership.communityName,
        communityKey: membership.communityKey,
        participationType: membership.participationType,
        reason: membership.reason,
        status: membership.status,
        reviewNote: membership.reviewNote || "",
        createdAt: membership.createdAt,
        reviewedAt: membership.reviewedAt || null,
        isMine: membership.userId && membership.userId._id.toString() === req.user._id.toString()
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/memberships", validateBody(membershipSchema), async (req, res, next) => {
  try {
    const { communityName, participationType, reason } = req.validatedBody;
    const communityKey = communityName.trim().toLocaleLowerCase();
    const policy = await getActiveCommunityConfiguration(communityKey);
    if (policy && !policy.membership.allowedParticipationTypes.includes(participationType)) {
      return res.status(400).json({
        error: "PARTICIPATION_TYPE_NOT_ALLOWED",
        message: "This participation type is not allowed by the active community membership policy."
      });
    }
    const initialStatus = policy && policy.membership.approvalRequired === false ? "active" : "pending";

    const existing = await CommunityMembership.findOne({
      userId: req.user._id,
      communityKey
    });

    if (existing && !["left", "rejected"].includes(existing.status)) {
      return res.status(409).json({
        error: "MEMBERSHIP_EXISTS",
        message: "You already have a pending or active request for this community."
      });
    }

    let membership;
    if (existing) {
      existing.communityName = communityName;
      existing.participationType = participationType;
      existing.reason = reason;
      existing.status = initialStatus;
      existing.reviewedBy = undefined;
      existing.reviewNote = undefined;
      existing.reviewedAt = undefined;
      membership = await existing.save();
    } else {
      membership = await CommunityMembership.create({
        userId: req.user._id,
        communityName,
        communityKey,
        participationType,
        reason,
        status: initialStatus
      });
    }

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: initialStatus === "active" ? "representation.membership_auto_activated" : "representation.membership_requested",
      resourceType: "community_membership",
      resourceId: membership._id.toString(),
      details: { participationType }
    });

    res.status(201).json({
      membership: {
        id: membership._id.toString(),
        communityName: membership.communityName,
        status: membership.status
      },
      message: membership.status === "active"
        ? "Membership activated under the active community policy."
        : "Membership request submitted for review."
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "MEMBERSHIP_EXISTS", message: "A membership request already exists for this community." });
    }
    next(error);
  }
});

router.post("/memberships/:id/leave", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The membership ID is invalid." });
    const membership = await CommunityMembership.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, status: { $in: ["pending", "active"] } },
      { $set: { status: "left" } },
      { new: true }
    );
    if (!membership) {
      return res.status(404).json({ error: "MEMBERSHIP_NOT_FOUND", message: "An active or pending membership for your account was not found." });
    }

    const now = new Date();
    const affectedGrants = await ResearchAccessGrant.find({
      granteeUserId: req.user._id,
      communityKey: membership.communityKey,
      status: "active"
    }).select("_id proposalId");
    for (const grant of affectedGrants) {
      await ResearchAccessGrant.findOneAndUpdate(
        { _id: grant._id, status: "active" },
        {
          $set: {
            status: "suspended",
            suspendedAt: now,
            suspendedBy: req.user._id,
            suspensionReason: "The grantee left the community. Independent review is required before any further activity."
          }
        }
      );
      await ResearchProposal.findOneAndUpdate(
        { _id: grant.proposalId, status: "active" },
        { $set: { status: "suspended" } }
      );
      await recordAudit({
        actorId: req.user._id,
        subjectId: req.user._id,
        action: "research.grant_suspended_membership_left",
        resourceType: "research_access_grant",
        resourceId: grant._id.toString(),
        details: { communityKey: membership.communityKey }
      });
    }

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "representation.membership_left",
      resourceType: "community_membership",
      resourceId: membership._id.toString(),
      details: { activeResearchGrantsSuspended: affectedGrants.length }
    });
    res.json({
      membership: { id: membership._id.toString(), status: membership.status },
      suspendedResearchGrants: affectedGrants.length
    });
  } catch (error) {
    next(error);
  }
});

router.post("/memberships/:id/review", requireRole("admin"), validateBody(membershipReviewSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The membership ID is invalid." });
    const { status, note } = req.validatedBody;
    const currentMembership = await CommunityMembership.findById(req.params.id).select("userId status communityKey");
    if (!currentMembership || currentMembership.status !== "pending") {
      return res.status(409).json({ error: "MEMBERSHIP_REVIEW_CONFLICT", message: "The membership is missing or has already been reviewed." });
    }
    if (currentMembership.userId.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "You cannot approve or reject your own membership request." });
    }
    const currentPolicy = await getActiveCommunityConfiguration(currentMembership.communityKey);
    const decisionCheck = validateDecisionMethod(currentPolicy, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }
    const membership = await CommunityMembership.findOneAndUpdate(
      { _id: req.params.id, status: "pending" },
      { $set: { status, reviewedBy: req.user._id, reviewNote: note, reviewedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!membership) {
      return res.status(409).json({ error: "MEMBERSHIP_REVIEW_CONFLICT", message: "The membership is missing or has already been reviewed." });
    }

    await recordGovernanceDecision({
      decisionType: "membership",
      subjectType: "community-membership",
      subjectId: membership._id,
      communityName: membership.communityName,
      title: "Community membership request",
      publicSummary: req.validatedBody.publicSummary,
      outcome: status,
      affectedUserId: membership.userId,
      decidedBy: req.user._id,
      decisionMethod: decisionCheck.method,
      ...(await getAppealSettings(membership.communityKey))
    });
    await recordAudit({
      actorId: req.user._id,
      subjectId: membership.userId,
      action: "representation.membership_reviewed",
      resourceType: "community_membership",
      resourceId: membership._id.toString(),
      details: { status }
    });
    res.json({ membership: { id: membership._id.toString(), status: membership.status, reviewNote: membership.reviewNote } });
  } catch (error) {
    next(error);
  }
});

// Members can view nominations in their active community labels; moderators can view all.
router.get("/nominations", async (req, res, next) => {
  try {
    let filter = {};
    if (!isModerator(req.user)) {
      const memberships = await CommunityMembership.find({ userId: req.user._id, status: "active" }).select("communityKey").lean();
      const keys = memberships.map((item) => item.communityKey);
      filter = keys.length
        ? { $or: [{ userId: req.user._id }, { communityKey: { $in: keys }, status: { $in: ["submitted", "appointed", "not-appointed", "withdrawn", "resigned", "term-ended"] } }] }
        : { userId: req.user._id };
    }

    const nominations = await RepresentativeNomination.find(filter)
      .sort({ createdAt: -1 })
      .populate("userId", "name")
      .populate("decidedBy", "name role")
      .lean();

    res.json({
      nominations: nominations.map((nomination) => ({
        id: nomination._id.toString(),
        membershipId: nomination.membershipId.toString(),
        communityName: nomination.communityName,
        roleTitle: nomination.roleTitle,
        mandate: nomination.mandate,
        selectionMethod: nomination.selectionMethod,
        selectionDescription: nomination.selectionDescription,
        status: nomination.status,
        termStart: nomination.termStart || null,
        termEnd: nomination.termEnd || null,
        decisionNote: isModerator(req.user) ? (nomination.decisionNote || "") : (nomination.decisionPublicSummary || ""),
        createdAt: nomination.createdAt,
        nomineeName: nomination.userId ? nomination.userId.name : "Member",
        isMine: nomination.userId && nomination.userId._id.toString() === req.user._id.toString()
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/nominations", validateBody(nominationSchema), async (req, res, next) => {
  try {
    const membership = await CommunityMembership.findOne({
      _id: req.validatedBody.membershipId,
      userId: req.user._id,
      status: "active"
    });
    if (!membership) {
      return res.status(403).json({ error: "ACTIVE_MEMBERSHIP_REQUIRED", message: "You need an active membership in this community before submitting a self-nomination." });
    }
    const policy = await getActiveCommunityConfiguration(membership.communityKey);
    if (policy && !policy.representation.selfNominationAllowed) {
      return res.status(403).json({
        error: "SELF_NOMINATION_NOT_ALLOWED",
        message: "The active community policy does not allow self-nomination for representative roles."
      });
    }
    if (policy && !policy.representation.allowedSelectionMethods.includes(req.validatedBody.selectionMethod)) {
      return res.status(400).json({
        error: "SELECTION_METHOD_NOT_ALLOWED",
        message: "The selected representative-selection method is not allowed by the active community policy."
      });
    }

    const existing = await RepresentativeNomination.findOne({
      membershipId: membership._id,
      status: { $in: ["submitted", "appointed"] }
    });
    if (existing) {
      return res.status(409).json({ error: "NOMINATION_EXISTS", message: "An active nomination or appointment already exists for this membership." });
    }

    const nomination = await RepresentativeNomination.create({
      userId: req.user._id,
      membershipId: membership._id,
      communityName: membership.communityName,
      communityKey: membership.communityKey,
      roleTitle: req.validatedBody.roleTitle,
      mandate: req.validatedBody.mandate,
      selectionMethod: req.validatedBody.selectionMethod,
      selectionDescription: req.validatedBody.selectionDescription
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "representation.self_nomination_submitted",
      resourceType: "representative_nomination",
      resourceId: nomination._id.toString(),
      details: { selectionMethod: nomination.selectionMethod }
    });
    res.status(201).json({
      nomination: {
        id: nomination._id.toString(),
        communityName: nomination.communityName,
        roleTitle: nomination.roleTitle,
        status: nomination.status
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post("/nominations/:id/withdraw", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The nomination ID is invalid." });
    const nomination = await RepresentativeNomination.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, status: "submitted" },
      { $set: { status: "withdrawn" } },
      { new: true }
    );
    if (!nomination) return res.status(409).json({ error: "NOMINATION_NOT_WITHDRAWABLE", message: "Only your pending nomination can be withdrawn." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "representation.nomination_withdrawn",
      resourceType: "representative_nomination",
      resourceId: nomination._id.toString(),
      details: {}
    });
    res.json({ nomination: { id: nomination._id.toString(), status: nomination.status } });
  } catch (error) {
    next(error);
  }
});

router.post("/nominations/:id/decision", requireRole("reviewer", "admin"), validateBody(nominationDecisionSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The nomination ID is invalid." });
    const nomination = await RepresentativeNomination.findOne({ _id: req.params.id, status: "submitted" });
    if (!nomination) return res.status(409).json({ error: "NOMINATION_REVIEW_CONFLICT", message: "The nomination is missing or already decided." });
    if (nomination.userId.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_APPOINTMENT_BLOCKED", message: "You cannot decide your own nomination." });
    }

    const membership = await CommunityMembership.findOne({
      _id: nomination.membershipId,
      userId: nomination.userId,
      status: "active"
    });
    if (!membership && req.validatedBody.status === "appointed") {
      return res.status(409).json({ error: "ACTIVE_MEMBERSHIP_REQUIRED", message: "The nominee's community membership is no longer active." });
    }

    const policy = await getActiveCommunityConfiguration(nomination.communityKey);
    const decisionCheck = validateDecisionMethod(policy, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }
    if (policy && req.validatedBody.status === "appointed") {
      const representation = policy.representation;
      const termDatesRequired = representation.termRequired ||
        representation.minimumTermMonths !== null ||
        representation.maximumTermMonths !== null;
      if (termDatesRequired && (!req.validatedBody.termStart || !req.validatedBody.termEnd)) {
        return res.status(400).json({
          error: "TERM_DATES_REQUIRED",
          message: "The active community policy requires term dates to enforce its appointment duration rules."
        });
      }
      if (req.validatedBody.termStart && req.validatedBody.termEnd) {
        const months = termDurationInMonths(
          req.validatedBody.termStart + "T00:00:00.000Z",
          req.validatedBody.termEnd + "T00:00:00.000Z"
        );
        if (representation.minimumTermMonths !== null && months < representation.minimumTermMonths) {
          return res.status(400).json({ error: "TERM_TOO_SHORT", message: "The proposed appointment term is shorter than the active community policy allows." });
        }
        if (representation.maximumTermMonths !== null && months > representation.maximumTermMonths) {
          return res.status(400).json({ error: "TERM_TOO_LONG", message: "The proposed appointment term exceeds the active community policy allows." });
        }
      }
    }

    const disclosure = await ConflictOfInterest.findOne({ nominationId: nomination._id });
    if (!disclosure || disclosure.reviewStatus === "pending") {
      return res.status(409).json({ error: "COI_REVIEW_REQUIRED", message: "A conflict-of-interest declaration must be reviewed before an appointment decision." });
    }
    if (req.validatedBody.status === "appointed" && disclosure.reviewStatus === "recusal-required") {
      return res.status(409).json({ error: "RECUSAL_REQUIRED", message: "The reviewed declaration requires recusal, so this nomination cannot be appointed under the current mandate." });
    }

    const { status, note, termStart, termEnd } = req.validatedBody;
    const updated = await RepresentativeNomination.findOneAndUpdate(
      { _id: nomination._id, status: "submitted" },
      {
        $set: {
          status,
          decisionNote: note,
          decisionPublicSummary: req.validatedBody.publicSummary,
          decidedBy: req.user._id,
          decidedAt: new Date(),
          termStart: termStart ? new Date(termStart + "T00:00:00.000Z") : undefined,
          termEnd: termEnd ? new Date(termEnd + "T00:00:00.000Z") : undefined
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "NOMINATION_REVIEW_CONFLICT", message: "Another reviewer already decided this nomination." });

    await recordGovernanceDecision({
      decisionType: "representative",
      subjectType: "representative-nomination",
      subjectId: updated._id,
      communityName: updated.communityName,
      title: updated.roleTitle + " nomination",
      publicSummary: req.validatedBody.publicSummary,
      outcome: status,
      affectedUserId: updated.userId,
      decidedBy: req.user._id,
      decisionMethod: decisionCheck.method,
      ...(await getAppealSettings(updated.communityKey))
    });
    await recordAudit({
      actorId: req.user._id,
      subjectId: updated.userId,
      action: "representation.nomination_decided",
      resourceType: "representative_nomination",
      resourceId: updated._id.toString(),
      details: { status, selectionMethod: updated.selectionMethod }
    });

    res.json({
      nomination: {
        id: updated._id.toString(),
        status: updated.status,
        decisionNote: updated.decisionNote,
        termStart: updated.termStart || null,
        termEnd: updated.termEnd || null
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post("/nominations/:id/end-term", validateBody(nominationEndSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The nomination ID is invalid." });
    const nomination = await RepresentativeNomination.findById(req.params.id);
    if (!nomination || nomination.status !== "appointed") {
      return res.status(409).json({ error: "APPOINTMENT_NOT_ACTIVE", message: "Only an active appointment can be resigned from or ended." });
    }

    const isNominee = nomination.userId.toString() === req.user._id.toString();
    if (!isNominee && !isModerator(req.user)) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only the appointed representative or an authorised moderator can end this appointment." });
    }

    const status = isNominee ? "resigned" : "term-ended";
    const policy = await getActiveCommunityConfiguration(nomination.communityKey);
    const decisionCheck = validateDecisionMethod(policy, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }
    const currentAppealSettings = await getAppealSettings(nomination.communityKey);
    const appealSettings = isNominee
      ? { ...currentAppealSettings, appealOpen: false, appealDeadline: null }
      : currentAppealSettings;
    const updated = await RepresentativeNomination.findOneAndUpdate(
      { _id: nomination._id, status: "appointed" },
      {
        $set: {
          status,
          decisionNote: req.validatedBody.note,
          decisionPublicSummary: req.validatedBody.publicSummary,
          decidedBy: req.user._id,
          decidedAt: new Date()
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "APPOINTMENT_CHANGED", message: "This appointment was already ended." });

    await recordGovernanceDecision({
      decisionType: "representative",
      subjectType: "representative-nomination",
      subjectId: updated._id,
      communityName: updated.communityName,
      title: "Representative appointment ended",
      publicSummary: req.validatedBody.publicSummary,
      outcome: status,
      affectedUserId: updated.userId,
      decidedBy: req.user._id,
      decisionMethod: decisionCheck.method,
      ...appealSettings
    });
    await recordAudit({
      actorId: req.user._id,
      subjectId: updated.userId,
      action: isNominee ? "representation.appointment_resigned" : "representation.appointment_ended",
      resourceType: "representative_nomination",
      resourceId: updated._id.toString(),
      details: { status }
    });

    res.json({ nomination: { id: updated._id.toString(), status: updated.status } });
  } catch (error) {
    next(error);
  }
});

router.get("/conflicts", async (req, res, next) => {
  try {
    const filter = isModerator(req.user) ? {} : { userId: req.user._id };
    const disclosures = await ConflictOfInterest.find(filter)
      .sort({ createdAt: -1 })
      .populate("nominationId", "roleTitle communityName status")
      .populate("userId", "name")
      .populate("reviewedBy", "name role")
      .lean();

    res.json({
      disclosures: disclosures.map((item) => ({
        id: item._id.toString(),
        nominationId: item.nominationId ? item.nominationId._id.toString() : null,
        roleTitle: item.nominationId ? item.nominationId.roleTitle : "Representative role",
        communityName: item.communityName,
        userName: item.userId ? item.userId.name : "Member",
        hasConflict: item.hasConflict,
        category: item.category,
        description: item.description,
        mitigationPlan: item.mitigationPlan,
        reviewStatus: item.reviewStatus,
        reviewNote: item.reviewNote || "",
        createdAt: item.createdAt,
        isMine: item.userId && item.userId._id.toString() === req.user._id.toString()
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/nominations/:id/conflict-declaration", validateBody(conflictDeclarationSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The nomination ID is invalid." });
    const nomination = await RepresentativeNomination.findOne({
      _id: req.params.id,
      userId: req.user._id,
      status: "submitted"
    });
    if (!nomination) return res.status(404).json({ error: "NOMINATION_NOT_FOUND", message: "Your pending nomination was not found." });

    const existing = await ConflictOfInterest.findOne({ nominationId: nomination._id });
    if (existing && existing.reviewStatus !== "pending") {
      return res.status(409).json({ error: "DECLARATION_ALREADY_REVIEWED", message: "A reviewed declaration cannot be edited. Contact a moderator to record a correction." });
    }

    const values = req.validatedBody;
    const declaration = existing
      ? await ConflictOfInterest.findOneAndUpdate(
          { _id: existing._id, reviewStatus: "pending" },
          { $set: values },
          { new: true, runValidators: true }
        )
      : await ConflictOfInterest.create({
          nominationId: nomination._id,
          userId: req.user._id,
          communityName: nomination.communityName,
          ...values
        });
    if (!declaration) return res.status(409).json({ error: "DECLARATION_CONFLICT", message: "The declaration changed. Refresh and try again." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "representation.conflict_declared",
      resourceType: "conflict_of_interest",
      resourceId: declaration._id.toString(),
      details: { hasConflict: declaration.hasConflict }
    });
    res.status(201).json({
      declaration: {
        id: declaration._id.toString(),
        hasConflict: declaration.hasConflict,
        reviewStatus: declaration.reviewStatus
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post("/conflicts/:id/review", requireRole("reviewer", "admin"), validateBody(conflictReviewSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The declaration ID is invalid." });
    const disclosure = await ConflictOfInterest.findById(req.params.id);
    if (!disclosure) return res.status(404).json({ error: "DECLARATION_NOT_FOUND", message: "The declaration was not found." });
    if (disclosure.userId.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "You cannot review your own conflict declaration." });
    }
    if (disclosure.reviewStatus !== "pending") {
      return res.status(409).json({ error: "DECLARATION_ALREADY_REVIEWED", message: "This declaration has already been reviewed." });
    }
    if (!disclosure.hasConflict && req.validatedBody.status !== "cleared") {
      return res.status(400).json({ error: "INVALID_REVIEW_STATUS", message: "A no-conflict declaration can only be marked cleared." });
    }
    const communityKey = disclosure.communityName.trim().toLocaleLowerCase();
    const policy = await getActiveCommunityConfiguration(communityKey);
    const decisionCheck = validateDecisionMethod(policy, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }

    const updated = await ConflictOfInterest.findOneAndUpdate(
      { _id: disclosure._id, reviewStatus: "pending" },
      { $set: { reviewStatus: req.validatedBody.status, reviewNote: req.validatedBody.note, reviewedBy: req.user._id, reviewedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "DECLARATION_REVIEW_CONFLICT", message: "Another reviewer already reviewed this declaration." });

    await recordGovernanceDecision({
      decisionType: "conflict-of-interest",
      subjectType: "conflict-of-interest",
      subjectId: updated._id,
      communityName: updated.communityName,
      title: "Conflict-of-interest review",
      publicSummary: "A conflict-of-interest declaration was reviewed. The recorded outcome is " + updated.reviewStatus + ". Case-specific disclosure details are restricted to the candidate and authorised reviewers.",
      outcome: updated.reviewStatus,
      affectedUserId: updated.userId,
      decidedBy: req.user._id,
      decisionMethod: decisionCheck.method,
      ...(await getAppealSettings(communityKey))
    });
    await recordAudit({
      actorId: req.user._id,
      subjectId: updated.userId,
      action: "representation.conflict_reviewed",
      resourceType: "conflict_of_interest",
      resourceId: updated._id.toString(),
      details: { status: updated.reviewStatus }
    });
    res.json({ declaration: { id: updated._id.toString(), reviewStatus: updated.reviewStatus, reviewNote: updated.reviewNote } });
  } catch (error) {
    next(error);
  }
});

// The public register never returns subject IDs, account IDs, email addresses, or private declaration text.
router.get("/decisions", async (req, res, next) => {
  try {
    const decisions = await GovernanceDecision.find({})
      .sort({ decidedAt: -1 })
      .limit(100)
      .populate("decidedBy", "role")
      .lean();
    res.json({ decisions: decisions.map((decision) => publicDecision(decision, req.user._id)) });
  } catch (error) {
    next(error);
  }
});

router.get("/appeals", async (req, res, next) => {
  try {
    const filter = isModerator(req.user) ? {} : { submittedBy: req.user._id };
    const appeals = await GovernanceAppeal.find(filter)
      .sort({ createdAt: -1 })
      .populate("decisionId", "communityName title outcome decidedAt decidedBy")
      .populate("submittedBy", "name")
      .populate("reviewedBy", "name role")
      .lean();

    res.json({
      appeals: appeals.map((appeal) => ({
        id: appeal._id.toString(),
        decisionId: appeal.decisionId ? appeal.decisionId._id.toString() : null,
        decisionTitle: appeal.decisionId ? appeal.decisionId.title : "Governance decision",
        communityName: appeal.decisionId ? appeal.decisionId.communityName : "",
        originalOutcome: appeal.decisionId ? appeal.decisionId.outcome : "",
        submittedByName: appeal.submittedBy ? appeal.submittedBy.name : "Member",
        grounds: appeal.grounds,
        statement: appeal.statement,
        requestedOutcome: appeal.requestedOutcome,
        status: appeal.status,
        reviewNote: appeal.reviewNote || "",
        implementationNote: appeal.implementationNote || "",
        createdAt: appeal.createdAt,
        isMine: appeal.submittedBy && appeal.submittedBy._id.toString() === req.user._id.toString()
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/decisions/:id/appeals", validateBody(appealSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The decision ID is invalid." });
    const decision = await GovernanceDecision.findById(req.params.id);
    if (!decision) return res.status(404).json({ error: "DECISION_NOT_FOUND", message: "The decision was not found." });
    if (!decision.affectedUserId || decision.affectedUserId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "NOT_AFFECTED_PARTY", message: "Only the person directly affected by this decision can submit an appeal through this prototype." });
    }
    if (!decision.appealOpen || (decision.appealDeadline && decision.appealDeadline.getTime() < Date.now())) {
      return res.status(409).json({ error: "APPEAL_CLOSED", message: "The appeal window for this decision is closed." });
    }

    const existing = await GovernanceAppeal.findOne({ decisionId: decision._id, submittedBy: req.user._id });
    if (existing) return res.status(409).json({ error: "APPEAL_EXISTS", message: "An appeal has already been submitted for this decision." });

    const appeal = await GovernanceAppeal.create({
      decisionId: decision._id,
      submittedBy: req.user._id,
      ...req.validatedBody
    });
    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "representation.appeal_submitted",
      resourceType: "governance_appeal",
      resourceId: appeal._id.toString(),
      details: { grounds: appeal.grounds }
    });
    res.status(201).json({ appeal: { id: appeal._id.toString(), status: appeal.status } });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "APPEAL_EXISTS", message: "An appeal has already been submitted for this decision." });
    }
    next(error);
  }
});

router.post("/appeals/:id/review", requireRole("reviewer", "admin"), validateBody(appealReviewSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The appeal ID is invalid." });
    const appeal = await GovernanceAppeal.findById(req.params.id);
    if (!appeal) return res.status(404).json({ error: "APPEAL_NOT_FOUND", message: "The appeal was not found." });
    if (appeal.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "You cannot adjudicate your own appeal." });
    }
    const original = await GovernanceDecision.findById(appeal.decisionId);
    if (!original) return res.status(404).json({ error: "DECISION_NOT_FOUND", message: "The original decision was not found." });
    if (original.decidedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "DECISION_MAKER_REVIEW_BLOCKED", message: "The original decision-maker cannot adjudicate this appeal." });
    }
    if (appeal.status !== "submitted") {
      return res.status(409).json({ error: "APPEAL_ALREADY_REVIEWED", message: "This appeal has already been adjudicated." });
    }

    const values = req.validatedBody;
    const originalCommunityKey = original.communityName.trim().toLocaleLowerCase();
    const originalPolicy = await getActiveCommunityConfiguration(originalCommunityKey);
    const appealDecisionContext = await getAppealSettings(originalCommunityKey);
    const decisionCheck = validateDecisionMethod(originalPolicy, values.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }
    const updated = await GovernanceAppeal.findOneAndUpdate(
      { _id: appeal._id, status: "submitted" },
      {
        $set: {
          status: values.status,
          reviewNote: values.note,
          implementationNote: values.implementationNote || "",
          reviewedBy: req.user._id,
          reviewedAt: new Date()
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "APPEAL_REVIEW_CONFLICT", message: "Another reviewer already adjudicated this appeal." });

    await GovernanceDecision.findByIdAndUpdate(original._id, { $set: { appealOpen: false } });
    const summary = values.status === "varied"
      ? values.note + " Follow-up action: " + values.implementationNote
      : values.note;

    await recordGovernanceDecision({
      decisionType: "appeal",
      subjectType: "governance-appeal",
      subjectId: updated._id,
      relatedDecisionId: original._id,
      relatedAppealId: updated._id,
      communityName: original.communityName,
      title: "Appeal outcome: " + original.title,
      publicSummary: summary,
      outcome: values.status,
      affectedUserId: updated.submittedBy,
      decidedBy: req.user._id,
      decisionMethod: decisionCheck.method,
      policyVersion: appealDecisionContext.policyVersion,
      appealOpen: false
    });
    await recordAudit({
      actorId: req.user._id,
      subjectId: updated.submittedBy,
      action: "representation.appeal_adjudicated",
      resourceType: "governance_appeal",
      resourceId: updated._id.toString(),
      details: { outcome: updated.status }
    });

    res.json({
      appeal: {
        id: updated._id.toString(),
        status: updated.status,
        reviewNote: updated.reviewNote,
        implementationNote: updated.implementationNote
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
