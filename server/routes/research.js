const express = require("express");
const CommunityMembership = require("../models/CommunityMembership");
const CommunityGovernancePolicy = require("../models/CommunityGovernancePolicy");
const ResearchProtocol = require("../models/ResearchProtocol");
const ResearchProtocolFeedback = require("../models/ResearchProtocolFeedback");
const ResearchParticipantConsent = require("../models/ResearchParticipantConsent");
const ResearchAccessRequest = require("../models/ResearchAccessRequest");
const ResearchUsageEvent = require("../models/ResearchUsageEvent");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  researchProtocolSchema,
  researchProtocolReviewSchema,
  researchProtocolFeedbackSchema,
  researchConsentSchema,
  researchAccessRequestSchema,
  researchAccessReviewSchema,
  researchRevokeSchema,
  researchUsageSchema,
  researchBenefitUpdateSchema
} = require("../validation/schemas");
const { recordAudit } = require("../services/audit");
const { recordGovernanceDecision } = require("../services/governanceDecisions");
const {
  getCommunityPolicy,
  getResearchSettings,
  validateDecisionMethod,
  getAppealSettings
} = require("../services/communityPolicy");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated);

const DATA_CATEGORIES = [
  "synthetic-demographic",
  "synthetic-programme-activity",
  "synthetic-consent-metadata",
  "synthetic-governance-metadata"
];

function validId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function normaliseKey(value) {
  return String(value || "").trim().toLocaleLowerCase();
}

function isModerator(user) {
  return ["reviewer", "admin"].includes(user.role);
}

async function activeMembership(userId, communityKey) {
  return CommunityMembership.exists({
    userId,
    communityKey: normaliseKey(communityKey),
    status: "active"
  });
}

async function accessibleCommunityKeys(user) {
  if (isModerator(user)) return null;
  return CommunityMembership.find({ userId: user._id, status: "active" }).distinct("communityKey");
}

function currentProtocolConsentRecords(protocolId, protocolVersion) {
  return ResearchParticipantConsent.find({
    protocolId,
    protocolVersion
  }).sort({ createdAt: -1, _id: -1 }).lean();
}

async function latestConsentsForProtocol(protocolId, protocolVersion) {
  const records = await currentProtocolConsentRecords(protocolId, protocolVersion);
  const latest = new Map();
  for (const record of records) {
    const userId = record.userId.toString();
    if (!latest.has(userId)) latest.set(userId, record);
  }
  return Array.from(latest.values());
}

async function countEligibleConsents(protocol, categories) {
  const latest = await latestConsentsForProtocol(protocol._id, protocol.protocolVersion);
  const eligibleIds = latest.filter((record) =>
    record.status === "granted" &&
    record.purpose === protocol.purpose &&
    record.scope === "synthetic-demo" &&
    categories.every((category) => record.dataCategories.includes(category))
  ).filter((record) => record.userId.toString() !== protocol.submittedBy.toString())
    .map((record) => record.userId);

  if (!eligibleIds.length) return 0;

  // A consent is counted only while the person remains an active member of the protocol's community.
  const activeMemberIds = await CommunityMembership.find({
    communityKey: protocol.communityKey,
    userId: { $in: eligibleIds },
    status: "active"
  }).distinct("userId");

  return activeMemberIds.length;
}

async function getMyLatestProtocolConsent(protocolId, userId) {
  return ResearchParticipantConsent.findOne({ protocolId, userId })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
}

async function feedbackSummary(protocolId) {
  const rows = await ResearchProtocolFeedback.aggregate([
    { $match: { protocolId } },
    { $group: { _id: "$stance", count: { $sum: 1 } } }
  ]);
  const counts = { support: 0, concern: 0, question: 0, suggestion: 0 };
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) counts[row._id] = row.count;
  }
  return counts;
}

function publicProtocol(protocol, options = {}) {
  const ownerId = protocol.submittedBy && protocol.submittedBy._id
    ? protocol.submittedBy._id.toString()
    : protocol.submittedBy.toString();
  const isMine = Boolean(options.userId && ownerId === options.userId.toString());
  const moderator = Boolean(options.moderator);
  const benefits = (protocol.benefitCommitments || []).map((item) => ({
    id: item._id.toString(),
    category: item.category,
    description: item.description,
    dueAt: item.dueAt,
    status: item.status,
    publicUpdate: item.publicUpdate || "",
    updates: (item.updates || []).map((update) => ({
      status: update.status,
      note: update.note,
      updatedAt: update.updatedAt
    }))
  }));

  return {
    id: protocol._id.toString(),
    communityName: protocol.communityName,
    communityKey: protocol.communityKey,
    submittedByName: protocol.submittedBy && protocol.submittedBy.name
      ? protocol.submittedBy.name
      : "Community researcher",
    isOwner: isMine,
    organisation: protocol.organisation,
    title: protocol.title,
    publicSummary: protocol.publicSummary,
    researchQuestions: protocol.researchQuestions,
    methodsSummary: protocol.methodsSummary,
    purpose: protocol.purpose,
    scope: protocol.scope,
    dataCategories: protocol.dataCategories,
    retentionDays: protocol.retentionDays,
    outputPlan: protocol.outputPlan,
    ethicsPosition: protocol.ethicsPosition,
    ethicsReference: (isMine || moderator) ? protocol.ethicsReference : undefined,
    benefitCommitments: benefits,
    status: protocol.status,
    protocolVersion: protocol.protocolVersion,
    policyVersion: protocol.policyVersion,
    feedbackCounts: options.feedbackCounts || { support: 0, concern: 0, question: 0, suggestion: 0 },
    feedbackTotal: options.feedbackTotal || 0,
    myConsent: options.myConsent || null,
    internalReviewNote: (isMine || moderator) ? protocol.internalReviewNote : undefined,
    publicReviewSummary: protocol.publicReviewSummary || "",
    reviewedAt: protocol.reviewedAt || null,
    submittedAt: protocol.createdAt
  };
}

