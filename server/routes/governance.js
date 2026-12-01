const express = require("express");
const mongoose = require("mongoose");
const GovernanceProposal = require("../models/GovernanceProposal");
const GovernanceResponse = require("../models/GovernanceResponse");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
  governanceProposalSchema,
  governanceResponseSchema,
  governanceModerationSchema
} = require("../validation/schemas");
const { recordAudit } = require("../services/audit");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated);

const RESPONSE_STANCES = ["support", "concern", "question", "suggestion"];

function validId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

router.get("/proposals", async (req, res, next) => {
  try {
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 50));
    const requestedStatus = String(req.query.status || "all");
    const filter = {};
    if (["open", "closed"].includes(requestedStatus)) filter.status = requestedStatus;

    const [proposals, total] = await Promise.all([
      GovernanceProposal.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      GovernanceProposal.countDocuments(filter)
    ]);

    const proposalIds = proposals.map((proposal) => proposal._id);
    const grouped = proposalIds.length
      ? await GovernanceResponse.aggregate([
          { $match: { proposalId: { $in: proposalIds } } },
          { $group: { _id: { proposalId: "$proposalId", stance: "$stance" }, count: { $sum: 1 } } }
        ])
      : [];

    const ownResponses = proposalIds.length
      ? await GovernanceResponse.find({ proposalId: { $in: proposalIds }, userId: req.user._id }).lean()
      : [];

    // Only reviewers/stewards can inspect individual comments; contributor identity is never returned.
    const moderatorResponses = ["reviewer", "admin"].includes(req.user.role) && proposalIds.length
      ? await GovernanceResponse.find({ proposalId: { $in: proposalIds } })
          .select("proposalId stance comment createdAt updatedAt")
          .sort({ createdAt: -1 })
          .lean()
      : [];

    const summaryByProposal = new Map();
    for (const proposalId of proposalIds) {
      summaryByProposal.set(proposalId.toString(), {
        support: 0,
        concern: 0,
        question: 0,
        suggestion: 0,
        total: 0
      });
    }
    for (const entry of grouped) {
      const summary = summaryByProposal.get(entry._id.proposalId.toString());
      if (summary && RESPONSE_STANCES.includes(entry._id.stance)) {
        summary[entry._id.stance] = entry.count;
        summary.total += entry.count;
      }
    }

    const ownByProposal = new Map(ownResponses.map((response) => [
      response.proposalId.toString(),
      {
        stance: response.stance,
        comment: response.comment,
        updatedAt: response.updatedAt
      }
    ]));

    const moderatorByProposal = new Map();
    for (const response of moderatorResponses) {
      const key = response.proposalId.toString();
      if (!moderatorByProposal.has(key)) moderatorByProposal.set(key, []);
      moderatorByProposal.get(key).push({
        stance: response.stance,
        comment: response.comment,
        createdAt: response.createdAt,
        updatedAt: response.updatedAt
      });
    }

    res.json({
      proposals: proposals.map((proposal) => ({
        id: proposal._id.toString(),
        title: proposal.title,
        category: proposal.category,
        description: proposal.description,
        status: proposal.status,
        createdAt: proposal.createdAt,
        updatedAt: proposal.updatedAt,
        createdByMe: proposal.createdBy.toString() === req.user._id.toString(),
        responseSummary: summaryByProposal.get(proposal._id.toString()),
        myResponse: ownByProposal.get(proposal._id.toString()) || null,
        moderationHistory: (proposal.moderationHistory || []).map((entry) => ({
          status: entry.status,
          note: entry.note,
          createdAt: entry.createdAt
        })),
        ...(moderatorResponses.length || ["reviewer", "admin"].includes(req.user.role)
          ? { moderatedFeedback: moderatorByProposal.get(proposal._id.toString()) || [] }
          : {})
      })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals", validateBody(governanceProposalSchema), async (req, res, next) => {
  try {
    const proposal = await GovernanceProposal.create({
      ...req.validatedBody,
      createdBy: req.user._id,
      status: "open"
    });

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "governance.proposal_created",
      resourceType: "governance_proposal",
      resourceId: proposal._id.toString(),
      details: { category: proposal.category }
    });

    res.status(201).json({
      proposal: {
        id: proposal._id.toString(),
        title: proposal.title,
        category: proposal.category,
        status: proposal.status,
        createdAt: proposal.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post("/proposals/:id/responses", validateBody(governanceResponseSchema), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ error: "INVALID_ID", message: "The proposal ID is invalid." });
    }

    // Atomically claim that the proposal is still open. If a moderator closes first,
    // this conditional update fails; if this update wins first, the response is ordered
    // before the closure in the proposal document's write history.
    const proposalId = new mongoose.Types.ObjectId(req.params.id);
    const proposal = await GovernanceProposal.findOneAndUpdate(
      { _id: proposalId, status: "open" },
      { $inc: { feedbackRevision: 1 } },
      { new: true }
    ).select("_id status");
    if (!proposal) {
      const exists = await GovernanceProposal.exists({ _id: proposalId });
      if (!exists) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "The proposal was not found." });
      return res.status(409).json({ error: "PROPOSAL_CLOSED", message: "This discussion is closed and no longer accepts feedback." });
    }

    const response = await GovernanceResponse.findOneAndUpdate(
      { proposalId: proposal._id, userId: req.user._id },
      { $set: { stance: req.validatedBody.stance, comment: req.validatedBody.comment } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    await recordAudit({
      actorId: req.user._id,
      subjectId: req.user._id,
      action: "governance.feedback_submitted",
      resourceType: "governance_proposal",
      resourceId: proposal._id.toString(),
      details: { stance: response.stance }
    });

    res.status(200).json({
      response: {
        stance: response.stance,
        comment: response.comment,
        updatedAt: response.updatedAt
      },
      message: "Your feedback has been saved. You may revise it while the discussion remains open."
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "RESPONSE_CONFLICT", message: "Your feedback was updated elsewhere. Refresh the discussion and try again." });
    }
    next(error);
  }
});

router.post(
  "/proposals/:id/moderate",
  requireRole("reviewer", "admin"),
  validateBody(governanceModerationSchema),
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({ error: "INVALID_ID", message: "The proposal ID is invalid." });
      }

      const { status, note } = req.validatedBody;
      const currentStatus = status === "closed" ? "open" : "closed";
      const proposal = await GovernanceProposal.findOneAndUpdate(
        { _id: req.params.id, status: currentStatus },
        {
          $set: { status },
          $push: {
            moderationHistory: {
              moderatorId: req.user._id,
              status,
              note,
              createdAt: new Date()
            }
          }
        },
        { new: true, runValidators: true }
      );

      if (!proposal) {
        const exists = await GovernanceProposal.exists({ _id: req.params.id });
        if (!exists) return res.status(404).json({ error: "PROPOSAL_NOT_FOUND", message: "The proposal was not found." });
        return res.status(409).json({ error: "STATUS_CONFLICT", message: "The proposal status changed. Refresh and try again." });
      }

      await recordAudit({
        actorId: req.user._id,
        action: status === "closed" ? "governance.proposal_closed" : "governance.proposal_reopened",
        resourceType: "governance_proposal",
        resourceId: proposal._id.toString(),
        details: { status }
      });

      res.json({
        proposal: { id: proposal._id.toString(), status: proposal.status },
        message: status === "closed"
          ? "The discussion is closed. Feedback remains in its history."
          : "The discussion is open again and can receive feedback."
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
