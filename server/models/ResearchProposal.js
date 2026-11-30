const mongoose = require("mongoose");

const benefitCommitmentInputSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 140 },
  description: { type: String, required: true, trim: true, minlength: 30, maxlength: 700 },
  beneficiary: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  dueAt: { type: Date, required: true }
}, { _id: false });

const communityReviewSchema = new mongoose.Schema({
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", required: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date },
  decisionMethod: { type: String, enum: ["deliberation", "consensus", "election", "appointment", "other"] },
  publicSummary: { type: String, trim: true, maxlength: 1000, default: "" },
  internalNote: { type: String, trim: true, maxlength: 1000, default: "" },
  policyVersion: { type: Number, min: 0, default: 0, required: true }
}, { _id: false });

const ethicsReviewSchema = new mongoose.Schema({
  status: { type: String, enum: ["pending", "evidence-confirmed", "not-required-confirmed", "rejected"], default: "pending", required: true },
  bodyName: { type: String, trim: true, maxlength: 180, default: "" },
  evidenceReference: { type: String, trim: true, maxlength: 240, default: "" },
  determinationSummary: { type: String, trim: true, maxlength: 1200, default: "" },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  recordedAt: { type: Date }
}, { _id: false });

const accessReviewSchema = new mongoose.Schema({
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", required: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date },
  decisionNote: { type: String, trim: true, maxlength: 1200, default: "" },
  publicSummary: { type: String, trim: true, maxlength: 1000, default: "" }
}, { _id: false });

const agreementSchema = new mongoose.Schema({
  version: { type: String, default: "MINDCOMMON-DUA-0.9", required: true },
  requesterAcceptedAt: { type: Date },
  countersignAcknowledgement: { type: String, trim: true, maxlength: 800, default: "" },
  countersignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  countersignedAt: { type: Date },
  conditions: {
    syntheticDataOnly: { type: Boolean, default: true, required: true, enum: [true] },
    noReidentification: { type: Boolean, default: true, required: true, enum: [true] },
    noRedistribution: { type: Boolean, default: true, required: true, enum: [true] },
    purposeLimitation: { type: Boolean, default: true, required: true, enum: [true] },
    reportIncidents: { type: Boolean, default: true, required: true, enum: [true] },
    reportOutputsAndBenefits: { type: Boolean, default: true, required: true, enum: [true] }
  }
}, { _id: false });

const researchProposalSchema = new mongoose.Schema({
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 10, maxlength: 180 },
  publicSummary: { type: String, required: true, trim: true, minlength: 40, maxlength: 2000 },
  researchQuestion: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
  methodologySummary: { type: String, required: true, trim: true, minlength: 40, maxlength: 2000 },
  purpose: { type: String, enum: ["research", "ai"], required: true },
  leadResearcher: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  leadOrganisation: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  dataScope: { type: String, enum: ["synthetic-demo"], default: "synthetic-demo", required: true },
  dataCategories: {
    type: [{ type: String, enum: ["synthetic-governance-metadata", "synthetic-consent-metadata", "synthetic-operations-metadata"] }],
    required: true,
    validate: (items) => Array.isArray(items) && items.length > 0
  },
  accessMode: { type: String, enum: ["aggregate-only", "synthetic-records"], required: true },
  requestedDurationDays: { type: Number, min: 1, max: 90, required: true },
  retentionAndDeletionPlan: { type: String, required: true, trim: true, minlength: 40, maxlength: 1200 },
  securityAndMinimisationPlan: { type: String, required: true, trim: true, minlength: 40, maxlength: 1600 },
  participantSafeguardsPlan: { type: String, required: true, trim: true, minlength: 40, maxlength: 1600 },
  futureRealDataBoundaryAcknowledged: { type: Boolean, required: true, enum: [true] },
  benefitPlan: {
    communityBenefitSummary: { type: String, required: true, trim: true, minlength: 40, maxlength: 1600 },
    returnOutputs: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
    capacityBuilding: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
    communityOversight: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
    commitments: { type: [benefitCommitmentInputSchema], required: true, validate: (items) => Array.isArray(items) && items.length > 0 }
  },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  status: {
    type: String,
    enum: ["submitted", "community-approved", "ethics-cleared", "access-approved", "active", "rejected", "withdrawn", "suspended", "revoked", "expired"],
    default: "submitted",
    required: true,
    index: true
  },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  submittedAt: { type: Date, default: Date.now, required: true },
  communityReview: { type: communityReviewSchema, default: () => ({}) },
  ethicsReview: { type: ethicsReviewSchema, default: () => ({}) },
  accessReview: { type: accessReviewSchema, default: () => ({}) },
  agreement: { type: agreementSchema, default: () => ({}) },
  publicRejectionSummary: { type: String, trim: true, maxlength: 1000, default: "" },
  withdrawnAt: { type: Date },
  withdrawnBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  withdrawalNote: { type: String, trim: true, maxlength: 800, default: "" }
}, { timestamps: true, versionKey: false });

researchProposalSchema.index({ communityKey: 1, status: 1, submittedAt: -1 });
researchProposalSchema.index({ submittedBy: 1, submittedAt: -1 });

module.exports = mongoose.models.ResearchProposal ||
  mongoose.model("ResearchProposal", researchProposalSchema);