function publicAccessRequest(request, protocol, options = {}) {
  const ownerId = request.submittedBy && request.submittedBy._id
    ? request.submittedBy._id.toString()
    : request.submittedBy.toString();
  const isMine = Boolean(options.userId && ownerId === options.userId.toString());
  const moderator = Boolean(options.moderator);
  return {
    id: request._id.toString(),
    protocolId: request.protocolId.toString(),
    protocolTitle: protocol ? protocol.title : "Research protocol",
    protocolVersion: request.protocolVersion,
    communityName: request.communityName,
    communityKey: request.communityKey,
    applicantName: request.submittedBy && request.submittedBy.name
      ? request.submittedBy.name
      : "Research applicant",
    purpose: request.purpose,
    scope: request.scope,
    requestedCategories: request.requestedCategories,
    requestedDurationDays: request.requestedDurationDays,
    rationale: (isMine || moderator) ? request.rationale : undefined,
    publicSummary: request.publicSummary,
    status: request.status,
    policyVersion: request.policyVersion,
    approvedParticipantCount: request.approvedParticipantCount,
    reviewedAt: request.reviewedAt || null,
    expiresAt: request.expiresAt || null,
    publicReviewSummary: request.publicReviewSummary || "",
    reviewNote: (isMine || moderator) ? request.reviewNote : undefined,
    isMine,
    submittedAt: request.createdAt
  };
}

// GET /protocols — active community members see public protocol information; owners/moderators also see their review details.
router.get("/protocols", async (req, res, next) => {
  try {
    const requestedKey = req.query.communityKey ? normaliseKey(req.query.communityKey) : "";
    let filter = {};
    if (requestedKey) {
      if (!(await activeMembership(req.user._id, requestedKey)) && !isModerator(req.user)) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required to view research protocols." });
      }
      filter.communityKey = requestedKey;
    } else if (!isModerator(req.user)) {
      const keys = await accessibleCommunityKeys(req.user);
      filter.communityKey = { $in: keys || [] };
    }

    const protocols = await ResearchProtocol.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .populate("submittedBy", "name")
      .lean();

    const [feedbackRows, myConsents] = await Promise.all([
      ResearchProtocolFeedback.aggregate([
        { $match: { protocolId: { $in: protocols.map((item) => item._id) } } },
        { $group: { _id: { protocolId: "$protocolId", stance: "$stance" }, count: { $sum: 1 } } }
      ]),
      ResearchParticipantConsent.find({
        protocolId: { $in: protocols.map((item) => item._id) },
        userId: req.user._id
      }).sort({ createdAt: -1, _id: -1 }).lean()
    ]);

    const countsByProtocol = new Map();
    for (const row of feedbackRows) {
      const key = row._id.protocolId.toString();
      if (!countsByProtocol.has(key)) countsByProtocol.set(key, { support: 0, concern: 0, question: 0, suggestion: 0 });
      countsByProtocol.get(key)[row._id.stance] = row.count;
    }
    const consentByProtocol = new Map();
    for (const record of myConsents) {
      const key = record.protocolId.toString();
      if (!consentByProtocol.has(key)) consentByProtocol.set(key, record);
    }

    res.json({
      protocols: protocols.map((protocol) => {
        const counts = countsByProtocol.get(protocol._id.toString()) || { support: 0, concern: 0, question: 0, suggestion: 0 };
        return publicProtocol(protocol, {
          userId: req.user._id,
          moderator: isModerator(req.user),
          feedbackCounts: counts,
          feedbackTotal: Object.values(counts).reduce((sum, value) => sum + value, 0),
          myConsent: consentByProtocol.get(protocol._id.toString()) || null
        });
      })
    });
  } catch (error) {
    next(error);
  }
});

