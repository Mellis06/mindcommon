const mongoose = require("mongoose");

const actionUpdateSchema = new mongoose.Schema({
  status: { type: String, enum: ["open", "in-progress", "blocked", "completed", "cancelled"], required: true },
  note: { type: String, required: true, trim: true, minlength: 20, maxlength: 800 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedAt: { type: Date, default: Date.now, required: true }
}, { _id: false });

const governanceActionItemSchema = new mongoose.Schema({
  meetingId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceMeeting", required: true, index: true },
  resolutionId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceResolution", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 160 },
  description: { type: String, required: true, trim: true, minlength: 20, maxlength: 1200 },
  ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  dueAt: { type: Date, required: true, index: true },
  status: {
    type: String,
    enum: ["open", "in-progress", "blocked", "completed", "cancelled"],
    default: "open",
    required: true,
    index: true
  },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updates: { type: [actionUpdateSchema], default: [] },
  completedAt: { type: Date }
}, { timestamps: true, versionKey: false });

governanceActionItemSchema.index({ communityKey: 1, status: 1, dueAt: 1 });

module.exports = mongoose.models.GovernanceActionItem ||
  mongoose.model("GovernanceActionItem", governanceActionItemSchema);
