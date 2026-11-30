const mongoose = require("mongoose");

const governanceAppealSchema = new mongoose.Schema({
  decisionId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceDecision", required: true, index: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  grounds: {
    type: String,
    enum: ["procedural", "new-information", "conflict-of-interest", "representation", "other"],
    required: true
  },
  statement: { type: String, required: true, trim: true, minlength: 30, maxlength: 1500 },
  requestedOutcome: { type: String, required: true, trim: true, minlength: 20, maxlength: 500 },
  status: {
    type: String,
    enum: ["submitted", "upheld", "varied", "dismissed", "withdrawn"],
    default: "submitted",
    required: true,
    index: true
  },
  reviewNote: { type: String, trim: true, maxlength: 800 },
  implementationNote: { type: String, trim: true, maxlength: 800 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: { type: Date }
}, { timestamps: true, versionKey: false });

governanceAppealSchema.index({ decisionId: 1, submittedBy: 1 }, { unique: true });
governanceAppealSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.GovernanceAppeal ||
  mongoose.model("GovernanceAppeal", governanceAppealSchema);
