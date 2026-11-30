const express = require("express");
const CommunityMembership = require("../models/CommunityMembership");
const CommunityGovernancePolicy = require("../models/CommunityGovernancePolicy");
const ResearchProposal = require("../models/ResearchProposal");
const ResearchAccessGrant = require("../models/ResearchAccessGrant");
const ResearchUsageReport = require("../models/ResearchUsageReport");
const ResearchBenefitCommitment = require("../models/ResearchBenefitCommitment");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  researchProposalSchema,
  communityResearchReviewSchema,
  ethicsEvidenceSchema,
  dataUseAgreementCountersignSchema,
  researchAccessReviewSchema,
  grantStatusChangeSchema,
  researchUsageReportSchema,
  researchUsageReviewSchema,
  researchBenefitUpdateSchema
} = require("../validation/schemas");
const { recordAudit } = require("../services/audit");
const {
  getCommunityPolicy,
  getConfigurationForVersion,
  getResearchSettings
} = require("../services/communityPolicy");
const { validateDecisionMethod } = require("../services/communityPolicy");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated);

function validId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function isModerator(user) {
  return ["reviewer", "admin"].includes(user.role);
}

function keyOf(value) {
  return String(value || "").trim().toLocaleLowerCase();
}

async function activeMembership(userId, communityKey) {
  return CommunityMembership.findOne({
    userId,
    communityKey: keyOf(communityKey),
    status: "active"
  }).select("_id communityName communityKey");
}

async function accessibleCommunityKeys(user) {
  if (user.role === "admin") return null;
  return CommunityMembership.find({
    userId: user._id,
    status: "active"
  }).distinct("communityKey");
}

async function loadProposal(id) {
  if (!validId(id)) return null;
  return ResearchProposal.findById(id);
}

function publicProposal(proposal, viewer, populated, viewerHasCommunityMembership = false) {
  const doc = populated || proposal;
  const applicant = doc.submittedBy;
  const communityReviewer = doc.communityReview && doc.communityReview.reviewedBy;
  const ethicsReviewer = doc.ethicsReview && doc.ethicsReview.recordedBy;
  const accessReviewer = doc.accessReview && doc.accessReview.reviewedBy;
  const countersigner = doc.agreement && doc.agreement.countersignedBy;
  const applicantId = (applicant && applicant._id ? applicant._id : applicant).toString();
  const moderator = isModerator(viewer);
  const result = {
    id: doc._id.toString(),
    communityName: doc.communityName,
    communityKey: doc.communityKey,
    title: doc.title,
    publicSummary: doc.publicSummary,
    researchQuestion: doc.researchQuestion,
    methodologySummary: doc.methodologySummary,
    purpose: doc.purpose,
    leadResearcher: doc.leadResearcher,
    leadOrganisation: doc.leadOrganisation,
    dataScope: doc.dataScope,
    dataCategories: doc.dataCategories,
    accessMode: doc.accessMode,
    requestedDurationDays: doc.requestedDurationDays,
    benefitPlan: doc.benefitPlan,
    policyVersion: doc.policyVersion,
    status: doc.status,
    submittedAt: doc.submittedAt,
    submittedByName: applicant && applicant.name ? applicant.name : "Community member",
    submittedByMe: applicantId === viewer._id.toString(),
    communityReview: {
      status: doc.communityReview.status,
      reviewedAt: doc.communityReview.reviewedAt || null,
      decisionMethod: doc.communityReview.decisionMethod || null,
      publicSummary: doc.communityReview.publicSummary || "",
      reviewedByName: communityReviewer && communityReviewer.name ? communityReviewer.name : null
    },
    ethicsReview: {
      status: doc.ethicsReview.status,
      bodyName: doc.ethicsReview.bodyName || "",
      evidenceReference: (moderator || applicantId === viewer._id.toString())
        ? (doc.ethicsReview.evidenceReference || "")
        : "",
      determinationSummary: doc.ethicsReview.determinationSummary || "",
      recordedAt: doc.ethicsReview.recordedAt || null,
      recordedByName: ethicsReviewer && ethicsReviewer.name ? ethicsReviewer.name : null
    },
    accessReview: {
      status: doc.accessReview.status,
      reviewedAt: doc.accessReview.reviewedAt || null,
      publicSummary: doc.accessReview.publicSummary || "",
      reviewedByName: accessReviewer && accessReviewer.name ? accessReviewer.name : null
    },
    agreement: {
      version: doc.agreement.version,
      requesterAccepted: Boolean(doc.agreement.requesterAcceptedAt),
      requesterAcceptedAt: doc.agreement.requesterAcceptedAt || null,
      countersigned: Boolean(doc.agreement.countersignedAt),
      countersignedAt: doc.agreement.countersignedAt || null,
      countersignedByName: countersigner && countersigner.name ? countersigner.name : null
    },
    canReviewCommunity: moderator && viewerHasCommunityMembership && !doc.communityReview.reviewedBy && applicantId !== viewer._id.toString(),
    canRecordEthics: moderator && viewerHasCommunityMembership && doc.communityReview.status === "approved" &&
      !doc.ethicsReview.recordedBy && applicantId !== viewer._id.toString() &&
      (!communityReviewer || communityReviewer._id?.toString() !== viewer._id.toString()),
    canAcceptAgreement: applicantId === viewer._id.toString() &&
      doc.status === "ethics-cleared" && !doc.agreement.requesterAcceptedAt,
    canCountersignAgreement: moderator && viewerHasCommunityMembership && doc.status === "ethics-cleared" &&
      Boolean(doc.agreement.requesterAcceptedAt) && !doc.agreement.countersignedAt &&
      applicantId !== viewer._id.toString() &&
      (!communityReviewer || communityReviewer._id?.toString() !== viewer._id.toString()) &&
      (!ethicsReviewer || ethicsReviewer._id?.toString() !== viewer._id.toString()),
    canReviewAccess: moderator && viewerHasCommunityMembership && doc.status === "ethics-cleared" &&
      Boolean(doc.agreement.countersignedAt) && doc.accessReview.status === "pending" &&
      applicantId !== viewer._id.toString() &&
      (!communityReviewer || communityReviewer._id?.toString() !== viewer._id.toString()) &&
      (!ethicsReviewer || ethicsReviewer._id?.toString() !== viewer._id.toString()) &&
      (!countersigner || countersigner._id?.toString() !== viewer._id.toString()),
    canActivate: moderator && viewerHasCommunityMembership && doc.status === "access-approved" &&
      applicantId !== viewer._id.toString() &&
      (!communityReviewer || communityReviewer._id?.toString() !== viewer._id.toString()) &&
      (!ethicsReviewer || ethicsReviewer._id?.toString() !== viewer._id.toString()) &&
      (!countersigner || countersigner._id?.toString() !== viewer._id.toString()) &&
      (!accessReviewer || accessReviewer._id?.toString() !== viewer._id.toString())
  };

  if (moderator || result.submittedByMe) {
    result.retentionAndDeletionPlan = doc.retentionAndDeletionPlan;
    result.securityAndMinimisationPlan = doc.securityAndMinimisationPlan;
    result.participantSafeguardsPlan = doc.participantSafeguardsPlan;
    result.ethicsReviewInternal = doc.ethicsReview.determinationSummary || "";
    result.communityReviewInternal = doc.communityReview.internalNote || "";
    result.accessReviewInternal = doc.accessReview.decisionNote || "";
  }
  return result;
}

