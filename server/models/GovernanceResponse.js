const mongoose = require("mongoose");

const governanceResponseSchema = new mongoose.Schema({
  proposalId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceProposal", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  stance: { type: String, enum: ["support", "concern", "question", "suggestion"], required: true },
  comment: { type: String, required: true, trim: true, minlength: 10, maxlength: 800 }
}, { timestamps: true, versionKey: false });

governanceResponseSchema.index({ proposalId: 1, userId: 1 }, { unique: true });
governanceResponseSchema.index({ proposalId: 1, stance: 1 });

module.exports = mongoose.models.GovernanceResponse ||
  mongoose.model("GovernanceResponse", governanceResponseSchema);
