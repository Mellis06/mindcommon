const mongoose = require("mongoose");

const communityMembershipSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true },
  participationType: {
    type: String,
    enum: ["community-member", "community-worker", "community-organisation", "civil-society", "researcher", "other"],
    required: true
  },
  reason: { type: String, required: true, trim: true, minlength: 20, maxlength: 500 },
  status: { type: String, enum: ["pending", "active", "rejected", "left"], default: "pending", required: true, index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewNote: { type: String, trim: true, maxlength: 600 },
  reviewedAt: { type: Date }
}, { timestamps: true, versionKey: false });

communityMembershipSchema.index({ userId: 1, communityKey: 1 }, { unique: true });
communityMembershipSchema.index({ communityKey: 1, status: 1, createdAt: -1 });

module.exports = mongoose.models.CommunityMembership ||
  mongoose.model("CommunityMembership", communityMembershipSchema);
