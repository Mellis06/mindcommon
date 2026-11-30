const { z } = require("zod");

const purposes = ["programme", "research", "ai"];
const participationTypes = ["community-member", "community-worker", "community-organisation", "civil-society", "researcher", "other"];
const selectionMethods = ["community-defined", "open-call", "consensus", "election", "appointment", "other"];
const decisionMethods = ["deliberation", "consensus", "election", "appointment", "other"];
const adoptionMethods = ["community-deliberation", "consensus", "election", "appointment", "other"];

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
  publicSummary: z.string().trim().min(20).max(500),
  decisionMethod: z.enum(decisionMethods).optional()
}).strict();

const nominationSchema = z.object({
  membershipId: z.string().regex(/^[a-f\d]{24}$/i),
  roleTitle: z.string().trim().min(3).max(120),
  mandate: z.string().trim().min(30).max(1000),
  selectionMethod: z.enum(selectionMethods),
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
  termEnd: isoCalendarDateSchema.optional(),
  decisionMethod: z.enum(decisionMethods).optional()
}).strict().superRefine((value, context) => {
  if (value.termStart && value.termEnd && new Date(value.termEnd) < new Date(value.termStart)) {
    context.addIssue({ code: "custom", path: ["termEnd"], message: "The term end date must be on or after the start date." });
  }
});

const nominationEndSchema = z.object({
  note: z.string().trim().min(20).max(600),
  publicSummary: z.string().trim().min(20).max(500),
  decisionMethod: z.enum(decisionMethods).optional()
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
  note: z.string().trim().min(20).max(600),
  decisionMethod: z.enum(decisionMethods).optional()
}).strict();

const appealSchema = z.object({
  grounds: z.enum(["procedural", "new-information", "conflict-of-interest", "representation", "other"]),
  statement: z.string().trim().min(30).max(1500),
  requestedOutcome: z.string().trim().min(20).max(500)
}).strict();

const appealReviewSchema = z.object({
  status: z.enum(["upheld", "varied", "dismissed"]),
  note: z.string().trim().min(20).max(450),
  implementationNote: z.string().trim().min(20).max(450).optional(),
  decisionMethod: z.enum(decisionMethods).optional()
}).strict().superRefine((value, context) => {
  if (value.status === "varied" && (!value.implementationNote || value.implementationNote.length < 20)) {
    context.addIssue({ code: "custom", path: ["implementationNote"], message: "A varied outcome requires a follow-up implementation action." });
  }
});

const communityPolicyConfigurationSchema = z.object({
  membership: z.object({
    approvalRequired: z.boolean(),
    allowedParticipationTypes: z.array(z.enum(participationTypes)).min(1).max(6),
    eligibilityStatement: z.string().trim().min(20).max(700)
  }).strict(),
  representation: z.object({
    allowedSelectionMethods: z.array(z.enum(selectionMethods)).min(1).max(6),
    selfNominationAllowed: z.boolean(),
    termRequired: z.boolean(),
    minimumTermMonths: z.number().int().min(1).max(120).nullable(),
    maximumTermMonths: z.number().int().min(1).max(120).nullable()
  }).strict().superRefine((value, context) => {
    if (value.minimumTermMonths !== null && value.maximumTermMonths !== null &&
        value.maximumTermMonths < value.minimumTermMonths) {
      context.addIssue({ code: "custom", path: ["maximumTermMonths"], message: "Maximum term must be at least the minimum term." });
    }
  }),
  decisionMaking: z.object({
    allowedMethods: z.array(z.enum(decisionMethods)).min(1).max(5),
    processDescription: z.string().trim().min(20).max(800)
  }).strict(),
  // The application does not allow communities to turn off these baseline safeguards.
  conflicts: z.object({
    declarationRequired: z.literal(true),
    independentReviewRequired: z.literal(true)
  }).strict(),
  appeals: z.object({
    enabled: z.boolean(),
    windowDays: z.number().int().min(1).max(365).nullable()
  }).strict().superRefine((value, context) => {
    if (!value.enabled && value.windowDays !== null) {
      context.addIssue({ code: "custom", path: ["windowDays"], message: "A disabled appeal process cannot have an appeal deadline." });
    }
  }),
  operations: z.object({
    agendaRequired: z.boolean(),
    minutesRequired: z.boolean(),
    attendanceRecordRequired: z.boolean(),
    resolutionsRequireAgendaItem: z.boolean(),
    minimumMeetingNoticeHours: z.number().int().min(0).max(720).nullable()
  }).strict().default({
    agendaRequired: true,
    minutesRequired: true,
    attendanceRecordRequired: true,
    resolutionsRequireAgendaItem: true,
    minimumMeetingNoticeHours: 24
  }),
  research: z.object({
    communityReviewRequired: z.literal(true),
    benefitSharingRequired: z.boolean(),
    ethicsReferenceRequired: z.boolean(),
    maximumAccessDurationDays: z.number().int().min(1).max(365),
    minimumProtocolReviewDays: z.number().int().min(0).max(90)
  }).strict().default({
    communityReviewRequired: true,
    benefitSharingRequired: true,
    ethicsReferenceRequired: true,
    maximumAccessDurationDays: 90,
    minimumProtocolReviewDays: 0
  })
}).strict();

