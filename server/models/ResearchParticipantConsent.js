const mongoose = require("mongoose");

const researchParticipantConsentSchema = new mongoose.Schema({
  protocolId: { type: mongoose.Schema.Types.ObjectId, ref: "ResearchProtocol", required: true, index: true },
  protocolVersion: { type: Number, min: 1, required: true },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  purpose: { type: String, enum: ["research", "ai"], required: true },
  scope: { type: String, enum: ["synthetic-demo"], default: "synthetic-demo", required: true },
  status: { type: String, enum: ["granted", "withdrawn"], required: true },
  dataCategories: {
    type: [{ type: String, enum: ["synthetic-demographic", "synthetic-programme-activity", "synthetic-consent-metadata", "synthetic-governance-metadata"] }],
    default: []
  },
  noticeVersion: { type: String, required: true, trim: true, maxlength: 40 },
  affirmativeChoice: { type: Boolean, required: true },
  recordedAt: { type: Date, default: Date.now, required: true }
}, { timestamps: true, versionKey: false });

researchParticipantConsentSchema.index({ protocolId: 1, userId: 1, createdAt: -1 });

module.exports = mongoose.models.ResearchParticipantConsent ||
  mongoose.model("ResearchParticipantConsent", researchParticipantConsentSchema);
