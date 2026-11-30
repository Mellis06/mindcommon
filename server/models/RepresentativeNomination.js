const mongoose = require("mongoose");

const representativeNominationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  membershipId: { type: mongoose.Schema.Types.ObjectId, ref: "CommunityMembership", required: true, index: true },
  communityName: { type: String, required: true, trim: true, maxlength: 120 },
  communityKey: { type: String, required: true, trim: true, lowercase: true, index: true },
  roleTitle: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
  mandate: { type: String, required: true, trim: true, minlength: 30, maxlength: 1000 },
  selectionMethod: {
    type: String,
    enum: ["community-defined", "open-call", "consensus", "election", "appointment", "other"],
    required: true
  },
  selectionDescription: { type: String, required: true, trim: true, minlength: 20, maxlength: 600 },
  status: { type: String, enum: ["submitted", "appointed", "not-appointed", "withdrawn", "resigned", "term-ended"], default: "submitted", required: true, index: true },
  termStart: { type: Date },
  termEnd: { type: Date },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  decisionNote: { type: String, trim: true, maxlength: 600 },
  decisionPublicSummary: { type: String, trim: true, maxlength: 500 },
  decidedAt: { type: Date }
}, { timestamps: true, versionKey: false });

representativeNominationSchema.index({ communityKey: 1, status: 1, createdAt: -1 });
representativeNominationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.RepresentativeNomination ||
  mongoose.model("RepresentativeNomination", representativeNominationSchema);
