const { z } = require("zod");

const purposes = ["programme", "research", "ai"];

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128)
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
}).strict();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128)
}).strict();

const consentSchema = z.object({
  purpose: z.enum(purposes),
  status: z.enum(["granted", "withdrawn"]),
  noticeVersion: z.string().trim().min(1).max(40)
}).strict();

const accessRequestSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  recipientOrganisation: z.string().trim().min(2).max(120),
  purpose: z.enum(purposes),
  scope: z.literal("synthetic-demo"),
  rationale: z.string().trim().min(20).max(500)
}).strict();

const reviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().min(10).max(500)
}).strict();

const governanceProposalSchema = z.object({
  title: z.string().trim().min(10).max(120),
  category: z.enum([
    "data-use",
    "consent",
    "community-representation",
    "benefit-sharing",
    "transparency",
    "safeguarding",
    "other"
  ]),
  description: z.string().trim().min(40).max(2000)
}).strict();

const governanceResponseSchema = z.object({
  stance: z.enum(["support", "concern", "question", "suggestion"]),
  comment: z.string().trim().min(10).max(800)
}).strict();

const governanceModerationSchema = z.object({
  status: z.enum(["open", "closed"]),
  note: z.string().trim().min(20).max(600)
}).strict();

const membershipSchema = z.object({
  communityName: z.string().trim().min(3).max(120),
  participationType: z.enum([
    "community-member",
    "community-worker",
    "community-organisation",
    "civil-society",
    "researcher",
    "other"
  ]),
  reason: z.string().trim().min(20).max(500)
}).strict();

const membershipReviewSchema = z.object({
  status: z.enum(["active", "rejected"]),
  note: z.string().trim().min(20).max(600),
  publicSummary: z.string().trim().min(20).max(500)
}).strict();

const nominationSchema = z.object({
  membershipId: z.string().regex(/^[a-f\d]{24}$/i),
  roleTitle: z.string().trim().min(3).max(120),
  mandate: z.string().trim().min(30).max(1000),
  selectionMethod: z.enum([
    "community-defined",
    "open-call",
    "consensus",
    "election",
    "appointment",
    "other"
  ]),
  selectionDescription: z.string().trim().min(20).max(600)
}).strict();

const isoCalendarDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day;
  }, "Enter a valid calendar date.");

const nominationDecisionSchema = z.object({
  status: z.enum(["appointed", "not-appointed"]),
  note: z.string().trim().min(20).max(600),
  publicSummary: z.string().trim().min(20).max(500),
  termStart: isoCalendarDateSchema.optional(),
  termEnd: isoCalendarDateSchema.optional()
}).strict().superRefine((value, context) => {
  if (value.termStart && value.termEnd && new Date(value.termEnd) < new Date(value.termStart)) {
    context.addIssue({ code: "custom", path: ["termEnd"], message: "The term end date must be on or after the start date." });
  }
});

const nominationEndSchema = z.object({
  note: z.string().trim().min(20).max(600),
  publicSummary: z.string().trim().min(20).max(500)
}).strict();

const conflictDeclarationSchema = z.object({
  hasConflict: z.boolean(),
  category: z.enum(["financial", "professional", "organisational", "personal-relationship", "other"]).nullable().optional(),
  description: z.string().trim().max(1000).default(""),
  mitigationPlan: z.string().trim().max(800).default("")
}).strict().superRefine((value, context) => {
  if (value.hasConflict) {
    if (!value.category) context.addIssue({ code: "custom", path: ["category"], message: "Choose the type of potential conflict." });
    if (value.description.length < 20) context.addIssue({ code: "custom", path: ["description"], message: "Explain the potential conflict in at least 20 characters." });
    if (value.mitigationPlan.length < 20) context.addIssue({ code: "custom", path: ["mitigationPlan"], message: "Describe a possible management approach in at least 20 characters." });
  } else if (value.category || value.description || value.mitigationPlan) {
    context.addIssue({ code: "custom", path: ["hasConflict"], message: "When declaring no known conflict, leave the conflict detail fields empty." });
  }
});

const conflictReviewSchema = z.object({
  status: z.enum(["cleared", "mitigation-agreed", "recusal-required"]),
  note: z.string().trim().min(20).max(600)
}).strict();

const appealSchema = z.object({
  grounds: z.enum(["procedural", "new-information", "conflict-of-interest", "representation", "other"]),
  statement: z.string().trim().min(30).max(1500),
  requestedOutcome: z.string().trim().min(20).max(500)
}).strict();

const appealReviewSchema = z.object({
  status: z.enum(["upheld", "varied", "dismissed"]),
  note: z.string().trim().min(20).max(450),
  implementationNote: z.string().trim().min(20).max(450).optional()
}).strict().superRefine((value, context) => {
  if (value.status === "varied" && (!value.implementationNote || value.implementationNote.length < 20)) {
    context.addIssue({ code: "custom", path: ["implementationNote"], message: "A varied outcome requires a follow-up implementation action." });
  }
});

module.exports = {
  purposes,
  registerSchema,
  loginSchema,
  changePasswordSchema,
  consentSchema,
  accessRequestSchema,
  reviewSchema,
  governanceProposalSchema,
  governanceResponseSchema,
  governanceModerationSchema,
  membershipSchema,
  membershipReviewSchema,
  nominationSchema,
  nominationDecisionSchema,
  nominationEndSchema,
  conflictDeclarationSchema,
  conflictReviewSchema,
  appealSchema,
  appealReviewSchema
};