// Submit a protocol. Only active members can propose research for their community.
router.post("/protocols", validateBody(researchProtocolSchema), async (req, res, next) => {
  try {
    const communityName = String(req.validatedBody.communityName || "").trim();
    const communityKey = normaliseKey(communityName);
    if (!communityName || communityName.length > 120) {
      return res.status(400).json({ error: "COMMUNITY_REQUIRED", message: "Select an active community membership before submitting a protocol." });
    }
    if (!(await activeMembership(req.user._id, communityKey))) {
      return res.status(403).json({ error: "ACTIVE_MEMBERSHIP_REQUIRED", message: "You need active membership in this community to submit a research protocol." });
    }

    const policy = await getCommunityPolicy(communityKey);
    const policyVersion = policy ? policy.activeVersion : 0;
    const settings = await getResearchSettings(communityKey, policyVersion);
    const values = req.validatedBody;

    if (settings.benefitSharingRequired && values.benefitCommitments.length === 0) {
      return res.status(400).json({ error: "BENEFIT_PLAN_REQUIRED", message: "The active community policy requires at least one benefit-sharing commitment." });
    }
    if (settings.ethicsReferenceRequired && values.ethicsPosition === "approval-reported" && values.ethicsReference.trim().length < 5) {
      return res.status(400).json({ error: "ETHICS_REFERENCE_REQUIRED", message: "The active community policy requires an applicant-supplied reference when external ethics approval is reported." });
    }
    if (values.benefitCommitments.some((item) => new Date(item.dueAt) <= new Date())) {
      return res.status(400).json({ error: "BENEFIT_DATE_INVALID", message: "Benefit commitment due dates must be in the future." });
    }

    const protocol = await ResearchProtocol.create({
      communityName,
      communityKey,
      submittedBy: req.user._id,
      ...values,
      scope: "synthetic-demo",
      status: "pending",
      protocolVersion: 1,
      policyVersion,
      benefitCommitments: values.benefitCommitments.map((item) => ({
        ...item,
        status: "planned",
        publicUpdate: "",
        updates: []
      }))
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.protocol_submitted",
      resourceType: "research_protocol",
      resourceId: protocol._id.toString(),
      details: { communityKey, purpose: protocol.purpose, policyVersion }
    });

    res.status(201).json({
      protocol: { id: protocol._id.toString(), title: protocol.title, status: protocol.status, policyVersion },
      message: "Research protocol submitted for community review. No data access is created by this submission."
    });
  } catch (error) {
    next(error);
  }
});

// Community members can submit one current perspective each while a protocol is pending.
router.post("/protocols/:id/feedback", validateBody(researchProtocolFeedbackSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id);
    if (!protocol) return res.status(404).json({ error: "PROTOCOL_NOT_FOUND", message: "Research protocol not found." });
    if (protocol.status !== "pending") {
      return res.status(409).json({ error: "FEEDBACK_CLOSED", message: "Community feedback is closed because this protocol is no longer pending review." });
    }
    if (!(await activeMembership(req.user._id, protocol.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Only active community members can comment on this proposal." });
    }
    if (protocol.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "PROPOSER_FEEDBACK_BLOCKED", message: "The protocol proposer cannot submit community feedback on their own protocol." });
    }

    const feedback = await ResearchProtocolFeedback.findOneAndUpdate(
      { protocolId: protocol._id, userId: req.user._id },
      {
        $set: {
          communityKey: protocol.communityKey,
          stance: req.validatedBody.stance,
          comment: req.validatedBody.comment
        },
        $setOnInsert: { protocolId: protocol._id, userId: req.user._id }
      },
      { new: true, upsert: true, runValidators: true }
    );

    await recordAudit({
      actorId: req.user._id,
      subjectId: protocol.submittedBy,
      action: "research.protocol_feedback_submitted",
      resourceType: "research_protocol",
      resourceId: protocol._id.toString(),
      details: { stance: feedback.stance }
    });
    const counts = await feedbackSummary(protocol._id);
    res.status(201).json({
      feedback: { stance: feedback.stance, updatedAt: feedback.updatedAt },
      counts,
      message: "Your community perspective has been recorded."
    });
  } catch (error) {
    next(error);
  }
});

