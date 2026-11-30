const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  // Public registration can create members only. Reviewer/admin roles require trusted provisioning.
  role: { type: String, enum: ["member", "reviewer", "admin"], default: "member", required: true },
  mustChangePassword: { type: Boolean, default: false, required: true },
  passwordChangedAt: { type: Date, default: null },
  // Incrementing this value invalidates previously issued JWT sessions.
  sessionVersion: { type: Number, default: 0, min: 0, required: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.User || mongoose.model("User", userSchema);