function publicGrant(grant, proposal, viewer, reportsDue, viewerHasCommunityMembership) {
  const ownerId = grant.granteeUserId && grant.granteeUserId._id
    ? grant.granteeUserId._id.toString()
    : grant.granteeUserId.toString();
  return {
    id: grant._id.toString(),
    proposalId: grant.proposalId.toString(),
    proposalTitle: proposal ? proposal.title : "Research proposal",
    communityName: grant.communityName,
    communityKey: grant.communityKey,
    granteeName: grant.granteeUserId && grant.granteeUserId.name ? grant.granteeUserId.name : "Researcher",
    granteeUserId: ownerId,
    purpose: grant.purpose,
    dataScope: grant.dataScope,
    dataCategories: grant.dataCategories,
    accessMode: grant.accessMode,
    policyVersion: grant.policyVersion,
    agreementVersion: grant.agreementVersion,
    approvedAt: grant.approvedAt,
    startsAt: grant.startsAt,
    expiresAt: grant.expiresAt,
    status: grant.status,
    ...(isModerator(viewer) || ownerId === viewer._id.toString()
      ? { suspensionReason: grant.suspensionReason || "", revocationReason: grant.revocationReason || "" }
      : {}),
    nextReportDueAt: grant.nextReportDueAt,
    lastReportAt: grant.lastReportAt || null,
    reportOverdue: Boolean(reportsDue),
    isMine: ownerId === viewer._id.toString(),
    canRevoke: ownerId === viewer._id.toString() || (isModerator(viewer) && viewerHasCommunityMembership),
    canSuspend: isModerator(viewer) && viewerHasCommunityMembership
  };
}

async function expireOverdueGrants(communityKey, triggeredBy, granteeUserId) {
  const filter = {
    status: { $in: ["active", "suspended"] },
    expiresAt: { $lte: new Date() }
  };
  if (Array.isArray(communityKey)) {
    filter.$or = [{ communityKey: { $in: communityKey } }];
    if (granteeUserId) filter.$or.push({ granteeUserId });
  } else if (communityKey) {
    filter.communityKey = keyOf(communityKey);
  } else if (granteeUserId) {
    filter.granteeUserId = granteeUserId;
  }
  const overdue = await ResearchAccessGrant.find(filter).select("_id proposalId granteeUserId communityKey");
  for (const grant of overdue) {
    const updated = await ResearchAccessGrant.findOneAndUpdate(
      { _id: grant._id, status: { $in: ["active", "suspended"] }, expiresAt: { $lte: new Date() } },
      { $set: { status: "expired" } },
      { new: true }
    );
    if (!updated) continue;
    await ResearchProposal.findOneAndUpdate(
      { _id: grant.proposalId, status: { $in: ["active", "suspended"] } },
      { $set: { status: "expired" } }
    );
    await recordAudit({
      actorId: triggeredBy || grant.granteeUserId,
      subjectId: grant.granteeUserId,
      action: "research.grant_expired",
      resourceType: "research_access_grant",
      resourceId: grant._id.toString(),
      details: { communityKey: grant.communityKey }
    });
  }
}

async function canViewCommunity(user, communityKey) {
  if (user.role === "admin") return true;
  return Boolean(await activeMembership(user._id, communityKey));
}

async function getProposalPopulated(id) {
  return ResearchProposal.findById(id)
    .populate("submittedBy", "name role")
    .populate("communityReview.reviewedBy", "name role")
    .populate("ethicsReview.recordedBy", "name role")
    .populate("accessReview.reviewedBy", "name role")
    .populate("agreement.countersignedBy", "name role");
}