router.get("/protocols/:id/feedback", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id).select("_id communityKey submittedBy").lean();
    if (!protocol) return res.status(404).json({ error: "PROTOCOL_NOT_FOUND", message: "Research protocol not found." });
    if (!(await activeMembership(req.user._id, protocol.communityKey)) && !isModerator(req.user)) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required." });
    }
    const counts = await feedbackSummary(protocol._id);
    const result = { counts, total: Object.values(counts).reduce((sum, value) => sum + value, 0) };
    if (isModerator(req.user)) {
      const feedback = await ResearchProtocolFeedback.find({ protocolId: protocol._id })
        .sort({ updatedAt: -1 })
        .populate("userId", "name")
        .lean();
      result.feedback = feedback.map((item) => ({
        id: item._id.toString(),
        memberName: item.userId && item.userId.name ? item.userId.name : "Community member",
        stance: item.stance,
        comment: item.comment,
        updatedAt: item.updatedAt
      }));
    } else {
      const mine = await ResearchProtocolFeedback.findOne({ protocolId: protocol._id, userId: req.user._id }).lean();
      result.myFeedback = mine ? { stance: mine.stance, comment: mine.comment, updatedAt: mine.updatedAt } : null;
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// A participant grants or withdraws consent for their own account and one protocol version.
router.post("/protocols/:id/consent", validateBody(researchConsentSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id);
    if (!protocol) return res.status(404).json({ error: "PROTOCOL_NOT_FOUND", message: "Research protocol not found." });
    if (!(await activeMembership(req.user._id, protocol.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required to participate in this synthetic research demonstration." });
    }

    const values = req.validatedBody;
    const latest = await getMyLatestProtocolConsent(protocol._id, req.user._id);
    if (values.status === "granted" && protocol.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "PROTOCOL_APPLICANT_NOT_PARTICIPANT", message: "The protocol applicant is excluded from the participant consent count for their own study." });
    }
    if (values.status === "granted") {
      if (protocol.status !== "approved") {
        return res.status(409).json({ error: "PROTOCOL_NOT_APPROVED", message: "You can only grant protocol-specific consent after the research protocol is approved." });
      }
      if (values.dataCategories.some((category) => !protocol.dataCategories.includes(category))) {
        return res.status(400).json({ error: "CATEGORY_OUTSIDE_PROTOCOL", message: "Your consent must be limited to categories listed in the approved protocol." });
      }
    } else if (!latest || latest.status !== "granted") {
      return res.status(409).json({ error: "NO_ACTIVE_CONSENT", message: "There is no current protocol-specific consent to withdraw." });
    }

    const record = await ResearchParticipantConsent.create({
      protocolId: protocol._id,
      protocolVersion: protocol.protocolVersion,
      communityKey: protocol.communityKey,
      userId: req.user._id,
      purpose: protocol.purpose,
      scope: "synthetic-demo",
      status: values.status,
      dataCategories: values.dataCategories,
      noticeVersion: values.noticeVersion,
      affirmativeChoice: values.affirmativeChoice
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: values.status === "granted" ? "research.participant_consent_granted" : "research.participant_consent_withdrawn",
      resourceType: "research_participant_consent",
      resourceId: record._id.toString(),
      details: { protocolId: protocol._id.toString(), protocolVersion: protocol.protocolVersion, purpose: protocol.purpose }
    });

    res.status(201).json({
      consent: {
        status: record.status,
        protocolVersion: record.protocolVersion,
        dataCategories: record.dataCategories,
        recordedAt: record.recordedAt
      },
      message: values.status === "granted"
        ? "Your protocol-specific synthetic-demo consent has been recorded."
        : "Your protocol-specific consent withdrawal has been recorded. Future usage checks will exclude your consent."
    });
  } catch (error) {
    next(error);
  }
});

router.get("/protocols/:id/consent/me", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id).select("_id communityKey").lean();
    if (!protocol) return res.status(404).json({ error: "PROTOCOL_NOT_FOUND", message: "Research protocol not found." });
    if (!(await activeMembership(req.user._id, protocol.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required." });
    }
    const records = await ResearchParticipantConsent.find({
      protocolId: protocol._id,
      userId: req.user._id
    }).sort({ createdAt: -1, _id: -1 }).lean();
    res.json({ records });
  } catch (error) {
    next(error);
  }
});

