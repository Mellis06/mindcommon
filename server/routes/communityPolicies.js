const express = require("express");
const CommunityMembership = require("../models/CommunityMembership");
const CommunityGovernancePolicy = require("../models/CommunityGovernancePolicy");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  communityPolicyProposalSchema,
  communityPolicyActivationSchema,
  communityPolicyRejectionSchema
} = require("../validation/schemas");
const { recordAudit } = require("../services/audit");
const { recordGovernanceDecision } = require("../services/governanceDecisions");
const { validateDecisionMethod } = require("../services/communityPolicy");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated);

function validId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function isModerator(user) {
  return ["reviewer", "admin"].includes(user.role);
}

function publicPolicy(policy, userId) {
  const pending = policy.pendingProposal;
  return {
    id: policy._id.toString(),
    communityName: policy.communityName,
    communityKey: policy.communityKey,
    activeVersion: policy.activeVersion,
    activeConfiguration: policy.activeConfiguration || null,
    proposalHistory: (policy.proposalHistory || []).map((entry) => ({
      status: entry.status,
      baseVersion: entry.baseVersion,
      publicSummary: entry.publicSummary,
      proposedAt: entry.proposedAt,
      decidedAt: entry.decidedAt
    })),
    history: (policy.history || []).map((entry) => ({
      version: entry.version,
      rationale: entry.rationale,
      configuration: entry.configuration,
      adoptionMethod: entry.adoptionMethod,
      decisionMethod: entry.decisionMethod,
      adoptionSummary: entry.adoptionSummary,
      adoptedAt: entry.adoptedAt
    })),
    pendingProposal: pending ? {
      id: pending._id.toString(),
      rationale: pending.rationale,
      configuration: pending.configuration,
      baseVersion: pending.baseVersion,
      proposedAt: pending.proposedAt,
      proposedByMe: pending.proposedBy.toString() === userId.toString()
    } : null
  };
}

