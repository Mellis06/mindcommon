const mongoose = require("mongoose");

const attendanceChangeSchema = new mongoose.Schema({
  status: { type: String, enum: ["present", "apology", "absent", "observer"], required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  changedAt: { type: Date, default: Date.now, required: true }
}, { _id: false });

const governanceAttendanceSchema = new mongoose.Schema({
  meetingId: { type: mongoose.Schema.Types.ObjectId, ref: "GovernanceMeeting", required: true, index: true },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  status: { type: String, enum: ["present", "apology", "absent", "observer"], required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recordedAt: { type: Date, default: Date.now, required: true },
  history: { type: [attendanceChangeSchema], default: [] }
}, { timestamps: true, versionKey: false });

governanceAttendanceSchema.index({ meetingId: 1, userId: 1 }, { unique: true });
governanceAttendanceSchema.index({ communityKey: 1, userId: 1 });

module.exports = mongoose.models.GovernanceAttendance ||
  mongoose.model("GovernanceAttendance", governanceAttendanceSchema);