router.get("/proposals", async (req, res, next) => {
  try {
    const keys = await accessibleCommunityKeys(req.user);
    const filter = req.user.role === "admin"
      ? {}
      : { $or: [{ communityKey: { $in: keys || [] } }, { submittedBy: req.user._id }] };
    if (req.query.communityKey) {
      const requestedKey = keyOf(req.query.communityKey);
      if (!(await canViewCommunity(req.user, requestedKey))) {
        return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active membership is required to view this community's research proposals." });
      }
      filter.communityKey = requestedKey;
    }
    const proposals = await ResearchProposal.find(filter)
      .sort({ submittedAt: -1 })
      .limit(200)
      .populate("submittedBy", "name role")
      .populate("communityReview.reviewedBy", "name role")
      .populate("ethicsReview.recordedBy", "name role")
      .populate("accessReview.reviewedBy", "name role")
      .populate("agreement.countersignedBy", "name role")
      .lean();
    const activeKeys = await CommunityMembership.find({ userId: req.user._id, status: "active" }).distinct("communityKey");
    const activeKeySet = new Set(activeKeys);
    res.json({
      proposals: proposals.map((proposal) => publicProposal(
        proposal,
        req.user,
        proposal,
        activeKeySet.has(proposal.communityKey)
      ))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals", validateBody(researchProposalSchema), async (req, res, next) => {
  try {
    const values = req.validatedBody;
    const communityKey = keyOf(values.communityName);
    const membership = await activeMembership(req.user._id, communityKey);
    if (!membership) {
      return res.status(403).json({
        error: "ACTIVE_MEMBERSHIP_REQUIRED",
        message: "Only an active member of the named community can sponsor a research proposal in this prototype."
      });
    }

    const policy = await getCommunityPolicy(communityKey);
    const policyVersion = policy ? policy.activeVersion : 0;
    const researchSettings = await getResearchSettings(communityKey, policyVersion);
    if (values.requestedDurationDays > researchSettings.maximumGrantDays) {
      return res.status(400).json({
        error: "GRANT_DURATION_EXCEEDS_POLICY",
        message: "The requested duration exceeds the maximum grant period set by the active community policy."
      });
    }
    if (!values.benefitPlan.commitments.length) {
      return res.status(400).json({ error: "BENEFIT_COMMITMENTS_REQUIRED", message: "At least one specific, time-bound community benefit commitment is required." });
    }

    const proposal = await ResearchProposal.create({
      ...values,
      communityName: membership.communityName,
      communityKey,
      policyVersion,
      submittedBy: req.user._id,
      status: "submitted",
      communityReview: { status: "pending", policyVersion }
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.proposal_submitted",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { communityKey, purpose: proposal.purpose, dataScope: proposal.dataScope, policyVersion }
    });

    const populated = await getProposalPopulated(proposal._id);
    res.status(201).json({
      proposal: publicProposal(populated, req.user, populated, true),
      message: "Research proposal submitted for community review. Approval does not provide access to any data in this prototype."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/community-review", requireRole("reviewer", "admin"), validateBody(communityResearchReviewSchema), async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (!(await activeMembership(req.user._id, proposal.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "Community research review must be performed by an authorised reviewer/admin with active membership in the community." });
    }
    if (proposal.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "The proposal sponsor cannot review their own research proposal." });
    }
    if (proposal.status !== "submitted" || proposal.communityReview.reviewedBy) {
      return res.status(409).json({ error: "COMMUNITY_REVIEW_NOT_PENDING", message: "This proposal is not awaiting community review." });
    }

    const policyConfiguration = await getConfigurationForVersion(proposal.communityKey, proposal.policyVersion);
    const decisionCheck = validateDecisionMethod(policyConfiguration, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }

    const now = new Date();
    const outcome = req.validatedBody.outcome;
    const updated = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: "submitted", "communityReview.reviewedBy": { $exists: false } },
      { $set: {
        "communityReview.status": outcome,
        "communityReview.reviewedBy": req.user._id,
        "communityReview.reviewedAt": now,
        "communityReview.decisionMethod": decisionCheck.method,
        "communityReview.publicSummary": req.validatedBody.publicSummary,
        "communityReview.internalNote": req.validatedBody.internalNote,
        status: outcome === "approved" ? "community-approved" : "rejected",
        ...(outcome === "rejected" ? { publicRejectionSummary: req.validatedBody.publicSummary } : {})
      } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "COMMUNITY_REVIEW_CONFLICT", message: "Another reviewer has already recorded a community decision." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: proposal.submittedBy,
      action: "research.community_review_recorded",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { outcome, decisionMethod: decisionCheck.method }
    });
    const populated = await getProposalPopulated(updated._id);
    res.json({ proposal: publicProposal(populated, req.user, populated) });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/ethics-evidence", requireRole("reviewer", "admin"), validateBody(ethicsEvidenceSchema), async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (!isModerator(req.user) || proposal.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "INDEPENDENT_ETHICS_RECORDING_REQUIRED", message: "An independent reviewer/admin must record external ethics evidence." });
    }
    if (!(await activeMembership(req.user._id, proposal.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "The ethics evidence recorder must have active membership in the community." });
    }
    if (proposal.status !== "community-approved" || proposal.ethicsReview.recordedBy) {
      return res.status(409).json({ error: "ETHICS_REVIEW_NOT_PENDING", message: "Community approval must be recorded before ethics evidence can be entered." });
    }
    if (proposal.communityReview.reviewedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "REVIEWER_SEPARATION_REQUIRED", message: "The community reviewer cannot record the ethics determination for the same proposal." });
    }

    const values = req.validatedBody;
    const now = new Date();
    const updated = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: "community-approved", "ethicsReview.recordedBy": { $exists: false } },
      { $set: {
        "ethicsReview.status": values.status,
        "ethicsReview.bodyName": values.bodyName,
        "ethicsReview.evidenceReference": values.evidenceReference,
        "ethicsReview.determinationSummary": values.determinationSummary,
        "ethicsReview.recordedBy": req.user._id,
        "ethicsReview.recordedAt": now,
        status: values.status === "rejected" ? "rejected" : "ethics-cleared",
        ...(values.status === "rejected" ? { publicRejectionSummary: values.determinationSummary } : {})
      } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "ETHICS_REVIEW_CONFLICT", message: "Ethics evidence was already recorded." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: proposal.submittedBy,
      action: "research.ethics_evidence_recorded",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { status: values.status, evidenceReference: values.evidenceReference }
    });
    const populated = await getProposalPopulated(updated._id);
    res.json({ proposal: publicProposal(populated, req.user, populated) });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/agreement/accept", async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (proposal.submittedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "PROPOSAL_OWNER_REQUIRED", message: "Only the proposal sponsor can accept the prototype data-use conditions." });
    }
    if (proposal.status !== "ethics-cleared" || proposal.agreement.requesterAcceptedAt) {
      return res.status(409).json({ error: "AGREEMENT_NOT_ACCEPTABLE", message: "The agreement can be accepted once community and ethics review are complete and before it has already been accepted." });
    }

    const updated = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: "ethics-cleared", "agreement.requesterAcceptedAt": { $exists: false } },
      { $set: { "agreement.requesterAcceptedAt": new Date() } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "AGREEMENT_STATE_CHANGED", message: "The agreement state changed. Refresh and try again." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.data_use_conditions_accepted",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { agreementVersion: updated.agreement.version }
    });
    const populated = await getProposalPopulated(updated._id);
    res.json({ proposal: publicProposal(populated, req.user, populated), message: "Prototype data-use conditions acknowledged. This is not an electronic legal signature." });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/agreement/countersign", requireRole("reviewer", "admin"), validateBody(dataUseAgreementCountersignSchema), async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (!(await activeMembership(req.user._id, proposal.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "The agreement countersigner must have active membership in the community." });
    }
    if (proposal.status !== "ethics-cleared" || !proposal.agreement.requesterAcceptedAt || proposal.agreement.countersignedAt) {
      return res.status(409).json({ error: "AGREEMENT_NOT_READY", message: "The proposal sponsor must accept the conditions before an independent moderator countersigns." });
    }
    const reviewerIds = [
      proposal.submittedBy,
      proposal.communityReview.reviewedBy,
      proposal.ethicsReview.recordedBy
    ].filter(Boolean).map(id => id.toString());
    if (reviewerIds.includes(req.user._id.toString())) {
      return res.status(403).json({ error: "REVIEWER_SEPARATION_REQUIRED", message: "The agreement countersigner must be independent of the applicant, community reviewer and ethics evidence recorder." });
    }

    const updated = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: "ethics-cleared", "agreement.requesterAcceptedAt": { $exists: true }, "agreement.countersignedAt": { $exists: false } },
      { $set: {
        "agreement.countersignedBy": req.user._id,
        "agreement.countersignedAt": new Date(),
        "agreement.countersignAcknowledgement": req.validatedBody.acknowledgement
      } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "AGREEMENT_STATE_CHANGED", message: "The agreement state changed. Refresh and try again." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: proposal.submittedBy,
      action: "research.data_use_conditions_countersigned",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { agreementVersion: updated.agreement.version }
    });
    const populated = await getProposalPopulated(updated._id);
    res.json({ proposal: publicProposal(populated, req.user, populated) });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/access-review", requireRole("reviewer", "admin"), validateBody(researchAccessReviewSchema), async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (!(await activeMembership(req.user._id, proposal.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "The access reviewer must have active membership in the community." });
    }
    if (proposal.status !== "ethics-cleared" || !proposal.agreement.requesterAcceptedAt || !proposal.agreement.countersignedAt || proposal.accessReview.reviewedBy) {
      return res.status(409).json({ error: "ACCESS_REVIEW_NOT_READY", message: "Community review, external ethics evidence and both agreement acknowledgements are required before access review." });
    }
    const priorReviewers = [
      proposal.submittedBy,
      proposal.communityReview.reviewedBy,
      proposal.ethicsReview.recordedBy,
      proposal.agreement.countersignedBy
    ].filter(Boolean).map(id => id.toString());
    if (priorReviewers.includes(req.user._id.toString())) {
      return res.status(403).json({ error: "REVIEWER_SEPARATION_REQUIRED", message: "The final access reviewer must be independent of all previous decision-makers." });
    }
    const outcome = req.validatedBody.outcome;
    const now = new Date();
    const updated = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: "ethics-cleared", "agreement.countersignedAt": { $exists: true }, "accessReview.reviewedBy": { $exists: false } },
      { $set: {
        "accessReview.status": outcome,
        "accessReview.reviewedBy": req.user._id,
        "accessReview.reviewedAt": now,
        "accessReview.decisionNote": req.validatedBody.decisionNote,
        "accessReview.publicSummary": req.validatedBody.publicSummary,
        status: outcome === "approved" ? "access-approved" : "rejected",
        ...(outcome === "rejected" ? { publicRejectionSummary: req.validatedBody.publicSummary } : {})
      } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ error: "ACCESS_REVIEW_CONFLICT", message: "Another reviewer has already decided this access request." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: proposal.submittedBy,
      action: "research.access_review_recorded",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { outcome }
    });
    const populated = await getProposalPopulated(updated._id);
    res.json({ proposal: publicProposal(populated, req.user, populated) });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/activate", requireRole("reviewer", "admin"), async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (proposal.status !== "access-approved" || !proposal.agreement.countersignedAt || !proposal.agreement.requesterAcceptedAt) {
      return res.status(409).json({ error: "GRANT_NOT_READY", message: "A grant requires community approval, external ethics evidence, agreement acknowledgement and final access approval." });
    }
    const priorReviewers = [
      proposal.submittedBy,
      proposal.communityReview.reviewedBy,
      proposal.ethicsReview.recordedBy,
      proposal.agreement.countersignedBy,
      proposal.accessReview.reviewedBy
    ].filter(Boolean).map(id => id.toString());
    if (priorReviewers.includes(req.user._id.toString())) {
      return res.status(403).json({ error: "REVIEWER_SEPARATION_REQUIRED", message: "Grant activation must be recorded by a moderator who did not submit, review, countersign or approve this proposal." });
    }
    if (!(await activeMembership(req.user._id, proposal.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_MEMBERSHIP_REQUIRED", message: "Grant activation must be performed by an authorised moderator with active membership in the community." });
    }

    const policy = await getResearchSettings(proposal.communityKey, proposal.policyVersion);
    const duration = Math.min(proposal.requestedDurationDays, policy.maximumGrantDays);
    if (duration < 1) return res.status(409).json({ error: "GRANT_DURATION_INVALID", message: "The policy does not permit a positive grant duration." });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + duration * 24 * 60 * 60 * 1000);
    if (proposal.benefitPlan.commitments.some(item => new Date(item.dueAt) <= now || new Date(item.dueAt) > expiresAt)) {
      return res.status(409).json({
        error: "BENEFIT_DUE_DATE_OUTSIDE_GRANT",
        message: "Every community benefit commitment must have a due date after activation and no later than the proposed grant expiry."
      });
    }
    const nextReportDueAt = new Date(Math.min(
      now.getTime() + policy.usageReportIntervalDays * 24 * 60 * 60 * 1000,
      expiresAt.getTime()
    ));
    const claimed = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: "access-approved" },
      { $set: { status: "active" } },
      { new: true }
    );
    if (!claimed) return res.status(409).json({ error: "PROPOSAL_STATE_CHANGED", message: "This proposal is already activated or has changed state." });

    let grant;
    try {
      grant = await ResearchAccessGrant.create({
        proposalId: proposal._id,
        communityName: proposal.communityName,
        communityKey: proposal.communityKey,
        granteeUserId: proposal.submittedBy,
        purpose: proposal.purpose,
        dataScope: "synthetic-demo",
        dataCategories: proposal.dataCategories,
        accessMode: proposal.accessMode,
        policyVersion: proposal.policyVersion,
        agreementVersion: proposal.agreement.version,
        approvedBy: req.user._id,
        approvedAt: now,
        startsAt: now,
        expiresAt,
        status: "active",
        nextReportDueAt
      });

      const commitments = proposal.benefitPlan.commitments.map(item => ({
        grantId: grant._id,
        proposalId: proposal._id,
        communityName: proposal.communityName,
        communityKey: proposal.communityKey,
        title: item.title,
        description: item.description,
        beneficiary: item.beneficiary,
        dueAt: item.dueAt,
        status: "planned",
        createdBy: proposal.submittedBy
      }));
      await ResearchBenefitCommitment.insertMany(commitments, { ordered: true });
    } catch (error) {
      if (grant) {
        await ResearchBenefitCommitment.deleteMany({ grantId: grant._id });
        await ResearchAccessGrant.deleteOne({ _id: grant._id });
      }
      await ResearchProposal.findOneAndUpdate(
        { _id: proposal._id, status: "active" },
        { $set: { status: "access-approved" } }
      );
      throw error;
    }

    await recordAudit({
      actorId: req.user._id,
      subjectId: proposal.submittedBy,
      action: "research.synthetic_grant_activated",
      resourceType: "research_access_grant",
      resourceId: grant._id.toString(),
      details: { proposalId: proposal._id.toString(), scope: grant.dataScope, expiresAt }
    });

    res.status(201).json({
      grant: {
        id: grant._id.toString(),
        proposalId: grant.proposalId.toString(),
        status: grant.status,
        dataScope: grant.dataScope,
        startsAt: grant.startsAt,
        expiresAt: grant.expiresAt,
        nextReportDueAt: grant.nextReportDueAt
      },
      message: "A time-limited synthetic-demo governance grant has been recorded. No dataset or underlying participant information has been made available."
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "GRANT_ALREADY_EXISTS", message: "A grant already exists for this proposal." });
    next(error);
  }
});

