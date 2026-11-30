const mongoose = require("mongoose");

const governanceResolutionSchema = new mongoose.Schema({
  meetingId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceMeeting", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  agendaItemTitle: { type: String, trim: true, maxlength: 140, default: "" },
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 160 },
  publicSummary: { type: String, required: true, trim: true, minlength: 30, maxlength: 1800 },
  decisionMethod: { type: String, enum: ["deliberation", "consensus", "election", "appointment", "other"], required: true },
  outcome: { type: String, enum: ["adopted", "deferred", "not-adopted", "referred"], required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recordedAt: { type: Date, default: Date.now, required: true }
}, { timestamps: true, versionKey: false });

governanceResolutionSchema.index({ communityKey: 1, recordedAt: -1 });

module.exports = mongoose.models.GovernanceResolution ||
  mongoose.model("GovernanceResolution", governanceResolutionSchema);
