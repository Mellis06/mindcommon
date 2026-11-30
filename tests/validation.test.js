const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registerSchema,
  consentSchema,
  accessRequestSchema,
  reviewSchema,
  changePasswordSchema
} = require("../server/validation/schemas");

test("registration rejects short passwords", () => {
  const result = registerSchema.safeParse({
    name: "Demo User",
    email: "demo@example.test",
    password: "short"
  });
  assert.equal(result.success, false);
});

test("registration rejects client-supplied role escalation", () => {
  const result = registerSchema.safeParse({
    name: "Demo User",
    email: "demo@example.test",
    password: "a-long-demo-password",
    role: "admin"
  });
  assert.equal(result.success, false);
});

test("consent requires a recognised purpose and status", () => {
  assert.equal(consentSchema.safeParse({
    purpose: "research",
    status: "granted",
    noticeVersion: "v1"
  }).success, true);

  assert.equal(consentSchema.safeParse({
    purpose: "any-purpose",
    status: "granted",
    noticeVersion: "v1"
  }).success, false);
});

test("access request is restricted to synthetic-demo scope", () => {
  const base = {
    recipientName: "Community Research Team",
    recipientOrganisation: "Example Community Group",
    purpose: "research",
    rationale: "We need to review the synthetic demonstration workflow."
  };

  assert.equal(accessRequestSchema.safeParse({ ...base, scope: "synthetic-demo" }).success, true);
  assert.equal(accessRequestSchema.safeParse({ ...base, scope: "all-records" }).success, false);
});

test("review decision requires a substantive note", () => {
  assert.equal(reviewSchema.safeParse({ status: "approved", reviewNote: "Reviewed against the current demo policy." }).success, true);
  assert.equal(reviewSchema.safeParse({ status: "approved", reviewNote: "OK" }).success, false);
});


test("password change requires a strong new password", () => {
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: "temporary-password",
    newPassword: "a-different-strong-password"
  }).success, true);

  assert.equal(changePasswordSchema.safeParse({
    currentPassword: "temporary-password",
    newPassword: "short"
  }).success, false);
});

test("password change rejects unexpected fields", () => {
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: "temporary-password",
    newPassword: "a-different-strong-password",
    role: "admin"
  }).success, false);
});


test("community governance proposal requires a meaningful title and description", () => {
  const { governanceProposalSchema } = require("../server/validation/schemas");
  assert.equal(governanceProposalSchema.safeParse({
    title: "Improve community oversight",
    category: "community-representation",
    description: "Community members should help review proposed secondary uses and publish a clear record of the decisions."
  }).success, true);
  assert.equal(governanceProposalSchema.safeParse({
    title: "Short",
    category: "community-representation",
    description: "Too short"
  }).success, false);
});

test("community feedback supports structured, non-binding response types", () => {
  const { governanceResponseSchema } = require("../server/validation/schemas");
  assert.equal(governanceResponseSchema.safeParse({
    stance: "concern",
    comment: "The process needs a public explanation of how conflicts are handled."
  }).success, true);
  assert.equal(governanceResponseSchema.safeParse({
    stance: "vote",
    comment: "I approve this policy proposal."
  }).success, false);
});

test("community moderation requires an explanatory note", () => {
  const { governanceModerationSchema } = require("../server/validation/schemas");
  assert.equal(governanceModerationSchema.safeParse({
    status: "closed",
    note: "Discussion closed after the response period and summary review."
  }).success, true);
  assert.equal(governanceModerationSchema.safeParse({
    status: "closed",
    note: "Closed"
  }).success, false);
});


test("community membership requires a declared participation type and reason", () => {
  const { membershipSchema } = require("../server/validation/schemas");
  assert.equal(membershipSchema.safeParse({
    communityName: "River Community Forum",
    participationType: "community-member",
    reason: "I want to participate in the community's data governance discussions."
  }).success, true);
  assert.equal(membershipSchema.safeParse({
    communityName: "River Community Forum",
    participationType: "unknown",
    reason: "I want to participate in the community's data governance discussions."
  }).success, false);
});