router.post("/proposals/:id/withdraw", async (req, res, next) => {
  try {
    const proposal = await loadProposal(req.params.id);
    if (!proposal) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "Research proposal not found." });
    if (proposal.submittedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "PROPOSAL_OWNER_REQUIRED", message: "Only the proposal sponsor can withdraw the proposal." });
    }
    if (["rejected", "withdrawn", "expired"].includes(proposal.status)) {
      return res.status(409).json({ error: "PROPOSAL_CLOSED", message: "This proposal is already closed." });
    }

    const now = new Date();
    const updated = await ResearchProposal.findOneAndUpdate(
      { _id: proposal._id, status: proposal.status },
      { $set: { status: "withdrawn", withdrawnAt: now, withdrawnBy: req.user._id, withdrawalNote: "Withdrawn by the proposal sponsor." } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "PROPOSAL_STATE_CHANGED", message: "The proposal changed state. Refresh and try again." });

    await ResearchAccessGrant.findOneAndUpdate(
      { proposalId: proposal._id, status: { $in: ["active", "suspended"] } },
      { $set: { status: "revoked", revokedAt: now, revokedBy: req.user._id, revocationReason: "The proposal sponsor withdrew the project." } }
    );
    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "research.proposal_withdrawn",
      resourceType: "research_proposal",
      resourceId: proposal._id.toString(),
      details: { previousStatus: proposal.status }
    });
    res.json({ status: updated.status });
  } catch (error) {
    next(error);
  }
});