// Only an authorised reviewer who is also an active member of the community may review the protocol.
router.post("/protocols/:id/review", requireRole("reviewer", "admin"), validateBody(researchProtocolReviewSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id);
    if (!protocol || protocol.status !== "pending") {
      return res.status(409).json({ error: "PROTOCOL_NOT_PENDING", message: "Only a pending research protocol can be reviewed." });
    }
    if (protocol.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "The protocol proposer cannot review their own protocol." });
    }
    if (!(await activeMembership(req.user._id, protocol.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEWER_REQUIRED", message: "A protocol reviewer must also have active membership in the affected community." });
    }
    if (!(await activeMembership(protocol.submittedBy, protocol.communityKey))) {
      return res.status(409).json({ error: "PROTOCOL_OWNER_MEMBERSHIP_INACTIVE", message: "The protocol owner must remain an active community member while the protocol is under review." });
    }

    const policy = await getCommunityPolicy(protocol.communityKey);
    const settings = await getResearchSettings(protocol.communityKey, policy ? policy.activeVersion : protocol.policyVersion);
    const waitMs = settings.minimumProtocolReviewDays * 24 * 60 * 60 * 1000;
    if (Date.now() - new Date(protocol.createdAt).getTime() < waitMs) {
      return res.status(409).json({
        error: "COMMUNITY_REVIEW_WINDOW_OPEN",
        message: "The minimum community review period has not elapsed yet."
      });
    }

    const decisionCheck = validateDecisionMethod(policy && policy.activeConfiguration, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }

    const { status, reviewNote, publicReviewSummary } = req.validatedBody;
    if (status === "approved") {
      if (!["approval-reported", "not-required-reported"].includes(protocol.ethicsPosition)) {
        return res.status(409).json({
          error: "ETHICS_POSITION_PENDING",
          message: "Approval is blocked while the applicant reports the external ethics position as pending or not assessed."
        });
      }
      if (settings.ethicsReferenceRequired && protocol.ethicsPosition === "approval-reported" && protocol.ethicsReference.trim().length < 5) {
        return res.status(409).json({ error: "ETHICS_REFERENCE_REQUIRED", message: "The active community policy requires an external ethics decision reference." });
      }
      if (settings.benefitSharingRequired && protocol.benefitCommitments.length === 0) {
        return res.status(409).json({ error: "BENEFIT_PLAN_REQUIRED", message: "The active community policy requires a benefit-sharing plan." });
      }
    }

    const now = new Date();
    const reviewed = await ResearchProtocol.findOneAndUpdate(
      { _id: protocol._id, status: "pending" },
      {
        $set: {
          status,
          reviewedBy: req.user._id,
          reviewedAt: now,
          internalReviewNote: reviewNote,
          publicReviewSummary,
          ...(status === "approved" ? { approvedAt: now } : {})
        }
      },
      { new: true, runValidators: true }
    );
    if (!reviewed) return res.status(409).json({ error: "PROTOCOL_ALREADY_REVIEWED", message: "Another reviewer has already decided this protocol." });

    const appealSettings = await getAppealSettings(protocol.communityKey);
    await recordGovernanceDecision({
      decisionType: "research-protocol",
      subjectType: "research-protocol",
      subjectId: protocol._id,
      communityName: protocol.communityName,
      title: "Research protocol review: " + protocol.title,
      publicSummary: publicReviewSummary,
      outcome: status,
      decisionMethod: decisionCheck.method,
      policyVersion: protocol.policyVersion,
      affectedUserId: protocol.submittedBy,
      decidedBy: req.user._id,
      ...appealSettings
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: protocol.submittedBy,
      action: "research.protocol_reviewed",
      resourceType: "research_protocol",
      resourceId: protocol._id.toString(),
      details: { status, policyVersion: protocol.policyVersion }
    });

    res.json({
      protocol: { id: reviewed._id.toString(), status: reviewed.status, reviewedAt: reviewed.reviewedAt },
      message: status === "approved"
        ? "Protocol approved for the synthetic-demo scope. This does not independently verify any external ethics declaration."
        : "Protocol review decision recorded."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/protocols/:id/status", validateBody(researchRevokeSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id);
    if (!protocol || !["approved", "suspended"].includes(protocol.status)) {
      return res.status(409).json({ error: "PROTOCOL_NOT_ACTIVE", message: "Only an approved or suspended protocol can be suspended or closed." });
    }
    const owner = protocol.submittedBy.toString() === req.user._id.toString();
    if (!owner && !isModerator(req.user)) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only the protocol owner or an authorised moderator can close a protocol." });
    }
    if (isModerator(req.user) && !(await activeMembership(req.user._id, protocol.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEWER_REQUIRED", message: "A moderator must also have active membership in the affected community to suspend its protocol." });
    }
    const nextStatus = isModerator(req.user) ? "suspended" : "closed";
    if (protocol.status === "suspended" && nextStatus === "suspended") {
      return res.status(409).json({ error: "ALREADY_SUSPENDED", message: "This protocol is already suspended." });
    }

    const updated = await ResearchProtocol.findOneAndUpdate(
      { _id: protocol._id, status: protocol.status },
      { $set: {
        status: nextStatus,
        closedBy: req.user._id,
        closedAt: new Date(),
        closureNote: req.validatedBody.note
      } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "PROTOCOL_STATUS_CHANGED", message: "This protocol was updated by another user." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: protocol.submittedBy,
      action: nextStatus === "suspended" ? "research.protocol_suspended" : "research.protocol_closed",
      resourceType: "research_protocol",
      resourceId: protocol._id.toString(),
      details: { status: nextStatus }
    });
    res.json({ protocol: { id: updated._id.toString(), status: updated.status } });
  } catch (error) {
    next(error);
  }
});

// Protocol owner requests a purpose- and category-bound synthetic access approval.
router.post("/protocols/:id/access-requests", validateBody(researchAccessRequestSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The protocol ID is invalid." });
    const protocol = await ResearchProtocol.findById(req.params.id);
    if (!protocol || protocol.status !== "approved") {
      return res.status(409).json({ error: "PROTOCOL_NOT_APPROVED", message: "An access request requires an approved research protocol." });
    }
    if (protocol.submittedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "PROTOCOL_OWNER_REQUIRED", message: "Only the protocol owner can request access under this protocol." });
    }
    if (!(await activeMembership(req.user._id, protocol.communityKey))) {
      return res.status(403).json({ error: "ACTIVE_MEMBERSHIP_REQUIRED", message: "The protocol owner must retain active community membership." });
    }

    const values = req.validatedBody;
    if (values.requestedCategories.some((category) => !protocol.dataCategories.includes(category))) {
      return res.status(400).json({ error: "CATEGORY_OUTSIDE_PROTOCOL", message: "Requested categories must be included in the approved protocol." });
    }

    const settings = await getResearchSettings(protocol.communityKey, protocol.policyVersion);
    const maxDuration = Math.min(settings.maximumAccessDurationDays, protocol.retentionDays);
    if (values.requestedDurationDays > maxDuration) {
      return res.status(400).json({
        error: "ACCESS_DURATION_EXCEEDS_POLICY",
        message: "The requested access duration exceeds the approved protocol retention period or the community policy limit.",
        maximumDays: maxDuration
      });
    }

    const consentCount = await countEligibleConsents(protocol, values.requestedCategories);
    if (consentCount < 1) {
      return res.status(409).json({
        error: "PARTICIPANT_CONSENT_REQUIRED",
        message: "At least one participant must have current protocol-specific consent covering every requested category before an access request can be submitted."
      });
    }

    const request = await ResearchAccessRequest.create({
      protocolId: protocol._id,
      protocolVersion: protocol.protocolVersion,
      communityName: protocol.communityName,
      communityKey: protocol.communityKey,
      submittedBy: req.user._id,
      purpose: protocol.purpose,
      scope: "synthetic-demo",
      requestedCategories: values.requestedCategories,
      requestedDurationDays: values.requestedDurationDays,
      rationale: values.rationale,
      publicSummary: values.publicSummary,
      policyVersion: protocol.policyVersion,
      status: "pending"
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.access_request_submitted",
      resourceType: "research_access_request",
      resourceId: request._id.toString(),
      details: { protocolId: protocol._id.toString(), purpose: protocol.purpose, scope: "synthetic-demo" }
    });
    res.status(201).json({
      request: { id: request._id.toString(), status: request.status },
      currentConsentedParticipants: consentCount,
      message: "Access request submitted for independent community review. No data has been released."
    });
  } catch (error) {
    next(error);
  }
});

