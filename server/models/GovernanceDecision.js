const mongoose = require("mongoose");

const governanceDecisionSchema = new mongoose.Schema({
  decisionType: {
    type: String,
    enum: ["membership", "representative", "conflict-of-interest", "appeal", "community-policy", "research-protocol", "research-access"],
    required: true,
    index: true
  },
  subjectType: { type: String, required: true, maxlength: 60 },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  relatedDecisionId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceDecision" },
  relatedAppealId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceAppeal" },
  communityName: { type: String, required: true, trim: true, maxlength: 120, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  publicSummary: { type: String, required: true, trim: true, minlength: 20, maxlength: 1000 },
  outcome: { type: String, required: true, trim: true, maxlength: 80 },
  decisionMethod: { type: String, enum: ["deliberation", "consensus", "election", "appointment", "other"] },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  // Internal relationship only. This field is never returned by the public decision-register endpoint.
  affectedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  appealOpen: { type: Boolean, default: true, required: true, index: true },
  appealDeadline: { type: Date, default: null },
  decidedAt: { type: Date, default: Date.now, required: true }
}, { timestamps: true, versionKey: false });

governanceDecisionSchema.index({ communityName: 1, decidedAt: -1 });
governanceDecisionSchema.index({ affectedUserId: 1, decidedAt: -1 });

module.exports = mongoose.models.GovernanceDecision ||
  mongoose.model("GovernanceDecision", governanceDecisionSchema);