router.get("/grants", async (req, res, next) => {
  try {
    const keys = await accessibleCommunityKeys(req.user);
    await expireOverdueGrants(req.user.role === "admin" ? null : (keys || []), req.user._id, req.user.role === "admin" ? null : req.user._id);
    const filter = req.user.role === "admin"
      ? {}
      : { $or: [{ communityKey: { $in: keys || [] } }, { granteeUserId: req.user._id }] };
    const activeMembershipKeys = new Set(await CommunityMembership.find({
      userId: req.user._id,
      status: "active"
    }).distinct("communityKey"));
    const grants = await ResearchAccessGrant.find(filter)
      .sort({ approvedAt: -1 })
      .limit(300)
      .populate("granteeUserId", "name role")
      .lean();
    const proposalIds = grants.map(item => item.proposalId);
    const proposals = await ResearchProposal.find({ _id: { $in: proposalIds } }).select("title").lean();
    const proposalMap = new Map(proposals.map(item => [item._id.toString(), item]));
    const reports = await ResearchUsageReport.find({ grantId: { $in: grants.map(item => item._id) } })
      .select("grantId periodEnd status")
      .lean();
    const reportDates = new Map();
    for (const report of reports) {
      const key = report.grantId.toString();
      if (!reportDates.has(key) || reportDates.get(key) < report.periodEnd) reportDates.set(key, report.periodEnd);
    }
    const now = new Date();
    res.json({
      grants: grants.map(grant => publicGrant(
        grant,
        proposalMap.get(grant.proposalId.toString()),
        req.user,
        grant.status === "active" && grant.nextReportDueAt < now &&
          (!reportDates.get(grant._id.toString()) || reportDates.get(grant._id.toString()) < grant.nextReportDueAt),
        activeMembershipKeys.has(grant.communityKey)
      ))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/grants/:id/revoke", validateBody(grantStatusChangeSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The grant ID is invalid." });
    const grant = await ResearchAccessGrant.findById(req.params.id);
    if (!grant) return res.status(404).json({ error: "GRANT_NOT_FOUND", message: "Research grant not found." });
    const owner = grant.granteeUserId.toString() === req.user._id.toString();
    if (!owner && !isModerator(req.user)) {
      return res.status(403).json({ error: "GRANTEE_OR_MODERATOR_REQUIRED", message: "Only the grantee or an authorised moderator can revoke this grant." });
    }
    if (!owner && !(await activeMembership(req.user._id, grant.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "A moderator must have active membership in the grant's community to revoke it." });
    }
    if (!["active", "suspended"].includes(grant.status)) {
      return res.status(409).json({ error: "GRANT_NOT_ACTIVE", message: "Only an active or suspended grant can be revoked." });
    }

    const now = new Date();
    const updated = await ResearchAccessGrant.findOneAndUpdate(
      { _id: grant._id, status: { $in: ["active", "suspended"] } },
      { $set: {
        status: "revoked",
        revokedAt: now,
        revokedBy: req.user._id,
        revocationReason: req.validatedBody.reason
      } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "GRANT_STATE_CHANGED", message: "The grant status changed. Refresh and try again." });

    await ResearchProposal.findOneAndUpdate(
      { _id: grant.proposalId, status: { $in: ["active", "suspended"] } },
      { $set: { status: owner ? "withdrawn" : "revoked" } }
    );
    await recordAudit({
      actorId: req.user._id,
      subjectId: grant.granteeUserId,
      action: "research.grant_revoked",
      resourceType: "research_access_grant",
      resourceId: grant._id.toString(),
      details: { reason: req.validatedBody.reason }
    });
    res.json({ grant: { id: updated._id.toString(), status: updated.status, revokedAt: updated.revokedAt } });
  } catch (error) {
    next(error);
  }
});