test("representative nomination records a chosen selection method without imposing elections", () => {
  const { nominationSchema } = require("../server/validation/schemas");
  const base = {
    membershipId: "507f1f77bcf86cd799439011",
    roleTitle: "Community data representative",
    mandate: "Bring community questions to the forum and report back on the decisions and follow-up actions.",
    selectionDescription: "The community forum discussed the role and agreed to an open nomination period."
  };
  assert.equal(nominationSchema.safeParse({ ...base, selectionMethod: "community-defined" }).success, true);
  assert.equal(nominationSchema.safeParse({ ...base, selectionMethod: "election" }).success, true);
});

test("conflict disclosure requires detail and a proposed management approach when a conflict exists", () => {
  const { conflictDeclarationSchema } = require("../server/validation/schemas");
  assert.equal(conflictDeclarationSchema.safeParse({
    hasConflict: false
  }).success, true);
  assert.equal(conflictDeclarationSchema.safeParse({
    hasConflict: true,
    category: "professional",
    description: "I am employed by an organisation that may benefit from this decision.",
    mitigationPlan: "I will declare the relationship and abstain from decisions directly affecting that organisation."
  }).success, true);
  assert.equal(conflictDeclarationSchema.safeParse({
    hasConflict: true,
    category: "professional",
    description: "I have a relationship."
  }).success, false);
});

test("appeal requires clear grounds, statement, and requested outcome", () => {
  const { appealSchema } = require("../server/validation/schemas");
  assert.equal(appealSchema.safeParse({
    grounds: "procedural",
    statement: "I believe the membership decision did not follow the published review procedure.",
    requestedOutcome: "Please have an independent reviewer reconsider the decision and explain the process."
  }).success, true);
  assert.equal(appealSchema.safeParse({
    grounds: "procedural",
    statement: "No",
    requestedOutcome: "Please reconsider."
  }).success, false);
});

test("a varied appeal outcome requires a documented implementation action", () => {
  const { appealReviewSchema } = require("../server/validation/schemas");
  assert.equal(appealReviewSchema.safeParse({
    status: "upheld",
    note: "The original decision is upheld after the appeal evidence was reviewed."
  }).success, true);
  assert.equal(appealReviewSchema.safeParse({
    status: "varied",
    note: "The decision is varied after the review identified a procedural gap."
  }).success, false);
  assert.equal(appealReviewSchema.safeParse({
    status: "varied",
    note: "The decision is varied after the review identified a procedural gap.",
    implementationNote: "The membership status will be updated by the admin team and a revised notice issued."
  }).success, true);
});


test("representative term dates are optional and checked for chronological order", () => {
  const { nominationDecisionSchema } = require("../server/validation/schemas");
  const base = {
    status: "appointed",
    note: "Appointment recorded after the community selection process was reviewed.",
    publicSummary: "The nominee is appointed under the community-defined process."
  };
  assert.equal(nominationDecisionSchema.safeParse(base).success, true);
  assert.equal(nominationDecisionSchema.safeParse({
    ...base,
    termStart: "2027-01-01",
    termEnd: "2027-12-31"
  }).success, true);
  assert.equal(nominationDecisionSchema.safeParse({
    ...base,
    termStart: "2027-12-31",
    termEnd: "2027-01-01"
  }).success, false);
  assert.equal(nominationDecisionSchema.safeParse({
    ...base,
    termStart: "2027-02-30"
  }).success, false);
});

test("representative resignation and term ending require public and internal reasons", () => {
  const { nominationEndSchema } = require("../server/validation/schemas");
  assert.equal(nominationEndSchema.safeParse({
    note: "The representative requested to step down from the role.",
    publicSummary: "The representative has resigned from the appointment."
  }).success, true);
  assert.equal(nominationEndSchema.safeParse({
    note: "Ended",
    publicSummary: "Done"
  }).success, false);
});


test("community policy accepts a complete community-defined configuration", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member", "community-worker"],
      eligibilityStatement: "Members must have a connection to the community and agree to its published participation rules."
    },
    representation: {
      allowedSelectionMethods: ["community-defined", "consensus"],
      selfNominationAllowed: true,
      termRequired: true,
      minimumTermMonths: 6,
      maximumTermMonths: 24
    },
    decisionMaking: {
      allowedMethods: ["deliberation", "consensus"],
      processDescription: "The community discusses proposals and records the reasons and the method used for each decision."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: 30
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, true);
});

test("community policy cannot disable conflict declaration or independent review", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["consensus"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: false,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
});

test("community policy rejects invalid term ranges and unsupported methods", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: true,
      minimumTermMonths: 24,
      maximumTermMonths: 6
    },
    decisionMaking: {
      allowedMethods: ["vote-now"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: false,
      windowDays: null
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
});

