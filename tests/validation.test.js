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