router.post("/grants/:id/suspend", requireRole("reviewer", "admin"), validateBody(grantStatusChangeSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The grant ID is invalid." });
    const grant = await ResearchAccessGrant.findById(req.params.id);
    if (!grant) return res.status(404).json({ error: "GRANT_NOT_FOUND", message: "Research grant not found." });
    if (!(await activeMembership(req.user._id, grant.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "Grant suspension requires active community membership." });
    }
    if (grant.granteeUserId.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_SUSPENSION_REVIEW_BLOCKED", message: "The grantee cannot suspend their own grant through the moderator workflow." });
    }
    if (grant.status !== "active") return res.status(409).json({ error: "GRANT_NOT_ACTIVE", message: "Only an active grant can be suspended." });

    const now = new Date();
    const updated = await ResearchAccessGrant.findOneAndUpdate(
      { _id: grant._id, status: "active" },
      { $set: {
        status: "suspended",
        suspendedAt: now,
        suspendedBy: req.user._id,
        suspensionReason: req.validatedBody.reason
      } },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "GRANT_STATE_CHANGED", message: "The grant status changed. Refresh and try again." });

    await ResearchProposal.findOneAndUpdate(
      { _id: grant.proposalId, status: "active" },
      { $set: { status: "suspended" } }
    );
    await recordAudit({
      actorId: req.user._id,
      subjectId: grant.granteeUserId,
      action: "research.grant_suspended",
      resourceType: "research_access_grant",
      resourceId: grant._id.toString(),
      details: { reason: req.validatedBody.reason }
    });
    res.json({ grant: { id: updated._id.toString(), status: updated.status, suspendedAt: updated.suspendedAt } });
  } catch (error) {
    next(error);
  }
});