test("disabled appeals cannot carry an appeal deadline", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["deliberation"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: false,
      windowDays: 30
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
});

test("policy proposal and activation require rationale and community adoption summary", () => {
  const { communityPolicyProposalSchema, communityPolicyActivationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    }
  };
  assert.equal(communityPolicyProposalSchema.safeParse({
    communityName: "Advocate Group",
    configuration,
    rationale: "This proposal records the membership, representation and appeal rules discussed by the community."
  }).success, true);
  assert.equal(communityPolicyActivationSchema.safeParse({
    adoptionMethod: "community-deliberation",
    decisionMethod: "consensus",
    adoptionSummary: "The community reviewed the proposed rules and agreed to adopt this version after discussion."
  }).success, true);
  assert.equal(communityPolicyActivationSchema.safeParse({
    adoptionMethod: "community-deliberation",
    decisionMethod: "consensus",
    adoptionSummary: "Yes"
  }).success, false);
});

test("policy rejection requires an internal note and a public explanation", () => {
  const { communityPolicyRejectionSchema } = require("../server/validation/schemas");
  assert.equal(communityPolicyRejectionSchema.safeParse({
    note: "The proposal needs further community discussion before it can be adopted.",
    publicSummary: "The proposal was not adopted. It will need further discussion and a revised submission.",
    decisionMethod: "deliberation"
  }).success, true);
  assert.equal(communityPolicyRejectionSchema.safeParse({
    note: "No",
    publicSummary: "Rejected"
  }).success, false);
});


test("community policy accepts a complete community-defined configuration", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member", "community-worker"],
      eligibilityStatement: "Members must have a connection to the community and agree to its published participation rules."
    },
    representation: {
      allowedSelectionMethods: ["community-defined", "consensus"],
      selfNominationAllowed: true,
      termRequired: true,
      minimumTermMonths: 6,
      maximumTermMonths: 24
    },
    decisionMaking: {
      allowedMethods: ["deliberation", "consensus"],
      processDescription: "The community discusses proposals and records the reasons and the method used for each decision."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: 30
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, true);
});

test("community policy cannot disable conflict declaration or independent review", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["consensus"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: false,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
});

test("community policy rejects invalid term ranges and unsupported methods", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: true,
      minimumTermMonths: 24,
      maximumTermMonths: 6
    },
    decisionMaking: {
      allowedMethods: ["vote-now"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: false,
      windowDays: null
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
});

test("disabled appeals cannot carry an appeal deadline", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["deliberation"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: false,
      windowDays: 30
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
});

test("policy proposal and activation require a rationale and community adoption summary", () => {
  const { communityPolicyProposalSchema, communityPolicyActivationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    }
  };
  assert.equal(communityPolicyProposalSchema.safeParse({
    communityName: "Advocate Group",
    configuration,
    rationale: "This proposal records the membership, representation and appeal rules discussed by the community."
  }).success, true);
  assert.equal(communityPolicyActivationSchema.safeParse({
    adoptionMethod: "community-deliberation",
    decisionMethod: "consensus",
    adoptionSummary: "The community reviewed the proposed rules and agreed to adopt this version after discussion."
  }).success, true);
  assert.equal(communityPolicyActivationSchema.safeParse({
    adoptionMethod: "community-deliberation",
    decisionMethod: "consensus",
    adoptionSummary: "Yes"
  }).success, false);
});

test("policy rejection requires an internal note and a public explanation", () => {
  const { communityPolicyRejectionSchema } = require("../server/validation/schemas");
  assert.equal(communityPolicyRejectionSchema.safeParse({
    note: "The proposal needs further community discussion before it can be adopted.",
    publicSummary: "The proposal was not adopted. It will need further discussion and a revised submission.",
    decisionMethod: "deliberation"
  }).success, true);
  assert.equal(communityPolicyRejectionSchema.safeParse({
    note: "No",
    publicSummary: "Rejected"
  }).success, false);
});


test("community policy decision methods reject methods outside the active configuration", () => {
  const { validateDecisionMethod } = require("../server/services/communityPolicy");
  const configuration = {
    decisionMaking: { allowedMethods: ["consensus", "deliberation"] }
  };
  assert.equal(validateDecisionMethod(configuration, "consensus").valid, true);
  assert.equal(validateDecisionMethod(configuration, "election").valid, false);
  assert.equal(validateDecisionMethod(null, "other").valid, true);
});

