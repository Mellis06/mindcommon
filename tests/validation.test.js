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


test("research proposal schema accepts only the synthetic scope and enumerated metadata", () => {
  const { researchProposalSchema } = require("../server/validation/schemas");
  const proposal = {
    communityName: "Advocate Group",
    title: "Evaluate community governance participation",
    publicSummary: "This proposal evaluates how the community governance process is being used in a synthetic demonstration setting.",
    researchQuestion: "How do community members understand and participate in documented governance decisions?",
    methodologySummary: "Review synthetic governance metadata and publish aggregate descriptive findings without linking records to real people.",
    purpose: "research",
    leadResearcher: "Research Lead",
    leadOrganisation: "Public Interest Research Unit",
    dataScope: "synthetic-demo",
    dataCategories: ["synthetic-governance-metadata", "synthetic-operations-metadata"],
    accessMode: "aggregate-only",
    requestedDurationDays: 30,
    retentionAndDeletionPlan: "Retain only the approved synthetic output for the approved period and delete working copies at grant expiry.",
    securityAndMinimisationPlan: "Use role-restricted accounts, minimum necessary synthetic fields, secure storage and no attempt to link records to real people.",
    participantSafeguardsPlan: "No real participant records are included. Any future real-data proposal would need separate community authorisation, legal and ethics review, and individual consent where applicable.",
    futureRealDataBoundaryAcknowledged: true,
    benefitPlan: {
      communityBenefitSummary: "The work will return accessible findings and practical governance documentation to the participating community.",
      returnOutputs: "A plain-language briefing and a reusable governance checklist will be returned to community members.",
      capacityBuilding: "A workshop will explain the findings and provide practical skills for reviewing research proposals.",
      communityOversight: "A community review group will have an opportunity to question the outputs and request corrections.",
      commitments: [{
        title: "Return the community findings brief",
        description: "Prepare and share an accessible summary of the synthetic demonstration findings with community members.",
        beneficiary: "Advocate Group members",
        dueAt: "2027-03-30T12:00:00Z"
      }]
    }
  };
  assert.equal(researchProposalSchema.safeParse(proposal).success, true);
  assert.equal(researchProposalSchema.safeParse({ ...proposal, dataScope: "real-health-records" }).success, false);
  assert.equal(researchProposalSchema.safeParse({ ...proposal, futureRealDataBoundaryAcknowledged: false }).success, false);
  assert.equal(researchProposalSchema.safeParse({
    ...proposal,
    dataCategories: ["patient-diagnosis-notes"]
  }).success, false);
  assert.equal(researchProposalSchema.safeParse({
    ...proposal,
    benefitPlan: { ...proposal.benefitPlan, commitments: [] }
  }).success, false);
});

test("community research review requires a public summary, internal note and decision method", () => {
  const { communityResearchReviewSchema } = require("../server/validation/schemas");
  const review = {
    outcome: "approved",
    decisionMethod: "deliberation",
    publicSummary: "The community review approved progression to the next independent review stage.",
    internalNote: "The reviewers considered the proposal scope, benefits and documented safeguards before recording this decision."
  };
  assert.equal(communityResearchReviewSchema.safeParse(review).success, true);
  assert.equal(communityResearchReviewSchema.safeParse({ ...review, internalNote: "OK" }).success, false);
});

test("ethics evidence must refer to an external body and a documented determination", () => {
  const { ethicsEvidenceSchema } = require("../server/validation/schemas");
  const evidence = {
    status: "evidence-confirmed",
    bodyName: "Independent Research Ethics Committee",
    evidenceReference: "REC-2027-014",
    determinationSummary: "The external committee issued an approval recorded under the reference supplied above, subject to its stated conditions."
  };
  assert.equal(ethicsEvidenceSchema.safeParse(evidence).success, true);
  assert.equal(ethicsEvidenceSchema.safeParse({ ...evidence, evidenceReference: "" }).success, false);
  assert.equal(ethicsEvidenceSchema.safeParse({ ...evidence, status: "approved" }).success, false);
});

