const mongoose = require("mongoose");

const researchAccessRequestSchema = new mongoose.Schema({
  protocolId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProtocol", required: true, index: true },
  protocolVersion: { type: Number, min: 1, required: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  purpose: { type: String, enum: ["research", "ai"], required: true },
  scope: { type: String, enum: ["synthetic-demo"], default: "synthetic-demo", required: true },
  requestedCategories: {
    type: [{ type: String, enum: ["synthetic-demographic", "synthetic-programme-activity", "synthetic-consent-metadata", "synthetic-governance-metadata"] }],
    required: true,
    validate: (value) => Array.isArray(value) && value.length > 0
  },
  requestedDurationDays: { type: Number, min: 1, max: 365, required: true },
  rationale: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
  publicSummary: { type: String, required: true, trim: true, minlength: 30, maxlength: 1000 },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected", "revoked"],
    default: "pending",
    required: true,
    index: true
  },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  approvedParticipantCount: { type: Number, min: 0, default: 0, required: true },
  reviewNote: { type: String, trim: true, maxlength: 1000, default: "" },
  publicReviewSummary: { type: String, trim: true, maxlength: 1000, default: "" },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date },
  expiresAt: { type: Date, index: true },
  revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  revokedAt: { type: Date },
  revokeNote: { type: String, trim: true, maxlength: 800, default: "" }
}, { timestamps: true, versionKey: false });

researchAccessRequestSchema.index({ communityKey: 1, status: 1, createdAt: -1 });
researchAccessRequestSchema.index({ submittedBy: 1, createdAt: -1 });

module.exports = mongoose.models.ResearchAccessRequest ||
  mongoose.model("ResearchAccessRequest", researchAccessRequestSchema);
