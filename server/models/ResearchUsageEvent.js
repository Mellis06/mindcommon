const mongoose = require("mongoose");

const researchUsageEventSchema = new mongoose.Schema({
  accessRequestId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchAccessRequest", required: true, index: true },
  protocolId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProtocol", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  purpose: { type: String, enum: ["research", "ai"], required: true },
  scope: { type: String, enum: ["synthetic-demo"], default: "synthetic-demo", required: true },
  dataCategories: {
    type: [{ type: String, enum: ["synthetic-demographic", "synthetic-programme-activity", "synthetic-consent-metadata", "synthetic-governance-metadata"] }],
    required: true
  },
  operationType: {
    type: String,
    enum: ["aggregate-analysis", "descriptive-statistics", "quality-check", "ai-evaluation", "report-generation", "other"],
    required: true
  },
  activityDescription: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 },
  publicSummary: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 },
  consentedParticipantCount: { type: Number, min: 1, required: true },
  attestedSyntheticOnly: { type: Boolean, required: true, enum: [true] },
  recordedAt: { type: Date, default: Date.now, required: true }
}, { timestamps: true, versionKey: false });

researchUsageEventSchema.index({ communityKey: 1, recordedAt: -1 });
researchUsageEventSchema.index({ accessRequestId: 1, recordedAt: -1 });

module.exports = mongoose.models.ResearchUsageEvent ||
  mongoose.model("ResearchUsageEvent", researchUsageEventSchema);