router.get("/access-requests", async (req, res, next) => {
  try {
    const requestedKey = req.query.communityKey ? normaliseKey(req.query.communityKey) : "";
    let filter = {};
    if (requestedKey) {
      if (!(await activeMembership(req.user._id, requestedKey)) && !isModerator(req.user)) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required." });
      }
      filter.communityKey = requestedKey;
    } else if (!isModerator(req.user)) {
      const keys = await accessibleCommunityKeys(req.user);
      filter.communityKey = { $in: keys || [] };
    }

    const requests = await ResearchAccessRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(300)
      .populate("submittedBy", "name")
      .lean();
    const protocolIds = Array.from(new Set(requests.map((item) => item.protocolId.toString())));
    const protocols = await ResearchProtocol.find({ _id: { $in: protocolIds } }).select("_id title").lean();
    const titleMap = new Map(protocols.map((item) => [item._id.toString(), item.title]));

    res.json({
      requests: requests.map((request) => publicAccessRequest(
        request,
        { title: titleMap.get(request.protocolId.toString()) },
        { userId: req.user._id, moderator: isModerator(req.user) }
      ))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/access-requests/:id/review", requireRole("reviewer", "admin"), validateBody(researchAccessReviewSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The access request ID is invalid." });
    const request = await ResearchAccessRequest.findById(req.params.id);
    if (!request || request.status !== "pending") {
      return res.status(409).json({ error: "ACCESS_REQUEST_NOT_PENDING", message: "Only a pending research access request can be reviewed." });
    }
    if (request.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "The applicant cannot review their own access request." });
    }
    if (!(await activeMembership(req.user._id, request.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEWER_REQUIRED", message: "An access reviewer must also have active membership in the affected community." });
    }
    if (!(await activeMembership(request.submittedBy, request.communityKey))) {
      return res.status(409).json({ error: "ACCESS_OWNER_MEMBERSHIP_INACTIVE", message: "The access applicant must remain an active community member during review." });
    }

    const protocol = await ResearchProtocol.findById(request.protocolId);
    if (!protocol || protocol.status !== "approved" || protocol.protocolVersion !== request.protocolVersion) {
      return res.status(409).json({ error: "PROTOCOL_NOT_ACTIVE", message: "The linked protocol is not currently approved at the version used by this request." });
    }

    const policy = await getCommunityPolicy(request.communityKey);
    const currentPolicyVersion = policy ? policy.activeVersion : 0;
    const settings = await getResearchSettings(request.communityKey, currentPolicyVersion);
    const maxDuration = Math.min(settings.maximumAccessDurationDays, protocol.retentionDays);
    if (request.requestedDurationDays > maxDuration) {
      return res.status(409).json({ error: "POLICY_DURATION_CHANGED", message: "The current community policy no longer permits the requested access duration." });
    }
    if (settings.benefitSharingRequired && protocol.benefitCommitments.length === 0) {
      return res.status(409).json({ error: "BENEFIT_PLAN_REQUIRED", message: "The current community policy requires a benefit-sharing plan." });
    }

    const decisionCheck = validateDecisionMethod(policy && policy.activeConfiguration, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }

    const { status, reviewNote, publicReviewSummary } = req.validatedBody;
    let consentCount = 0;
    let expiresAt = null;
    if (status === "approved") {
      consentCount = await countEligibleConsents(protocol, request.requestedCategories);
      if (consentCount < 1) {
        return res.status(409).json({ error: "CONSENT_NO_LONGER_VALID", message: "Approval is blocked because no current participant consent covers all requested categories." });
      }
      expiresAt = new Date(Date.now() + request.requestedDurationDays * 24 * 60 * 60 * 1000);
    }

    const reviewedAt = new Date();
    const reviewed = await ResearchAccessRequest.findOneAndUpdate(
      { _id: request._id, status: "pending" },
      { $set: {
        status,
        approvedParticipantCount: consentCount,
        expiresAt,
        reviewNote,
        publicReviewSummary,
        reviewedBy: req.user._id,
        reviewedAt
      } },
      { new: true, runValidators: true }
    );
    if (!reviewed) return res.status(409).json({ error: "ACCESS_REQUEST_ALREADY_REVIEWED", message: "Another reviewer has already decided this request." });

    const appealSettings = await getAppealSettings(request.communityKey);
    await recordGovernanceDecision({
      decisionType: "research-access",
      subjectType: "research-access-request",
      subjectId: request._id,
      communityName: request.communityName,
      title: "Research access review",
      publicSummary: publicReviewSummary,
      outcome: status,
      decisionMethod: decisionCheck.method,
      policyVersion: currentPolicyVersion,
      affectedUserId: request.submittedBy,
      decidedBy: req.user._id,
      ...appealSettings
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: request.submittedBy,
      action: "research.access_request_reviewed",
      resourceType: "research_access_request",
      resourceId: request._id.toString(),
      details: { status, purpose: request.purpose, approvedParticipantCount: consentCount }
    });

    res.json({
      request: {
        id: reviewed._id.toString(),
        status: reviewed.status,
        approvedParticipantCount: reviewed.approvedParticipantCount,
        expiresAt: reviewed.expiresAt
      },
      message: status === "approved"
        ? "A time-limited synthetic-demo authorisation record has been approved. This does not provide a data download or retrieval endpoint."
        : "Research access request decision recorded."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/access-requests/:id/revoke", validateBody(researchRevokeSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The access request ID is invalid." });
    const request = await ResearchAccessRequest.findById(req.params.id);
    if (!request || !["pending", "approved"].includes(request.status)) {
      return res.status(409).json({ error: "ACCESS_REQUEST_NOT_REVOCABLE", message: "Only a pending or approved request can be revoked." });
    }
    const isOwner = request.submittedBy.toString() === req.user._id.toString();
    if (!isOwner && !isModerator(req.user)) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Only the applicant or an authorised moderator can revoke this request." });
    }
    const updated = await ResearchAccessRequest.findOneAndUpdate(
      { _id: request._id, status: request.status },
      { $set: {
        status: "revoked",
        revokedBy: req.user._id,
        revokedAt: new Date(),
        revokeNote: req.validatedBody.note
      } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "ACCESS_REQUEST_CHANGED", message: "The request was updated by another user." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: request.submittedBy,
      action: "research.access_request_revoked",
      resourceType: "research_access_request",
      resourceId: request._id.toString(),
      details: { previousStatus: request.status }
    });
    res.json({ request: { id: updated._id.toString(), status: updated.status, revokedAt: updated.revokedAt } });
  } catch (error) {
    next(error);
  }
});

