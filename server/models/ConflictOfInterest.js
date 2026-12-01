const mongoose = require("mongoose");

const conflictOfInterestSchema = new mongoose.Schema({
  nominationId: { type: mongoose.Schema.Types.ObjectId, ref: "RepresentativeNomination", required: true, unique: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  hasConflict: { type: Boolean, required: true },
  category: {
    type: String,
    enum: ["financial", "professional", "organisational", "personal-relationship", "other", null],
    default: null
  },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  mitigationPlan: { type: String, trim: true, maxlength: 800, default: "" },
  reviewStatus: {
    type: String,
    enum: ["pending", "cleared", "mitigation-agreed", "recusal-required"],
    default: "pending",
    required: true,
    index: true
  },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewNote: { type: String, trim: true, maxlength: 600 },
  reviewedAt: { type: Date }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.ConflictOfInterest ||
  mongoose.model("ConflictOfInterest", conflictOfInterestSchema);
