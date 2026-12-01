const mongoose = require("mongoose");

const benefitUpdateSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ["planned", "in-progress", "blocked", "reported-delivered"],
    required: true
  },
  note: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedAt: { type: Date, default: Date.now, required: true }
}, { _id: false });

const benefitCommitmentSchema = new mongoose.Schema({
  category: {
    type: String,
    enum: ["community-report", "capacity-building", "training", "open-resource", "community-feedback", "funding", "other"],
    required: true
  },
  description: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 },
  dueAt: { type: Date, required: true },
  status: {
    type: String,
    enum: ["planned", "in-progress", "blocked", "reported-delivered"],
    default: "planned",
    required: true
  },
  publicUpdate: { type: String, trim: true, maxlength: 800, default: "" },
  updates: { type: [benefitUpdateSchema], default: [] }
}, { timestamps: true });

const researchProtocolSchema = new mongoose.Schema({
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  organisation: { type: String, required: true, trim: true, maxlength: 160 },
  title: { type: String, required: true, trim: true, minlength: 10, maxlength: 180 },
  publicSummary: { type: String, required: true, trim: true, minlength: 40, maxlength: 1600 },
  researchQuestions: { type: String, required: true, trim: true, minlength: 30, maxlength: 1600 },
  methodsSummary: { type: String, required: true, trim: true, minlength: 40, maxlength: 1800 },
  purpose: { type: String, enum: ["research", "ai"], required: true },
  scope: { type: String, enum: ["synthetic-demo"], default: "synthetic-demo", required: true },
  dataCategories: {
    type: [{ type: String, enum: ["synthetic-demographic", "synthetic-programme-activity", "synthetic-consent-metadata", "synthetic-governance-metadata"] }],
    required: true,
    validate: (value) => Array.isArray(value) && value.length > 0
  },
  retentionDays: { type: Number, min: 1, max: 365, required: true },
  outputPlan: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
  ethicsPosition: {
    type: String,
    enum: ["approval-reported", "not-required-reported", "pending", "not-assessed"],
    required: true
  },
  ethicsReference: { type: String, trim: true, maxlength: 300, default: "" },
  benefitCommitments: {
    type: [benefitCommitmentSchema],
    default: [],
    validate: (value) => Array.isArray(value) && value.length <= 10
  },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected", "suspended", "closed"],
    default: "pending",
    required: true,
    index: true
  },
  protocolVersion: { type: Number, min: 1, default: 1, required: true },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date },
  internalReviewNote: { type: String, trim: true, maxlength: 1000, default: "" },
  publicReviewSummary: { type: String, trim: true, maxlength: 1000, default: "" },
  approvedAt: { type: Date },
  closedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  closedAt: { type: Date },
  closureNote: { type: String, trim: true, maxlength: 800, default: "" }
}, { timestamps: true, versionKey: false });

researchProtocolSchema.index({ communityKey: 1, status: 1, createdAt: -1 });
researchProtocolSchema.index({ submittedBy: 1, createdAt: -1 });

module.exports = mongoose.models.ResearchProtocol ||
  mongoose.model("ResearchProtocol", researchProtocolSchema);
