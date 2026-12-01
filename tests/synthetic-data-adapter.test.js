const test = require("node:test");
const assert = require("node:assert/strict");
const { executeSyntheticAggregate } = require("../server/services/syntheticDataAdapter");

function context() {
  return {
    now: "2026-12-01T12:00:00.000Z",
    subject: { id: "researcher-01", membershipStatus: "active" },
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

test("synthetic adapter executes an authorised aggregate and returns counts only", () => {
  const records = [
    { eventType: "consent-granted", dataCategory: "synthetic-consent-metadata" },
    { eventType: "consent-withdrawn", dataCategory: "synthetic-consent-metadata" },
    { eventType: "consent-granted", dataCategory: "synthetic-consent-metadata" }
  ];
  const result = executeSyntheticAggregate(context(), records);

  assert.equal(result.executed, true);
  assert.equal(result.decision.allowed, true);
  assert.deepEqual(result.result, {
    totalRecords: 3,
    eventTypeCounts: [
      { eventType: "consent-granted", count: 2 },
      { eventType: "consent-withdrawn", count: 1 }
    ]
  });
  assert.equal(Object.prototype.hasOwnProperty.call(result.result, "records"), false);
});

test("synthetic adapter refuses to inspect records when policy denies access", () => {
  const denied = context();
  denied.currentParticipantConsents[0].status = "withdrawn";
  let recordsRead = false;
  const records = new Proxy([], {
    get(target, property, receiver) {
      recordsRead = true;
      return Reflect.get(target, property, receiver);
    }
  });

  const result = executeSyntheticAggregate(denied, records);
  assert.equal(result.executed, false);
  assert.equal(result.decision.reason, "CURRENT_PARTICIPANT_CONSENT_REQUIRED");
  assert.equal(result.result, null);
  assert.equal(recordsRead, false);
});

test("synthetic adapter does not execute a policy-approved operation it has not implemented", () => {
  const unimplemented = context();
  unimplemented.authorization.allowedOperations = ["quality-check"];
  unimplemented.communityPolicy.allowedOperations = ["quality-check"];
  unimplemented.operation.type = "quality-check";

  const result = executeSyntheticAggregate(unimplemented, [
    { eventType: "consent-granted", dataCategory: "synthetic-consent-metadata" }
  ]);
  assert.equal(result.executed, false);
  assert.equal(result.decision.reason, "SYNTHETIC_ADAPTER_OPERATION_NOT_IMPLEMENTED");
});

test("synthetic adapter rejects free-text and unexpected record fields", () => {
  const records = [
    {
      eventType: "consent-granted",
      dataCategory: "synthetic-consent-metadata",
      narrative: "unexpected free text"
    }
  ];
  const result = executeSyntheticAggregate(context(), records);
  assert.equal(result.executed, false);
  assert.equal(result.decision.reason, "SYNTHETIC_RECORD_OUTSIDE_SCOPE");
  assert.equal(result.result, null);
});

test("synthetic adapter rejects a record category outside the approved scope", () => {
  const result = executeSyntheticAggregate(context(), [
    { eventType: "programme-event", dataCategory: "synthetic-programme-activity" }
  ]);
  assert.equal(result.executed, false);
  assert.equal(result.decision.reason, "SYNTHETIC_RECORD_OUTSIDE_SCOPE");
});

test("synthetic adapter rejects malformed and oversized datasets", () => {
  assert.equal(executeSyntheticAggregate(context(), null).decision.reason, "SYNTHETIC_DATASET_INVALID");
  const oversized = new Array(10001).fill({
    eventType: "consent-granted",
    dataCategory: "synthetic-consent-metadata"
  });
  assert.equal(executeSyntheticAggregate(context(), oversized).decision.reason, "SYNTHETIC_DATASET_INVALID");
});