router.get("/usage-reports", async (req, res, next) => {
  try {
    const keys = await accessibleCommunityKeys(req.user);
    const filter = isModerator(req.user)
      ? (req.user.role === "admin" ? {} : { communityKey: { $in: keys || [] } })
      : { submittedBy: req.user._id };
    const reports = await ResearchUsageReport.find(filter)
      .sort({ createdAt: -1 })
      .limit(300)
      .populate("submittedBy", "name")
      .populate("reviewedBy", "name")
      .lean();
    const activeMembershipKeys = new Set(await CommunityMembership.find({
      userId: req.user._id,
      status: "active"
    }).distinct("communityKey"));
    res.json({
      reports: reports.map(report => ({
        id: report._id.toString(),
        grantId: report.grantId.toString(),
        proposalId: report.proposalId.toString(),
        communityName: report.communityName,
        periodStart: report.periodStart,
        periodEnd: report.periodEnd,
        syntheticRecordsUsed: report.syntheticRecordsUsed,
        publicOutputSummary: report.publicOutputSummary,
        benefitProgressSummary: report.benefitProgressSummary,
        incidentReported: report.incidentReported,
        incidentSummary: report.incidentSummary || "",
        status: report.status,
        reviewNote: report.reviewNote || "",
        submittedByName: report.submittedBy && report.submittedBy.name ? report.submittedBy.name : "Researcher",
        reviewedByName: report.reviewedBy && report.reviewedBy.name ? report.reviewedBy.name : null,
        createdAt: report.createdAt,
        canReview: isModerator(req.user) && activeMembershipKeys.has(report.communityKey) &&
          (!report.submittedBy || report.submittedBy._id?.toString() !== req.user._id.toString())
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/grants/:id/usage-reports", validateBody(researchUsageReportSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The grant ID is invalid." });
    await expireOverdueGrants();
    const grant = await ResearchAccessGrant.findById(req.params.id);
    if (!grant) return res.status(404).json({ error: "GRANT_NOT_FOUND", message: "Research grant not found." });
    if (grant.granteeUserId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "GRANTEE_REQUIRED", message: "Only the grantee can submit the usage report." });
    }
    if (!["active", "suspended"].includes(grant.status)) {
      return res.status(409).json({ error: "GRANT_CLOSED", message: "A report can only be submitted for an active or suspended grant." });
    }

    const values = req.validatedBody;
    if (new Date(values.periodEnd) > new Date() || new Date(values.periodEnd) < grant.startsAt) {
      return res.status(400).json({ error: "REPORT_PERIOD_INVALID", message: "The reporting period must be completed and fall within the grant period." });
    }
    const periodStart = new Date(values.periodStart);
    const periodEnd = new Date(values.periodEnd);
    if (periodStart < grant.startsAt || periodEnd > grant.expiresAt) {
      return res.status(400).json({ error: "REPORT_OUTSIDE_GRANT_PERIOD", message: "The usage report must fall entirely within the authorised grant period." });
    }
    const duplicate = await ResearchUsageReport.findOne({
      grantId: grant._id,
      periodStart: { $lt: periodEnd },
      periodEnd: { $gt: periodStart }
    }).select("_id");
    if (duplicate) return res.status(409).json({ error: "REPORT_ALREADY_SUBMITTED", message: "A report for this exact period has already been submitted." });

    const report = await ResearchUsageReport.create({
      grantId: grant._id,
      proposalId: grant.proposalId,
      communityName: grant.communityName,
      communityKey: grant.communityKey,
      submittedBy: req.user._id,
      ...values,
      periodStart,
      periodEnd
    });

    const reportPolicy = await getResearchSettings(grant.communityKey, grant.policyVersion);
    const nextReportDueAt = new Date(Math.min(
      periodEnd.getTime() + reportPolicy.usageReportIntervalDays * 24 * 60 * 60 * 1000,
      grant.expiresAt.getTime()
    ));
    await ResearchAccessGrant.findOneAndUpdate(
      { _id: grant._id },
      { $set: { lastReportAt: new Date(), nextReportDueAt } }
    );

    if (values.incidentReported && grant.status === "active") {
      await ResearchAccessGrant.findOneAndUpdate(
        { _id: grant._id, status: "active" },
        { $set: {
          status: "suspended",
          suspendedAt: new Date(),
          suspendedBy: req.user._id,
          suspensionReason: "A potential incident was reported. Independent review is required before any further activity."
        } }
      );
      await ResearchProposal.findOneAndUpdate(
        { _id: grant.proposalId, status: "active" },
        { $set: { status: "suspended" } }
      );
    }

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: values.incidentReported ? "research.usage_report_incident_flagged" : "research.usage_report_submitted",
      resourceType: "research_usage_report",
      resourceId: report._id.toString(),
      details: { grantId: grant._id.toString(), incidentReported: values.incidentReported }
    });
    res.status(201).json({
      report: { id: report._id.toString(), status: report.status, incidentReported: report.incidentReported },
      message: values.incidentReported
        ? "Report submitted and the grant was automatically suspended for independent review."
        : "Usage report submitted for review."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/usage-reports/:id/review", requireRole("reviewer", "admin"), validateBody(researchUsageReviewSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The report ID is invalid." });
    const report = await ResearchUsageReport.findById(req.params.id);
    if (!report) return res.status(404).json({ error: "REPORT_NOT_FOUND", message: "Usage report not found." });
    if (!(await activeMembership(req.user._id, report.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "Usage report review requires active community membership." });
    }
    if (report.submittedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "The researcher who submitted a report cannot review it." });
    }
    if (report.status !== "submitted") {
      return res.status(409).json({ error: "REPORT_ALREADY_REVIEWED", message: "This report has already been reviewed." });
    }

    const reviewed = await ResearchUsageReport.findOneAndUpdate(
      { _id: report._id, status: "submitted" },
      { $set: {
        status: req.validatedBody.status,
        reviewNote: req.validatedBody.reviewNote,
        reviewedBy: req.user._id,
        reviewedAt: new Date()
      } },
      { new: true }
    );
    if (!reviewed) return res.status(409).json({ error: "REPORT_REVIEW_CONFLICT", message: "Another reviewer has already decided this report." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: report.submittedBy,
      action: "research.usage_report_reviewed",
      resourceType: "research_usage_report",
      resourceId: report._id.toString(),
      details: { status: reviewed.status }
    });
    res.json({ report: { id: reviewed._id.toString(), status: reviewed.status, reviewNote: reviewed.reviewNote } });
  } catch (error) {
    next(error);
  }
});