const communityPolicyProposalSchema = z.object({
  communityName: z.string().trim().min(3).max(120),
  configuration: communityPolicyConfigurationSchema,
  rationale: z.string().trim().min(30).max(1200)
}).strict();

const communityPolicyActivationSchema = z.object({
  adoptionMethod: z.enum(adoptionMethods),
  decisionMethod: z.enum(decisionMethods),
  adoptionSummary: z.string().trim().min(30).max(800)
}).strict();

const communityPolicyRejectionSchema = z.object({
  note: z.string().trim().min(20).max(800),
  publicSummary: z.string().trim().min(30).max(800),
  decisionMethod: z.enum(decisionMethods).optional()
}).strict();


const operationsAgendaItemSchema = z.object({
  title: z.string().trim().min(5).max(140),
  description: z.string().trim().max(600).default("")
}).strict();

const isoDateTimeSchema = z.string().datetime({ offset: true });

function validateMeetingDates(value, context) {
  if (new Date(value.endsAt).getTime() <= new Date(value.startsAt).getTime()) {
    context.addIssue({
      code: "custom",
      path: ["endsAt"],
      message: "The meeting end time must be after the start time."
    });
  }
}

const createMeetingSchema = z.object({
  communityName: z.string().trim().min(3).max(120),
  title: z.string().trim().min(8).max(160),
  purpose: z.string().trim().min(30).max(1200),
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  format: z.enum(["in-person", "online", "hybrid"]),
  venueDetails: z.string().trim().max(300).default(""),
  agendaItems: z.array(operationsAgendaItemSchema).max(20).default([])
}).strict().superRefine(validateMeetingDates);

const scheduleMeetingSchema = z.object({
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  format: z.enum(["in-person", "online", "hybrid"]),
  venueDetails: z.string().trim().max(300).default(""),
  agendaItems: z.array(operationsAgendaItemSchema).max(20).optional()
}).strict().superRefine(validateMeetingDates);

const cancelMeetingSchema = z.object({
  note: z.string().trim().min(20).max(800)
}).strict();

const attendanceBatchSchema = z.object({
  records: z.array(z.object({
    userId: z.string().regex(/^[a-f\d]{24}$/i),
    status: z.enum(["present", "apology", "absent", "observer"])
  }).strict()).min(1).max(250)
}).strict().superRefine((value, context) => {
  const ids = value.records.map((record) => record.userId.toLowerCase());
  if (new Set(ids).size !== ids.length) {
    context.addIssue({
      code: "custom",
      path: ["records"],
      message: "Each community member can appear only once in an attendance register."
    });
  }
});

const meetingMinutesSchema = z.object({
  minutesSummary: z.string().trim().max(5000).default("")
}).strict();

const resolutionCreateSchema = z.object({
  agendaItemTitle: z.string().trim().max(140).default(""),
  title: z.string().trim().min(8).max(160),
  publicSummary: z.string().trim().min(30).max(1800),
  decisionMethod: z.enum(decisionMethods),
  outcome: z.enum(["adopted", "deferred", "not-adopted", "referred"])
}).strict();

const actionItemCreateSchema = z.object({
  ownerUserId: z.string().regex(/^[a-f\d]{24}$/i),
  title: z.string().trim().min(8).max(160),
  description: z.string().trim().min(20).max(1200),
  dueAt: isoDateTimeSchema
}).strict();

const actionItemUpdateSchema = z.object({
  status: z.enum(["open", "in-progress", "blocked", "completed", "cancelled"]),
  note: z.string().trim().min(20).max(800)
}).strict();



const researchDataCategories = [
  "synthetic-demographic",
  "synthetic-programme-activity",
  "synthetic-consent-metadata",
  "synthetic-governance-metadata"
];
const researchPurposeTypes = ["research", "ai"];
const benefitCategories = [
  "community-report",
  "capacity-building",
  "training",
  "open-resource",
  "community-feedback",
  "funding",
  "other"
];

const uniqueDataCategoriesSchema = z.array(z.enum(researchDataCategories)).min(1).max(4)
  .refine((items) => new Set(items).size === items.length, "Choose each data category only once.");