test("community policy term duration calculation uses completed calendar months", () => {
  const { termDurationInMonths } = require("../server/services/communityPolicy");
  assert.equal(termDurationInMonths("2027-01-15T00:00:00.000Z", "2028-01-15T00:00:00.000Z"), 12);
  assert.equal(termDurationInMonths("2027-01-15T00:00:00.000Z", "2027-07-14T00:00:00.000Z"), 5);
  assert.equal(termDurationInMonths("2027-01-15T00:00:00.000Z", "2027-07-15T00:00:00.000Z"), 6);
});


test("meeting proposal validates a future schedule shape and ordered agenda fields", () => {
  const { createMeetingSchema, scheduleMeetingSchema } = require("../server/validation/schemas");
  const base = {
    communityName: "Advocate Group",
    title: "Community data governance meeting",
    purpose: "Review current community governance work and agree on documented next steps.",
    startsAt: "2027-02-12T10:00:00Z",
    endsAt: "2027-02-12T11:30:00Z",
    format: "online",
    venueDetails: "Community video meeting",
    agendaItems: [
      { title: "Review last meeting actions", description: "Check progress against due dates." },
      { title: "Data governance policy", description: "Review questions raised by members." }
    ]
  };
  assert.equal(createMeetingSchema.safeParse(base).success, true);
  assert.equal(scheduleMeetingSchema.safeParse({
    startsAt: base.startsAt,
    endsAt: base.endsAt,
    format: base.format,
    venueDetails: base.venueDetails
  }).success, true);
  assert.equal(createMeetingSchema.safeParse({
    ...base,
    endsAt: "2027-02-12T09:00:00Z"
  }).success, false);
});

test("attendance register rejects duplicate community members", () => {
  const { attendanceBatchSchema } = require("../server/validation/schemas");
  const id = "64b000000000000000000001";
  assert.equal(attendanceBatchSchema.safeParse({
    records: [
      { userId: id, status: "present" },
      { userId: "64b000000000000000000002", status: "absent" }
    ]
  }).success, true);
  assert.equal(attendanceBatchSchema.safeParse({
    records: [
      { userId: id, status: "present" },
      { userId: id.toUpperCase(), status: "absent" }
    ]
  }).success, false);
});

test("meeting minutes may be blank at schema level for communities that make minutes optional", () => {
  const { meetingMinutesSchema } = require("../server/validation/schemas");
  assert.equal(meetingMinutesSchema.safeParse({ minutesSummary: "" }).success, true);
  assert.equal(meetingMinutesSchema.safeParse({ minutesSummary: "A".repeat(5001) }).success, false);
});

test("resolution requires a recognised policy decision method and public summary", () => {
  const { resolutionCreateSchema } = require("../server/validation/schemas");
  const base = {
    agendaItemTitle: "Review data governance policy",
    title: "Adopt revised member feedback process",
    publicSummary: "The community agreed to adopt the revised feedback process and review its operation at the next meeting.",
    decisionMethod: "consensus",
    outcome: "adopted"
  };
  assert.equal(resolutionCreateSchema.safeParse(base).success, true);
  assert.equal(resolutionCreateSchema.safeParse({ ...base, decisionMethod: "unrecorded-vote" }).success, false);
  assert.equal(resolutionCreateSchema.safeParse({ ...base, publicSummary: "Done" }).success, false);
});

test("action item requires an active-account identifier, due date and substantive description", () => {
  const { actionItemCreateSchema, actionItemUpdateSchema } = require("../server/validation/schemas");
  const base = {
    ownerUserId: "64b000000000000000000001",
    title: "Publish the revised participation guide",
    description: "Prepare and publish the revised community participation guide agreed in the resolution.",
    dueAt: "2027-02-20T16:00:00Z"
  };
  assert.equal(actionItemCreateSchema.safeParse(base).success, true);
  assert.equal(actionItemCreateSchema.safeParse({ ...base, ownerUserId: "not-an-id" }).success, false);
  assert.equal(actionItemUpdateSchema.safeParse({
    status: "in-progress",
    note: "The draft has been prepared and is now with the community reviewers."
  }).success, true);
  assert.equal(actionItemUpdateSchema.safeParse({
    status: "completed",
    note: "Done"
  }).success, false);
});