router.get("/benefit-commitments", async (req, res, next) => {
  try {
    const keys = await accessibleCommunityKeys(req.user);
    const filter = req.user.role === "admin"
      ? {}
      : { $or: [{ communityKey: { $in: keys || [] } }, { createdBy: req.user._id }] };
    const commitments = await ResearchBenefitCommitment.find(filter)
      .sort({ dueAt: 1 })
      .limit(500)
      .populate("createdBy", "name")
      .lean();
    const activeMembershipKeys = new Set(await CommunityMembership.find({
      userId: req.user._id,
      status: "active"
    }).distinct("communityKey"));
    res.json({
      commitments: commitments.map(item => ({
        id: item._id.toString(),
        grantId: item.grantId.toString(),
        proposalId: item.proposalId.toString(),
        communityName: item.communityName,
        title: item.title,
        description: item.description,
        beneficiary: item.beneficiary,
        dueAt: item.dueAt,
        status: item.status,
        ownerName: item.createdBy && item.createdBy.name ? item.createdBy.name : "Researcher",
        progress: (item.progress || []).map(entry => ({
          status: entry.status,
          note: entry.note,
          updatedAt: entry.updatedAt
        })),
        canUpdate: Boolean(item.createdBy && item.createdBy._id.toString() === req.user._id.toString()) ||
          (isModerator(req.user) && activeMembershipKeys.has(item.communityKey))
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/benefit-commitments/:id/update", validateBody(researchBenefitUpdateSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ error: "INVALID_ID", message: "The commitment ID is invalid." });
    const commitment = await ResearchBenefitCommitment.findById(req.params.id);
    if (!commitment) return res.status(404).json({ error: "COMMITMENT_NOT_FOUND", message: "Benefit commitment not found." });
    const commitmentOwner = commitment.createdBy.toString() === req.user._id.toString();
    if (!commitmentOwner && !isModerator(req.user)) {
      return res.status(403).json({ error: "COMMITMENT_OWNER_REQUIRED", message: "Only the responsible researcher or an authorised moderator can update this commitment." });
    }
    if (!commitmentOwner && !(await activeMembership(req.user._id, commitment.communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_REVIEW_MEMBERSHIP_REQUIRED", message: "A moderator must have active membership in the community to update its benefit commitments." });
    }

    const updated = await ResearchBenefitCommitment.findOneAndUpdate(
      { _id: commitment._id, status: commitment.status },
      {
        $set: { status: req.validatedBody.status },
        $push: { progress: {
          status: req.validatedBody.status,
          note: req.validatedBody.note,
          updatedBy: req.user._id,
          updatedAt: new Date()
        } }
      },
      { new: true }
    );
    if (!updated) return res.status(409).json({ error: "COMMITMENT_CHANGED", message: "The commitment changed. Refresh and try again." });

    await recordAudit({
      actorId: req.user._id,
      subjectId: commitment.createdBy,
      action: "research.benefit_commitment_updated",
      resourceType: "research_benefit_commitment",
      resourceId: commitment._id.toString(),
      details: { status: updated.status }
    });
    res.json({ commitment: { id: updated._id.toString(), status: updated.status } });
  } catch (error) {
    next(error);
  }
});

router.get("/report/:communityKey", async (req, res, next) => {
  try {
    const communityKey = keyOf(req.params.communityKey);
    if (!(await canViewCommunity(req.user, communityKey))) {
      return res.status(403).json({ error: "COMMUNITY_ACCESS_REQUIRED", message: "Active membership is required to view this community research report." });
    }
    await expireOverdueGrants(communityKey, req.user._id);

    const [proposals, grants, reports, commitments] = await Promise.all([
      ResearchProposal.find({ communityKey }).select("status purpose").lean(),
      ResearchAccessGrant.find({ communityKey }).select("status expiresAt nextReportDueAt lastReportAt").lean(),
      ResearchUsageReport.find({ communityKey }).select("status incidentReported").lean(),
      ResearchBenefitCommitment.find({ communityKey }).select("status dueAt").lean()
    ]);
    const now = new Date();
    const grantCounts = { active: 0, suspended: 0, revoked: 0, expired: 0 };
    for (const grant of grants) if (Object.prototype.hasOwnProperty.call(grantCounts, grant.status)) grantCounts[grant.status] += 1;
    const proposalCounts = { submitted: 0, "community-approved": 0, "ethics-cleared": 0, "access-approved": 0, active: 0, rejected: 0, withdrawn: 0, suspended: 0, revoked: 0, expired: 0 };
    for (const proposal of proposals) if (Object.prototype.hasOwnProperty.call(proposalCounts, proposal.status)) proposalCounts[proposal.status] += 1;
    const reportCounts = { submitted: 0, accepted: 0, "follow-up-required": 0, incidentReports: 0 };
    for (const report of reports) {
      if (Object.prototype.hasOwnProperty.call(reportCounts, report.status)) reportCounts[report.status] += 1;
      if (report.incidentReported) reportCounts.incidentReports += 1;
    }
    const commitmentCounts = { planned: 0, "in-progress": 0, completed: 0, blocked: 0 };
    for (const item of commitments) if (Object.prototype.hasOwnProperty.call(commitmentCounts, item.status)) commitmentCounts[item.status] += 1;
    const overdueReports = grants.filter(grant =>
      grant.status === "active" &&
      grant.nextReportDueAt < now &&
      (!grant.lastReportAt || grant.lastReportAt < grant.nextReportDueAt)
    ).length;
    const overdueCommitments = commitments.filter(item =>
      item.dueAt < now && !["completed"].includes(item.status)
    ).length;

    res.json({
      report: {
        communityKey,
        generatedAt: now,
        proposalCounts,
        grantCounts,
        reportCounts,
        commitmentCounts,
        overdueReports,
        overdueCommitments,
        realDataAccessEnabled: false,
        complianceStatus: overdueReports || overdueCommitments || grantCounts.suspended ? "review-needed" : "no-findings"
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