const benefitCommitmentSchema = z.object({
  category: z.enum(benefitCategories),
  description: z.string().trim().min(20).max(800),
  dueAt: isoDateTimeSchema
}).strict();

const researchProtocolSchema = z.object({
  communityName: z.string().trim().min(3).max(120),
  organisation: z.string().trim().min(2).max(160),
  title: z.string().trim().min(10).max(180),
  publicSummary: z.string().trim().min(40).max(1600),
  researchQuestions: z.string().trim().min(30).max(1600),
  methodsSummary: z.string().trim().min(40).max(1800),
  purpose: z.enum(researchPurposeTypes),
  dataCategories: uniqueDataCategoriesSchema,
  retentionDays: z.number().int().min(1).max(365),
  outputPlan: z.string().trim().min(30).max(1200),
  ethicsPosition: z.enum(["approval-reported", "not-required-reported", "pending", "not-assessed"]),
  ethicsReference: z.string().trim().max(300).default(""),
  benefitCommitments: z.array(benefitCommitmentSchema).max(10).default([])
}).strict().superRefine((value, context) => {
  if (value.ethicsPosition === "approval-reported" && value.ethicsReference.trim().length < 5) {
    context.addIssue({
      code: "custom",
      path: ["ethicsReference"],
      message: "Provide the reference reported by the applicant for the external ethics decision."
    });
  }
});

const researchProtocolReviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().min(20).max(1000),
  publicReviewSummary: z.string().trim().min(30).max(1000),
  decisionMethod: z.enum(decisionMethods)
}).strict();

const researchConsentSchema = z.object({
  status: z.enum(["granted", "withdrawn"]),
  dataCategories: z.array(z.enum(researchDataCategories)).max(4),
  noticeVersion: z.string().trim().min(1).max(40),
  affirmativeChoice: z.boolean()
}).strict().superRefine((value, context) => {
  if (value.status === "granted") {
    if (!value.affirmativeChoice) {
      context.addIssue({ code: "custom", path: ["affirmativeChoice"], message: "A grant requires an affirmative participant choice." });
    }
    if (value.dataCategories.length === 0) {
      context.addIssue({ code: "custom", path: ["dataCategories"], message: "Select at least one data category for consent." });
    }
  } else if (value.affirmativeChoice || value.dataCategories.length !== 0) {
    context.addIssue({ code: "custom", path: ["status"], message: "Withdrawal records must set affirmativeChoice to false and leave dataCategories empty." });
  }
});

const researchAccessRequestSchema = z.object({
  requestedCategories: uniqueDataCategoriesSchema,
  requestedDurationDays: z.number().int().min(1).max(365),
  rationale: z.string().trim().min(30).max(1200),
  publicSummary: z.string().trim().min(30).max(1000)
}).strict();

const researchAccessReviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().min(20).max(1000),
  publicReviewSummary: z.string().trim().min(30).max(1000),
  decisionMethod: z.enum(decisionMethods)
}).strict();

const researchRevokeSchema = z.object({
  note: z.string().trim().min(20).max(800)
}).strict();

const researchUsageSchema = z.object({
  operationType: z.enum(["aggregate-analysis", "descriptive-statistics", "quality-check", "ai-evaluation", "report-generation", "other"]),
  activityDescription: z.string().trim().min(20).max(800),
  publicSummary: z.string().trim().min(20).max(800),
  attestedSyntheticOnly: z.literal(true)
}).strict();


const researchProtocolFeedbackSchema = z.object({
  stance: z.enum(["support", "concern", "question", "suggestion"]),
  comment: z.string().trim().min(10).max(800)
}).strict();

const researchBenefitUpdateSchema = z.object({
  status: z.enum(["planned", "in-progress", "blocked", "reported-delivered"]),
  note: z.string().trim().min(20).max(800)
}).strict();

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
  appealReviewSchema,
  communityPolicyConfigurationSchema,
  communityPolicyProposalSchema,
  communityPolicyActivationSchema,
  communityPolicyRejectionSchema,
  decisionMethods,
  selectionMethods,
  participationTypes,
  createMeetingSchema,
  scheduleMeetingSchema,
  cancelMeetingSchema,
  attendanceBatchSchema,
  meetingMinutesSchema,
  resolutionCreateSchema,
  actionItemCreateSchema,
  actionItemUpdateSchema,
  researchDataCategories,
  benefitCategories,
  researchProtocolSchema,
  researchProtocolReviewSchema,
  researchConsentSchema,
  researchAccessRequestSchema,
  researchAccessReviewSchema,
  researchRevokeSchema,
  researchUsageSchema,
  researchBenefitUpdateSchema,
  researchProtocolFeedbackSchema
};
