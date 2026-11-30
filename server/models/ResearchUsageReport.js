const mongoose = require("mongoose");

const researchUsageReportSchema = new mongoose.Schema({
  grantId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchAccessGrant", required: true, index: true },
  proposalId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProposal", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  periodStart: { type: Date, required: true },
  periodEnd: { type: Date, required: true },
  syntheticRecordsUsed: { type: Number, min: 0, max: 1000000, required: true },
  purposeComplianceConfirmed: { type: Boolean, required: true, enum: [true] },
  publicOutputSummary: { type: String, required: true, trim: true, minlength: 30, maxlength: 1600 },
  benefitProgressSummary: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
  incidentReported: { type: Boolean, required: true },
  incidentSummary: { type: String, trim: true, maxlength: 1200, default: "" },
  containsPersonalData: { type: Boolean, required: true, enum: [false] },
  status: { type: String, enum: ["submitted", "accepted", "follow-up-required"], default: "submitted", required: true, index: true },
  reviewNote: { type: String, trim: true, maxlength: 800, default: "" },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date }
}, { timestamps: true, versionKey: false });

researchUsageReportSchema.index({ grantId: 1, periodStart: 1, periodEnd: 1 });

module.exports = mongoose.models.ResearchUsageReport ||
  mongoose.model("ResearchUsageReport", researchUsageReportSchema);
