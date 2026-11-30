const mongoose = require("mongoose");

const moderationEntrySchema = new mongoose.Schema({
  moderatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["open", "closed"], required: true },
  note: { type: String, required: true, trim: true, maxlength: 600 },
  createdAt: { type: Date, default: Date.now, required: true }
}, { _id: false });

const governanceProposalSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 10, maxlength: 120 },
  category: {
    type: String,
    enum: ["data-use", "consent", "community-representation", "benefit-sharing", "transparency", "safeguarding", "other"],
    required: true
  },
  description: { type: String, required: true, trim: true, minlength: 40, maxlength: 2000 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  status: { type: String, enum: ["open", "closed"], default: "open", required: true, index: true },
  // Atomic gate used to order feedback submissions against moderator closure.
  feedbackRevision: { type: Number, default: 0, min: 0, required: true },
  moderationHistory: { type: [moderationEntrySchema], default: [] }
}, { timestamps: true, versionKey: false });

governanceProposalSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.GovernanceProposal ||
  mongoose.model("GovernanceProposal", governanceProposalSchema);
