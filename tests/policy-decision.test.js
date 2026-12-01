const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluatePolicyDecision } = require("../server/services/policyDecision");

function validContext() {
  return {
    now: "2026-12-01T12:00:00.000Z",
    subject: {
      id: "researcher-01",
      membershipStatus: "active"
    },
    authorization: {
      id: "authorization-01",
      applicantId: "researcher-01",
      status: "approved",
      protocolId: "protocol-01",
      protocolVersion: 1,
      purpose: "research",
      scope: "synthetic-demo",
      communityKey: "example-community",
      policyVersion: 4,
      resourceId: "synthetic-dataset-01",
      requestedCategories: ["synthetic-consent-metadata"],
      allowedOperations: ["aggregate-analysis"],
      expiresAt: "2027-01-01T00:00:00.000Z",
      revokedAt: null
    },
    protocol: {
      id: "protocol-01",
      applicantId: "researcher-01",
      version: 1,
      status: "approved",
      purpose: "research",
      scope: "synthetic-demo",
      communityKey: "example-community",
      dataCategories: ["synthetic-consent-metadata"]
    },
    communityPolicy: {
      communityKey: "example-community",
      version: 4,
      status: "active",
      allowedOperations: ["aggregate-analysis"]
    },
    operation: {
      resourceId: "synthetic-dataset-01",
      type: "aggregate-analysis",
      purpose: "research",
      dataCategories: ["synthetic-consent-metadata"]
    },
    currentParticipantConsents: [{
      participantId: "participant-01",
      protocolId: "protocol-01",
      protocolVersion: 1,
      purpose: "research",
      scope: "synthetic-demo",
      communityKey: "example-community",
      status: "granted",
      membershipStatus: "active",
      dataCategories: ["synthetic-consent-metadata"]
    }]
  };
}

test("policy decision engine allows only a current, exact synthetic authorisation", () => {
  const result = evaluatePolicyDecision(validContext());
  assert.equal(result.decision, "allow");
  assert.equal(result.allowed, true);
  assert.equal(result.reason, "AUTHORISATION_VALID");
  assert.equal(result.resourceId, "synthetic-dataset-01");
  assert.deepEqual(result.dataCategories, ["synthetic-consent-metadata"]);
});

test("policy decision engine denies incomplete or malformed contexts by default", async (t) => {
  const scenarios = [
    ["null context", null, "INVALID_CONTEXT"],
    ["missing consent list", (() => { const c = validContext(); delete c.currentParticipantConsents; return c; })(), "INCOMPLETE_CONTEXT"],
    ["inactive requester membership", (() => { const c = validContext(); c.subject.membershipStatus = "left"; return c; })(), "REQUESTER_MEMBERSHIP_INACTIVE"],
    ["different requester", (() => { const c = validContext(); c.subject.id = "someone-else"; return c; })(), "REQUESTER_NOT_AUTHORISED"],
    ["pending authorisation", (() => { const c = validContext(); c.authorization.status = "pending"; return c; })(), "AUTHORISATION_NOT_APPROVED"],
    ["revoked authorisation", (() => { const c = validContext(); c.authorization.revokedAt = "2026-12-01T11:00:00Z"; return c; })(), "AUTHORISATION_REVOKED"],
    ["expired authorisation", (() => { const c = validContext(); c.authorization.expiresAt = "2026-12-01T11:59:59Z"; return c; })(), "AUTHORISATION_EXPIRED"],
    ["invalid expiry", (() => { const c = validContext(); c.authorization.expiresAt = "not-a-date"; return c; })(), "INVALID_TIME_BOUNDARY"],
    ["unapproved protocol", (() => { const c = validContext(); c.protocol.status = "suspended"; return c; })(), "PROTOCOL_NOT_APPROVED"],
    ["protocol version mismatch", (() => { const c = validContext(); c.protocol.version = 2; return c; })(), "PROTOCOL_VERSION_MISMATCH"],
    ["purpose mismatch", (() => { const c = validContext(); c.operation.purpose = "ai"; return c; })(), "PURPOSE_OR_OWNER_MISMATCH"],
    ["non-synthetic scope", (() => { const c = validContext(); c.authorization.scope = "real-data"; return c; })(), "SCOPE_NOT_SUPPORTED"],
    ["inactive community policy", (() => { const c = validContext(); c.communityPolicy.status = "inactive"; return c; })(), "COMMUNITY_POLICY_NOT_ACTIVE"],
    ["stale community policy", (() => { const c = validContext(); c.communityPolicy.version = 5; return c; })(), "COMMUNITY_POLICY_VERSION_MISMATCH"],
    ["different resource", (() => { const c = validContext(); c.operation.resourceId = "another-dataset"; return c; })(), "RESOURCE_NOT_AUTHORISED"],
    ["unsupported operation", (() => { const c = validContext(); c.operation.type = "raw-export"; return c; })(), "OPERATION_NOT_SUPPORTED"],
    ["operation absent from authorisation", (() => { const c = validContext(); c.authorization.allowedOperations = ["quality-check"]; return c; })(), "OPERATION_NOT_AUTHORISED"],
    ["operation disallowed by community policy", (() => { const c = validContext(); c.communityPolicy.allowedOperations = ["quality-check"]; return c; })(), "OPERATION_NOT_AUTHORISED"],
    ["category outside access approval", (() => { const c = validContext(); c.operation.dataCategories = ["synthetic-demographic"]; return c; })(), "DATA_CATEGORY_OUTSIDE_APPROVAL"],
    ["withdrawn participant consent", (() => { const c = validContext(); c.currentParticipantConsents[0].status = "withdrawn"; return c; })(), "CURRENT_PARTICIPANT_CONSENT_REQUIRED"],
    ["inactive participant membership", (() => { const c = validContext(); c.currentParticipantConsents[0].membershipStatus = "left"; return c; })(), "CURRENT_PARTICIPANT_CONSENT_REQUIRED"],
    ["protocol applicant cannot count as participant", (() => { const c = validContext(); c.currentParticipantConsents[0].participantId = c.protocol.applicantId; return c; })(), "CURRENT_PARTICIPANT_CONSENT_REQUIRED"],
    ["consent from old protocol version", (() => { const c = validContext(); c.currentParticipantConsents[0].protocolVersion = 0; return c; })(), "CURRENT_PARTICIPANT_CONSENT_REQUIRED"]
  ];

  for (const [name, context, expectedReason] of scenarios) {
    await t.test(name, () => {
      const result = evaluatePolicyDecision(context);
      assert.equal(result.decision, "deny");
      assert.equal(result.allowed, false);
      assert.equal(result.reason, expectedReason);
    });
  }
});
