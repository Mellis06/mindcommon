const mongoose = require("mongoose");

const agendaItemSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 5, maxlength: 140 },
  description: { type: String, trim: true, maxlength: 600, default: "" },
  position: { type: Number, min: 1, max: 20, required: true }
}, { _id: false });

const governanceMeetingSchema = new mongoose.Schema({
  communityName: { type: String, required: true, trim: true, maxlength: 120, index: true },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 160 },
  purpose: { type: String, required: true, trim: true, minlength: 30, maxlength: 1200 },
  startsAt: { type: Date, required: true, index: true },
  endsAt: { type: Date, required: true },
  format: { type: String, enum: ["in-person", "online", "hybrid"], required: true },
  venueDetails: { type: String, trim: true, maxlength: 300, default: "" },
  agendaItems: { type: [agendaItemSchema], default: [] },
  status: {
    type: String,
    enum: ["proposed", "scheduled", "completed", "cancelled"],
    default: "proposed",
    required: true,
    index: true
  },
  policyVersion: { type: Number, min: 0, default: 0, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  scheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  scheduledAt: { type: Date },
  attendanceFinalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  attendanceFinalizedAt: { type: Date },
  minutesSummary: { type: String, trim: true, maxlength: 5000, default: "" },
  minutesPublishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  minutesPublishedAt: { type: Date },
  completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  completedAt: { type: Date },
  cancellationNote: { type: String, trim: true, maxlength: 800, default: "" },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  cancelledAt: { type: Date }
}, { timestamps: true, versionKey: false });

governanceMeetingSchema.index({ communityKey: 1, startsAt: -1 });
governanceMeetingSchema.index({ communityKey: 1, status: 1, startsAt: 1 });

module.exports = mongoose.models.GovernanceMeeting ||
  mongoose.model("GovernanceMeeting", governanceMeetingSchema);
