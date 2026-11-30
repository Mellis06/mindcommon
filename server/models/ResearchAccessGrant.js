const mongoose = require("mongoose");

const researchAccessGrantSchema = new mongoose.Schema({
  proposalId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProposal", required: true, unique: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  granteeUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  purpose: { type: String, enum: ["research", "ai"], required: true },
  dataScope: { type: String, enum: ["synthetic-demo"], default: "synthetic-demo", required: true },
  dataCategories: {
    type: [{ type: String, enum: ["synthetic-governance-metadata", "synthetic-consent-metadata", "synthetic-operations-metadata"] }],
    required: true
  },
  accessMode: { type: String, enum: ["aggregate-only", "synthetic-records"], required: true },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  agreementVersion: { type: String, required: true },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  approvedAt: { type: Date, default: Date.now, required: true },
  startsAt: { type: Date, default: Date.now, required: true },
  expiresAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ["active", "suspended", "revoked", "expired"], default: "active", required: true, index: true },
  suspensionReason: { type: String, trim: true, maxlength: 1000, default: "" },
  suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  suspendedAt: { type: Date },
  revocationReason: { type: String, trim: true, maxlength: 1000, default: "" },
  revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  revokedAt: { type: Date },
  nextReportDueAt: { type: Date, required: true },
  lastReportAt: { type: Date }
}, { timestamps: true, versionKey: false });

researchAccessGrantSchema.index({ communityKey: 1, status: 1, expiresAt: 1 });
researchAccessGrantSchema.index({ granteeUserId: 1, status: 1, expiresAt: 1 });

module.exports = mongoose.models.ResearchAccessGrant ||
  mongoose.model("ResearchAccessGrant", researchAccessGrantSchema);
