const mongoose = require("mongoose");

const participationTypes = [
  "community-member",
  "community-worker",
  "community-organisation",
  "civil-society",
  "researcher",
  "other"
];

const selectionMethods = [
  "community-defined",
  "open-call",
  "consensus",
  "election",
  "appointment",
  "other"
];

const decisionMethods = [
  "deliberation",
  "consensus",
  "election",
  "appointment",
  "other"
];

const policyConfigurationSchema = new mongoose.Schema({
  membership: {
    approvalRequired: { type: Boolean, default: true, required: true },
    allowedParticipationTypes: {
      type: [{ type: String, enum: participationTypes }],
      required: true,
      validate: (value) => Array.isArray(value) && value.length > 0
    },
    eligibilityStatement: { type: String, required: true, trim: true, minlength: 20, maxlength: 700 }
  },
  representation: {
    allowedSelectionMethods: {
      type: [{ type: String, enum: selectionMethods }],
      required: true,
      validate: (value) => Array.isArray(value) && value.length > 0
    },
    selfNominationAllowed: { type: Boolean, default: true, required: true },
    termRequired: { type: Boolean, default: false, required: true },
    minimumTermMonths: { type: Number, min: 1, max: 120, default: null },
    maximumTermMonths: { type: Number, min: 1, max: 120, default: null }
  },
  decisionMaking: {
    allowedMethods: {
      type: [{ type: String, enum: decisionMethods }],
      required: true,
      validate: (value) => Array.isArray(value) && value.length > 0
    },
    processDescription: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 }
  },
  // These are mandatory safeguards in this prototype and cannot be disabled by policy configuration.
  conflicts: {
    declarationRequired: { type: Boolean, default: true, required: true, enum: [true] },
    independentReviewRequired: { type: Boolean, default: true, required: true, enum: [true] }
  },
  appeals: {
    enabled: { type: Boolean, default: true, required: true },
    // null means that the community has not set a fixed deadline.
    windowDays: { type: Number, min: 1, max: 365, default: null }
  },
  operations: {
    agendaRequired: { type: Boolean, default: true },
    minutesRequired: { type: Boolean, default: true },
    attendanceRecordRequired: { type: Boolean, default: true },
    resolutionsRequireAgendaItem: { type: Boolean, default: true },
    minimumMeetingNoticeHours: { type: Number, min: 0, max: 720, default: 24 }
  },
  research: {
    communityReviewRequired: { type: Boolean, default: true, required: true, enum: [true] },
    ethicsEvidenceRequired: { type: Boolean, default: true, required: true, enum: [true] },
    benefitPlanRequired: { type: Boolean, default: true, required: true, enum: [true] },
    independentReviewRequired: { type: Boolean, default: true, required: true, enum: [true] },
    participantConsentRequiredForFutureRealData: { type: Boolean, default: true, required: true, enum: [true] },
    maximumGrantDays: { type: Number, min: 1, max: 90, default: 90, required: true },
    usageReportIntervalDays: { type: Number, min: 7, max: 90, default: 30, required: true }
  }
}, { _id: false });

const pendingProposalSchema = new mongoose.Schema({
  configuration: { type: policyConfigurationSchema, required: true },
  rationale: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
  baseVersion: { type: Number, required: true, min: 0 },
  proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  proposedAt: { type: Date, default: Date.now, required: true }
}, { _id: true });

const policyVersionSchema = new mongoose.Schema({
  version: { type: Number, required: true, min: 1 },
  configuration: { type: policyConfigurationSchema, required: true },
  rationale: { type: String, required: true, trim: true, maxlength: 1200 },
  adoptionMethod: {
    type: String,
    enum: ["community-deliberation", "consensus", "election", "appointment", "other"],
    required: true
  },
  decisionMethod: { type: String, enum: decisionMethods, required: true },
  adoptionSummary: { type: String, required: true, trim: true, minlength: 30, maxlength: 800 },
  adoptedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  adoptedAt: { type: Date, default: Date.now, required: true },
  decisionId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceDecision" }
}, { _id: false });

const proposalHistorySchema = new mongoose.Schema({
  status: { type: String, enum: ["withdrawn", "rejected"], required: true },
  baseVersion: { type: Number, required: true, min: 0 },
  rationale: { type: String, required: true, trim: true, maxlength: 1200 },
  publicSummary: { type: String, required: true, trim: true, maxlength: 800 },
  internalNote: { type: String, trim: true, maxlength: 800, default: "" },
  proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  proposedAt: { type: Date, required: true },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  decidedAt: { type: Date, default: Date.now, required: true }
}, { _id: false });

const communityGovernancePolicySchema = new mongoose.Schema({
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, unique: true, index: true },
  activeVersion: { type: Number, default: 0, min: 0, required: true },
  activeConfiguration: { type: policyConfigurationSchema, default: undefined },
  pendingProposal: { type: pendingProposalSchema, default: null },
  history: { type: [policyVersionSchema], default: [] },
  proposalHistory: { type: [proposalHistorySchema], default: [] }
}, { timestamps: true, versionKey: false });

communityGovernancePolicySchema.index({ communityKey: 1 }, { unique: true });

module.exports = mongoose.models.CommunityGovernancePolicy ||
  mongoose.model("CommunityGovernancePolicy", communityGovernancePolicySchema);