router.get("/", async (req, res, next) => {
  try {
    let filter = {};
    if (!isModerator(req.user)) {
      const memberships = await CommunityMembership.find({
        userId: req.user._id,
        status: "active"
      }).select("communityKey").lean();
      const keys = memberships.map((membership) => membership.communityKey);
      filter = keys.length ? { communityKey: { $in: keys } } : { _id: { $exists: false } };
    }

    const policies = await CommunityGovernancePolicy.find(filter)
      .sort({ communityName: 1 })
      .lean();

    res.json({
      policies: policies.map((policy) => publicPolicy(policy, req.user._id))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/", validateBody(communityPolicyProposalSchema), async (req, res, next) => {
  try {
    const { communityName, configuration, rationale } = req.validatedBody;
    const communityKey = communityName.trim().toLocaleLowerCase();

    const membership = await CommunityMembership.findOne({
      userId: req.user._id,
      communityKey,
      status: "active"
    }).select("_id communityName communityKey");

    if (!membership) {
      return res.status(403).json({
        error: "ACTIVE_MEMBERSHIP_REQUIRED",
        message: "Only a member with an active membership in this community can propose its governance policy."
      });
    }

    let policy = await CommunityGovernancePolicy.findOne({ communityKey });
    if (policy) {
      if (policy.pendingProposal) {
        return res.status(409).json({
          error: "POLICY_PROPOSAL_PENDING",
          message: "This community already has a policy proposal awaiting review."
        });
      }

      const pendingProposal = {
        configuration,
        rationale,
        baseVersion: policy.activeVersion,
        proposedBy: req.user._id,
        proposedAt: new Date()
      };

      policy = await CommunityGovernancePolicy.findOneAndUpdate(
        {
          _id: policy._id,
          activeVersion: policy.activeVersion,
          pendingProposal: null
        },
        { $set: { pendingProposal } },
        { new: true, runValidators: true }
      );

      if (!policy) {
        return res.status(409).json({
          error: "POLICY_CHANGED",
          message: "The policy changed while your proposal was being submitted. Refresh and try again."
        });
      }
    } else {
      try {
        policy = await CommunityGovernancePolicy.create({
          communityName: membership.communityName,
          communityKey,
          activeVersion: 0,
          pendingProposal: {
            configuration,
            rationale,
            baseVersion: 0,
            proposedBy: req.user._id,
            proposedAt: new Date()
          }
        });
      } catch (error) {
        if (error.code === 11000) {
          return res.status(409).json({
            error: "POLICY_PROPOSAL_CONFLICT",
            message: "A policy record was created for this community at the same time. Refresh and try again."
          });
        }
        throw error;
      }
    }

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "community_policy.proposed",
      resourceType: "community_policy",
      resourceId: policy._id.toString(),
      details: { baseVersion: policy.pendingProposal.baseVersion }
    });

    res.status(201).json({
      policy: publicPolicy(policy.toObject(), req.user._id),
      message: "Policy proposal submitted. A different authorised reviewer must record its adoption before it becomes active."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/activate", requireRole("reviewer", "admin"), validateBody(communityPolicyActivationSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "INVALID_ID", message: "The community policy ID is invalid." });
    }

    const current = await CommunityGovernancePolicy.findById(req.params.id);
    if (!current || !current.pendingProposal) {
      return res.status(404).json({ error: "POLICY_PROPOSAL_NOT_FOUND", message: "There is no pending policy proposal for this community." });
    }

    const proposal = current.pendingProposal;
    if (proposal.proposedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({
        error: "SELF_REVIEW_BLOCKED",
        message: "The person who proposed a policy cannot activate it."
      });
    }

    const decisionCheck = validateDecisionMethod(proposal.configuration, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({
        error: decisionCheck.error,
        message: decisionCheck.message
      });
    }

    const nextVersion = current.activeVersion + 1;
    const adoptedAt = new Date();
    const historyEntry = {
      version: nextVersion,
      configuration: proposal.configuration,
      rationale: proposal.rationale,
      adoptionMethod: req.validatedBody.adoptionMethod,
      decisionMethod: decisionCheck.method,
      adoptionSummary: req.validatedBody.adoptionSummary,
      adoptedBy: req.user._id,
      adoptedAt
    };

    // One conditional document update makes the new policy version active and clears the
    // pending proposal atomically. A stale proposal cannot overwrite a newer active version.
    const activated = await CommunityGovernancePolicy.findOneAndUpdate(
      {
        _id: current._id,
        activeVersion: proposal.baseVersion,
        "pendingProposal._id": proposal._id,
        "pendingProposal.proposedBy": { $ne: req.user._id }
      },
      {
        $set: {
          activeVersion: nextVersion,
          activeConfiguration: proposal.configuration,
          pendingProposal: null
        },
        $push: { history: historyEntry }
      },
      { new: true, runValidators: true }
    );

    if (!activated) {
      return res.status(409).json({
        error: "POLICY_VERSION_CONFLICT",
        message: "The proposal is no longer current. Refresh the policy and submit a new proposal."
      });
    }

    const decision = await recordGovernanceDecision({
      decisionType: "community-policy",
      subjectType: "community-governance-policy",
      subjectId: activated._id,
      communityName: activated.communityName,
      title: "Community governance policy v" + nextVersion + " adopted",
      publicSummary: req.validatedBody.adoptionSummary,
      outcome: "activated",
      decisionMethod: decisionCheck.method,
      policyVersion: nextVersion,
      decidedBy: req.user._id,
      appealOpen: false
    });

    await CommunityGovernancePolicy.updateOne(
      { _id: activated._id, activeVersion: nextVersion, "history.version": nextVersion },
      { $set: { "history.$.decisionId": decision._id } }
    );

    await recordAudit({
      actorId: req.user._id,
      subjectId: proposal.proposedBy,
      action: "community_policy.activated",
      resourceType: "community_policy",
      resourceId: activated._id.toString(),
      details: { version: nextVersion, adoptionMethod: req.validatedBody.adoptionMethod }
    });

    res.json({
      policy: publicPolicy(activated.toObject(), req.user._id),
      message: "Community policy v" + nextVersion + " is now active. New governance actions will use this version."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/reject", requireRole("reviewer", "admin"), validateBody(communityPolicyRejectionSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "INVALID_ID", message: "The community policy ID is invalid." });
    }
    const current = await CommunityGovernancePolicy.findById(req.params.id);
    if (!current || !current.pendingProposal) {
      return res.status(404).json({ error: "POLICY_PROPOSAL_NOT_FOUND", message: "There is no pending policy proposal for this community." });
    }
    const pending = current.pendingProposal;
    if (pending.proposedBy.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: "SELF_REVIEW_BLOCKED", message: "The person who proposed a policy cannot reject it." });
    }
    const decisionConfiguration = current.activeConfiguration || pending.configuration;
    const decisionCheck = validateDecisionMethod(decisionConfiguration, req.validatedBody.decisionMethod);
    if (!decisionCheck.valid) {
      return res.status(400).json({ error: decisionCheck.error, message: decisionCheck.message });
    }

    const policy = await CommunityGovernancePolicy.findOneAndUpdate(
      {
        _id: current._id,
        activeVersion: pending.baseVersion,
        "pendingProposal._id": pending._id,
        "pendingProposal.proposedBy": { $ne: req.user._id }
      },
      {
        $set: { pendingProposal: null },
        $push: {
          proposalHistory: {
            status: "rejected",
            baseVersion: pending.baseVersion,
            rationale: pending.rationale,
            publicSummary: req.validatedBody.publicSummary,
            internalNote: req.validatedBody.note,
            proposedBy: pending.proposedBy,
            proposedAt: pending.proposedAt,
            decidedBy: req.user._id,
            decidedAt: new Date()
          }
        }
      },
      { new: true }
    );
    if (!policy) {
      return res.status(409).json({
        error: "POLICY_VERSION_CONFLICT",
        message: "The proposal changed or was already decided. Refresh and try again."
      });
    }

    const decision = await recordGovernanceDecision({
      decisionType: "community-policy",
      subjectType: "community-policy-proposal",
      subjectId: policy._id,
      communityName: policy.communityName,
      title: "Community governance policy proposal not adopted",
      publicSummary: req.validatedBody.publicSummary,
      outcome: "rejected",
      decisionMethod: decisionCheck.method,
      policyVersion: current.activeVersion,
      affectedUserId: pending.proposedBy,
      decidedBy: req.user._id,
      appealOpen: false
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: pending.proposedBy,
      action: "community_policy.rejected",
      resourceType: "community_policy",
      resourceId: policy._id.toString(),
      details: { baseVersion: pending.baseVersion, decisionId: decision._id.toString() }
    });

    res.json({
      policy: publicPolicy(policy.toObject(), req.user._id),
      message: "Policy proposal rejected. The current active policy remains unchanged."
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/cancel", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "INVALID_ID", message: "The community policy ID is invalid." });
    }

    const current = await CommunityGovernancePolicy.findOne({
      _id: req.params.id,
      "pendingProposal.proposedBy": req.user._id
    });
    if (!current || !current.pendingProposal) {
      return res.status(404).json({
        error: "POLICY_PROPOSAL_NOT_FOUND",
        message: "Your pending policy proposal was not found."
      });
    }
    const pending = current.pendingProposal;
    const policy = await CommunityGovernancePolicy.findOneAndUpdate(
      {
        _id: current._id,
        activeVersion: pending.baseVersion,
        "pendingProposal._id": pending._id,
        "pendingProposal.proposedBy": req.user._id
      },
      {
        $set: { pendingProposal: null },
        $push: {
          proposalHistory: {
            status: "withdrawn",
            baseVersion: pending.baseVersion,
            rationale: pending.rationale,
            publicSummary: "The policy proposal was withdrawn by its proposer before adoption.",
            internalNote: "",
            proposedBy: pending.proposedBy,
            proposedAt: pending.proposedAt,
            decidedBy: req.user._id,
            decidedAt: new Date()
          }
        }
      },
      { new: true }
    );

    if (!policy) {
      return res.status(404).json({
        error: "POLICY_PROPOSAL_NOT_FOUND",
        message: "Your pending policy proposal was not found."
      });
    }

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "community_policy.proposal_cancelled",
      resourceType: "community_policy",
      resourceId: policy._id.toString(),
      details: {}
    });

    res.json({ policy: publicPolicy(policy.toObject(), req.user._id), message: "Your pending policy proposal was withdrawn." });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