test("data-use countersign and final access review require substantive acknowledgements", () => {
  const {
    dataUseAgreementCountersignSchema,
    researchAccessReviewSchema,
    grantStatusChangeSchema
  } = require("../server/validation/schemas");
  assert.equal(dataUseAgreementCountersignSchema.safeParse({
    acknowledgement: "I checked the synthetic-only scope, reviewer separation and grant expiry conditions."
  }).success, true);
  assert.equal(dataUseAgreementCountersignSchema.safeParse({ acknowledgement: "Agreed" }).success, false);
  assert.equal(researchAccessReviewSchema.safeParse({
    outcome: "approved",
    decisionNote: "The prior reviews and prototype agreement were checked and the bounded synthetic scope is suitable for this approval.",
    publicSummary: "The community research proposal passed the independent review stages for a time-limited synthetic demonstration grant."
  }).success, true);
  assert.equal(grantStatusChangeSchema.safeParse({ reason: "A documented concern requires this grant to be suspended while an independent review is completed." }).success, true);
});

test("research usage reports reject real-data declarations and require an incident summary", () => {
  const { researchUsageReportSchema } = require("../server/validation/schemas");
  const report = {
    periodStart: "2027-01-01T00:00:00Z",
    periodEnd: "2027-01-31T00:00:00Z",
    syntheticRecordsUsed: 120,
    purposeComplianceConfirmed: true,
    publicOutputSummary: "The team completed the planned synthetic evaluation and prepared the public summary for community review.",
    benefitProgressSummary: "The briefing draft is ready and the capacity-building session has been scheduled with the community.",
    incidentReported: false,
    incidentSummary: "",
    containsPersonalData: false
  };
  assert.equal(researchUsageReportSchema.safeParse(report).success, true);
  assert.equal(researchUsageReportSchema.safeParse({ ...report, containsPersonalData: true }).success, false);
  assert.equal(researchUsageReportSchema.safeParse({
    ...report,
    incidentReported: true,
    incidentSummary: ""
  }).success, false);
  assert.equal(researchUsageReportSchema.safeParse({
    ...report,
    periodEnd: "2026-12-31T00:00:00Z"
  }).success, false);
});

test("benefit commitment updates are limited to explicit progress states and notes", () => {
  const { researchBenefitUpdateSchema } = require("../server/validation/schemas");
  assert.equal(researchBenefitUpdateSchema.safeParse({
    status: "in-progress",
    note: "The community briefing is drafted and is being checked by the nominated group."
  }).success, true);
  assert.equal(researchBenefitUpdateSchema.safeParse({
    status: "completed",
    note: "Done"
  }).success, false);
});

test("older community policies receive mandatory v0.9 research safeguards and safe limits", () => {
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
    conflicts: { declarationRequired: true, independentReviewRequired: true },
    appeals: { enabled: true, windowDays: null },
    operations: {
      agendaRequired: true,
      minutesRequired: true,
      attendanceRecordRequired: true,
      resolutionsRequireAgendaItem: true,
      minimumMeetingNoticeHours: 24
    }
  };
  const result = communityPolicyConfigurationSchema.safeParse(olderConfiguration);
  assert.equal(result.success, true);
  assert.equal(result.data.research.communityReviewRequired, true);
  assert.equal(result.data.research.ethicsEvidenceRequired, true);
  assert.equal(result.data.research.participantConsentRequiredForFutureRealData, true);
  assert.equal(result.data.research.maximumGrantDays, 90);
  assert.equal(result.data.research.usageReportIntervalDays, 30);
});

test("community policy cannot disable independent research and future participant safeguards", () => {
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
      allowedMethods: ["consensus"],
      processDescription: "The community records how decisions are discussed and how reasons are communicated."
    },
    conflicts: { declarationRequired: true, independentReviewRequired: true },
    appeals: { enabled: true, windowDays: null },
    operations: {
      agendaRequired: true,
      minutesRequired: true,
      attendanceRecordRequired: true,
      resolutionsRequireAgendaItem: true,
      minimumMeetingNoticeHours: 24
    },
    research: {
      communityReviewRequired: false,
      ethicsEvidenceRequired: true,
      benefitPlanRequired: true,
      independentReviewRequired: true,
      participantConsentRequiredForFutureRealData: true,
      maximumGrantDays: 30,
      usageReportIntervalDays: 14
    }
  };
  assert.equal(communityPolicyConfigurationSchema.safeParse(configuration).success, false);
  assert.equal(communityPolicyConfigurationSchema.safeParse({
    ...configuration,
    research: {
      ...configuration.research,
      communityReviewRequired: true,
      maximumGrantDays: 100
    }
  }).success, false);
});