// Usage entries are declarations only. This API never returns data or runs a research operation.
router.post("/access-requests/:id/usage", validateBody(researchUsageSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The access request ID is invalid." });
    const request = await ResearchAccessRequest.findById(req.params.id);
    if (!request || request.status !== "approved") {
      return res.status(409).json({ error: "ACCESS_NOT_APPROVED", message: "Only an approved access request can receive a usage declaration." });
    }
    if (request.submittedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "ACCESS_OWNER_REQUIRED", message: "Only the access request applicant can record usage under this authorisation." });
    }
    if (!(await activeMembership(req.user._id, request.communityKey))) {
      return res.status(403).json({ error: "ACTIVE_MEMBERSHIP_REQUIRED", message: "The access applicant must remain an active community member to declare usage." });
    }
    if (!request.expiresAt || new Date(request.expiresAt).getTime() <= Date.now()) {
      return res.status(409).json({ error: "ACCESS_EXPIRED", message: "The access authorisation has expired." });
    }

    const protocol = await ResearchProtocol.findById(request.protocolId);
    if (!protocol || protocol.status !== "approved" || protocol.protocolVersion !== request.protocolVersion) {
      return res.status(409).json({ error: "PROTOCOL_NOT_ACTIVE", message: "The linked protocol is no longer approved at the version covered by this request." });
    }

    const currentCount = await countEligibleConsents(protocol, request.requestedCategories);
    if (currentCount < 1) {
      return res.status(409).json({ error: "CONSENT_WITHDRAWN", message: "No current participant consent covers the requested categories. Usage cannot be recorded." });
    }

    const event = await ResearchUsageEvent.create({
      accessRequestId: request._id,
      protocolId: protocol._id,
      communityName: request.communityName,
      communityKey: request.communityKey,
      actorId: req.user._id,
      purpose: request.purpose,
      scope: "synthetic-demo",
      dataCategories: request.requestedCategories,
      operationType: req.validatedBody.operationType,
      activityDescription: req.validatedBody.activityDescription,
      publicSummary: req.validatedBody.publicSummary,
      consentedParticipantCount: currentCount,
      attestedSyntheticOnly: true
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.usage_declared",
      resourceType: "research_usage_event",
      resourceId: event._id.toString(),
      details: {
        protocolId: protocol._id.toString(),
        accessRequestId: request._id.toString(),
        operationType: event.operationType,
        consentedParticipantCount: currentCount
      }
    });

    res.status(201).json({
      usage: {
        id: event._id.toString(),
        operationType: event.operationType,
        consentedParticipantCount: event.consentedParticipantCount,
        recordedAt: event.recordedAt
      },
      message: "Usage declaration recorded. No participant data was accessed, transferred or returned by this endpoint."
    });
  } catch (error) {
    next(error);
  }
});