test("community policy supports meeting, minutes, attendance and notice requirements", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const configuration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["deliberation", "consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    },
    operations: {
      agendaRequired: true,
      minutesRequired: true,
      attendanceRecordRequired: true,
      resolutionsRequireAgendaItem: true,
      minimumMeetingNoticeHours: 48
    }
  };
  const result = communityPolicyConfigurationSchema.safeParse(configuration);
  assert.equal(result.success, true);
  assert.equal(result.data.operations.minimumMeetingNoticeHours, 48);
  assert.equal(communityPolicyConfigurationSchema.safeParse({
    ...configuration,
    operations: { ...configuration.operations, minimumMeetingNoticeHours: 900 }
  }).success, false);
});

test("older community policy payloads receive v0.8 operational defaults", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const olderConfiguration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    }
  };
  const result = communityPolicyConfigurationSchema.safeParse(olderConfiguration);
  assert.equal(result.success, true);
  assert.equal(result.data.operations.agendaRequired, true);
  assert.equal(result.data.operations.minutesRequired, true);
  assert.equal(result.data.operations.minimumMeetingNoticeHours, 24);
});


test("research protocol requires a defined scope, public summary and synthetic categories", () => {
  const { researchProtocolSchema } = require("../server/validation/schemas");
  const valid = {
    communityName: "Advocate Group",
    organisation: "Community Research Collective",
    title: "Community participation and data rights study",
    publicSummary: "This study will examine how community members understand consent choices and governance information in a synthetic demonstration environment.",
    researchQuestions: "How do participants understand purpose-specific consent and the available routes for community review?",
    methodsSummary: "The work will use synthetic demonstration records, facilitated feedback sessions and documented analysis without collecting real health information.",
    purpose: "research",
    dataCategories: ["synthetic-consent-metadata", "synthetic-governance-metadata"],
    retentionDays: 60,
    outputPlan: "The team will publish a plain-language community report and a reusable open resource that explains the findings without identifying individuals.",
    ethicsPosition: "pending",
    ethicsReference: "",
    benefitCommitments: [{
      category: "community-report",
      description: "Return a plain-language report and hold a feedback session for community members.",
      dueAt: "2027-04-20T10:00:00Z"
    }]
  };
  assert.equal(researchProtocolSchema.safeParse(valid).success, true);
  assert.equal(researchProtocolSchema.safeParse({ ...valid, dataCategories: ["clinical-notes"] }).success, false);
  assert.equal(researchProtocolSchema.safeParse({ ...valid, scope: "real-health-data" }).success, false);
  assert.equal(researchProtocolSchema.safeParse({ ...valid, ethicsPosition: "approval-reported" }).success, false);
  assert.equal(researchProtocolSchema.safeParse({
    ...valid,
    ethicsPosition: "approval-reported",
    ethicsReference: "ETHICS-REF-2027-001"
  }).success, true);
});

test("research protocol feedback requires a supported stance and non-empty comment", () => {
  const { researchProtocolFeedbackSchema } = require("../server/validation/schemas");
  assert.equal(researchProtocolFeedbackSchema.safeParse({
    stance: "concern",
    comment: "Please explain how the project will communicate changes to consent notices."
  }).success, true);
  assert.equal(researchProtocolFeedbackSchema.safeParse({
    stance: "unknown",
    comment: "This is a sufficiently long comment for validation."
  }).success, false);
});

test("research consent requires an affirmative, category-specific grant and clean withdrawal", () => {
  const { researchConsentSchema } = require("../server/validation/schemas");
  assert.equal(researchConsentSchema.safeParse({
    status: "granted",
    dataCategories: ["synthetic-demographic", "synthetic-governance-metadata"],
    noticeVersion: "mindcommon-research-consent-v0.9",
    affirmativeChoice: true
  }).success, true);
  assert.equal(researchConsentSchema.safeParse({
    status: "granted",
    dataCategories: ["synthetic-demographic"],
    noticeVersion: "v0.9",
    affirmativeChoice: false
  }).success, false);
  assert.equal(researchConsentSchema.safeParse({
    status: "withdrawn",
    dataCategories: [],
    noticeVersion: "v0.9",
    affirmativeChoice: false
  }).success, true);
  assert.equal(researchConsentSchema.safeParse({
    status: "withdrawn",
    dataCategories: ["synthetic-demographic"],
    noticeVersion: "v0.9",
    affirmativeChoice: false
  }).success, false);
});

