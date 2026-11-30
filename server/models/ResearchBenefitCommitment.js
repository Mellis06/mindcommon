const mongoose = require("mongoose");

const progressEntrySchema = new mongoose.Schema({
  status: { type: String, enum: ["planned", "in-progress", "completed", "blocked"], required: true },
  note: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedAt: { type: Date, default: Date.now, required: true }
}, { _id: false });

const researchBenefitCommitmentSchema = new mongoose.Schema({
  grantId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchAccessGrant", required: true, index: true },
  proposalId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProposal", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 140 },
  description: { type: String, required: true, trim: true, minlength: 30, maxlength: 700 },
  beneficiary: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  dueAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ["planned", "in-progress", "completed", "blocked"], default: "planned", required: true },
  progress: { type: [progressEntrySchema], default: [] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });

researchBenefitCommitmentSchema.index({ communityKey: 1, status: 1, dueAt: 1 });

module.exports = mongoose.models.ResearchBenefitCommitment ||
  mongoose.model("ResearchBenefitCommitment", researchBenefitCommitmentSchema);