router.get("/usage", async (req, res, next) => {
  try {
    const requestedKey = req.query.communityKey ? normaliseKey(req.query.communityKey) : "";
    let filter = {};
    if (requestedKey) {
      if (!(await activeMembership(req.user._id, requestedKey)) && !isModerator(req.user)) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required." });
      }
      filter.communityKey = requestedKey;
    } else if (!isModerator(req.user)) {
      const keys = await accessibleCommunityKeys(req.user);
      filter.communityKey = { $in: keys || [] };
    }

    const events = await ResearchUsageEvent.find(filter)
      .sort({ recordedAt: -1 })
      .limit(500)
      .populate("actorId", "name")
      .lean();
    res.json({
      usage: events.map((event) => ({
        id: event._id.toString(),
        protocolId: event.protocolId.toString(),
        communityName: event.communityName,
        actorName: event.actorId && event.actorId.name ? event.actorId.name : "Research applicant",
        purpose: event.purpose,
        dataCategories: event.dataCategories,
        operationType: event.operationType,
        publicSummary: event.publicSummary,
        consentedParticipantCount: event.consentedParticipantCount,
        activityDescription: isModerator(req.user) || event.actorId._id.toString() === req.user._id.toString()
          ? event.activityDescription
          : undefined,
        recordedAt: event.recordedAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

// The protocol owner reports progress on commitments; reported delivery is not independently verified by this software.
router.post("/protocols/:id/benefits/:commitmentId/update", validateBody(researchBenefitUpdateSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id) || !validId(req.params.commitmentId)) {
      return res.status(400).json({ error: "INVALID_ID", message: "The protocol or commitment ID is invalid." });
    }
    const protocol = await ResearchProtocol.findById(req.params.id);
    if (!protocol) return res.status(404).json({ error: "PROTOCOL_NOT_FOUND", message: "Research protocol not found." });
    if (protocol.submittedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "PROTOCOL_OWNER_REQUIRED", message: "Only the protocol owner can report commitment progress." });
    }

    const commitment = protocol.benefitCommitments.id(req.params.commitmentId);
    if (!commitment) return res.status(404).json({ error: "COMMITMENT_NOT_FOUND", message: "Benefit commitment not found." });

    commitment.status = req.validatedBody.status;
    commitment.publicUpdate = req.validatedBody.note;
    commitment.updates.push({
      status: req.validatedBody.status,
      note: req.validatedBody.note,
      updatedBy: req.user._id,
      updatedAt: new Date()
    });
    await protocol.save();

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.benefit_commitment_updated",
      resourceType: "research_protocol",
      resourceId: protocol._id.toString(),
      details: { commitmentId: commitment._id.toString(), status: commitment.status }
    });
    res.json({
      commitment: {
        id: commitment._id.toString(),
        category: commitment.category,
        status: commitment.status,
        publicUpdate: commitment.publicUpdate
      },
      message: "Benefit-sharing progress recorded as a report by the protocol owner."
    });
  } catch (error) {
    next(error);
  }
});

router.get("/reports/:communityKey", async (req, res, next) => {
  try {
    const communityKey = normaliseKey(req.params.communityKey);
    if (!(await activeMembership(req.user._id, communityKey)) && !isModerator(req.user)) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active community membership is required to view this research governance report." });
    }

    const [protocols, requests, usage] = await Promise.all([
      ResearchProtocol.find({ communityKey }).sort({ createdAt: -1 }).limit(300).lean(),
      ResearchAccessRequest.find({ communityKey }).sort({ createdAt: -1 }).limit(500).lean(),
      ResearchUsageEvent.find({ communityKey }).sort({ recordedAt: -1 }).limit(1000).lean()
    ]);

    const protocolCounts = { pending: 0, approved: 0, rejected: 0, suspended: 0, closed: 0 };
    const benefitCounts = { planned: 0, "in-progress": 0, blocked: 0, "reported-delivered": 0 };
    for (const protocol of protocols) {
      if (Object.prototype.hasOwnProperty.call(protocolCounts, protocol.status)) protocolCounts[protocol.status] += 1;
      for (const item of protocol.benefitCommitments || []) {
        if (Object.prototype.hasOwnProperty.call(benefitCounts, item.status)) benefitCounts[item.status] += 1;
      }
    }

    const accessCounts = { pending: 0, approved: 0, rejected: 0, revoked: 0, expired: 0 };
    const now = Date.now();
    for (const request of requests) {
      let status = request.status;
      if (status === "approved" && request.expiresAt && new Date(request.expiresAt).getTime() <= now) status = "expired";
      if (Object.prototype.hasOwnProperty.call(accessCounts, status)) accessCounts[status] += 1;
    }

    const operationCounts = {};
    for (const event of usage) operationCounts[event.operationType] = (operationCounts[event.operationType] || 0) + 1;

    res.json({
      report: {
        communityKey,
        protocolCounts,
        accessRequestCounts: accessCounts,
        benefitCommitmentCounts: benefitCounts,
        usageEventCount: usage.length,
        usageOperationCounts: operationCounts,
        generatedAt: new Date(),
        limits: {
          protocols: 300,
          accessRequests: 500,
          usageEvents: 1000
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
