const mongoose = require("mongoose");

const researchProtocolFeedbackSchema = new mongoose.Schema({
  protocolId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProtocol", required: true, index: true },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  stance: { type: String, enum: ["support", "concern", "question", "suggestion"], required: true },
  comment: { type: String, required: true, trim: true, minlength: 10, maxlength: 800 }
}, { timestamps: true, versionKey: false });

researchProtocolFeedbackSchema.index({ protocolId: 1, userId: 1 }, { unique: true });
researchProtocolFeedbackSchema.index({ communityKey: 1, createdAt: -1 });

module.exports = mongoose.models.ResearchProtocolFeedback ||
  mongoose.model("ResearchProtocolFeedback", researchProtocolFeedbackSchema);