test("research access request is restricted to unique synthetic categories and bounded duration", () => {
  const { researchAccessRequestSchema } = require("../server/validation/schemas");
  const valid = {
    requestedCategories: ["synthetic-consent-metadata"],
    requestedDurationDays: 45,
    rationale: "A short period is needed to prepare aggregate statistics from the approved synthetic demonstration data.",
    publicSummary: "The applicant proposes a bounded aggregate analysis of synthetic consent metadata for the community."
  };
  assert.equal(researchAccessRequestSchema.safeParse(valid).success, true);
  assert.equal(researchAccessRequestSchema.safeParse({
    ...valid,
    requestedCategories: ["synthetic-consent-metadata", "synthetic-consent-metadata"]
  }).success, false);
  assert.equal(researchAccessRequestSchema.safeParse({
    ...valid,
    requestedDurationDays: 366
  }).success, false);
});

test("research access review requires a public decision summary and policy decision method", () => {
  const { researchAccessReviewSchema } = require("../server/validation/schemas");
  assert.equal(researchAccessReviewSchema.safeParse({
    status: "approved",
    reviewNote: "The proposed scope and the community safeguards were reviewed and found suitable for this synthetic demonstration.",
    publicReviewSummary: "The request is approved for a limited synthetic demonstration period with the purpose and category restrictions recorded.",
    decisionMethod: "consensus"
  }).success, true);
  assert.equal(researchAccessReviewSchema.safeParse({
    status: "approved",
    reviewNote: "Reviewed and approved by the independent reviewer.",
    publicReviewSummary: "Approved.",
    decisionMethod: "consensus"
  }).success, false);
});

test("research usage declarations must affirm synthetic-only activity", () => {
  const { researchUsageSchema } = require("../server/validation/schemas");
  const valid = {
    operationType: "aggregate-analysis",
    activityDescription: "Calculated descriptive totals from the synthetic demonstration consent metadata within the approved protocol scope.",
    publicSummary: "A small aggregate summary was prepared from synthetic demonstration records for review by the community.",
    attestedSyntheticOnly: true
  };
  assert.equal(researchUsageSchema.safeParse(valid).success, true);
  assert.equal(researchUsageSchema.safeParse({
    ...valid,
    attestedSyntheticOnly: false
  }).success, false);
  assert.equal(researchUsageSchema.safeParse({
    ...valid,
    operationType: "download-health-records"
  }).success, false);
});

test("community research policy cannot disable community review and has bounded time settings", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const config = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["deliberation", "consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    },
    operations: {
      agendaRequired: true,
      minutesRequired: true,
      attendanceRecordRequired: true,
      resolutionsRequireAgendaItem: true,
      minimumMeetingNoticeHours: 24
    },
    research: {
      communityReviewRequired: true,
      benefitSharingRequired: true,
      ethicsReferenceRequired: true,
      maximumAccessDurationDays: 90,
      minimumProtocolReviewDays: 14
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(config).success, true);
  assert.equal(communityPolicyConfigurationSchema.safeParse({
    ...config,
    research: { ...config.research, communityReviewRequired: false }
  }).success, false);
  assert.equal(communityPolicyConfigurationSchema.safeParse({
    ...config,
    research: { ...config.research, maximumAccessDurationDays: 400 }
  }).success, false);
});

test("older community policies receive default research governance safeguards", () => {
  const { communityPolicyConfigurationSchema } = require("../server/validation/schemas");
  const olderConfiguration = {
    membership: {
      approvalRequired: true,
      allowedParticipationTypes: ["community-member"],
      eligibilityStatement: "Members must agree to the published participation rules of the community."
    },
    representation: {
      allowedSelectionMethods: ["community-defined"],
      selfNominationAllowed: true,
      termRequired: false,
      minimumTermMonths: null,
      maximumTermMonths: null
    },
    decisionMaking: {
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: {
      declarationRequired: true,
      independentReviewRequired: true
    },
    appeals: {
      enabled: true,
      windowDays: null
    }
  };
  const result = communityPolicyConfigurationSchema.safeParse(olderConfiguration);
  assert.equal(result.success, true);
  assert.equal(result.data.research.communityReviewRequired, true);
  assert.equal(result.data.research.benefitSharingRequired, true);
  assert.equal(result.data.research.maximumAccessDurationDays, 90);
});
