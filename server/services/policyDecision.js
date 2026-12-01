const DATA_CATEGORIES = new Set([
  "synthetic-demographic",
  "synthetic-programme-activity",
  "synthetic-consent-metadata",
  "synthetic-governance-metadata"
]);

const SUPPORTED_OPERATIONS = new Set([
  "aggregate-analysis",
  "descriptive-statistics",
  "quality-check",
  "ai-evaluation",
  "report-generation"
]);

function deny(reason) {
  return { decision: "deny", allowed: false, reason };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isUniqueStringArray(value) {
  return Array.isArray(value) &&
    value.length > 0 &&
    value.every(isNonEmptyString) &&
    new Set(value).size === value.length;
}

function isSubset(values, allowed) {
  return Array.isArray(values) &&
    Array.isArray(allowed) &&
    values.length > 0 &&
    values.every((value) => allowed.includes(value));
}

function toEpoch(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Date.parse(value);
  return NaN;
}

/**
 * Evaluate one protected synthetic-data operation.
 *
 * This is deliberately a pure decision function. It does not connect to MongoDB,
 * fetch records, export data, execute queries, or train models. The caller must
 * supply the latest consent record per participant and the current policy state.
 *
 * Required future enforcement contract:
 * - authorization.resourceId and authorization.allowedOperations;
 * - authorization.policyVersion captured at the access decision;
 * - an active community policy with allowedOperations;
 * - protocol and current participant-consent snapshots.
 */
function evaluatePolicyDecision(context) {
  if (!isRecord(context)) return deny("INVALID_CONTEXT");

  const {
    subject,
    authorization,
    protocol,
    communityPolicy,
    operation,
    currentParticipantConsents,
    now
  } = context;

  if (
    !isRecord(subject) ||
    !isRecord(authorization) ||
    !isRecord(protocol) ||
    !isRecord(communityPolicy) ||
    !isRecord(operation) ||
    !Array.isArray(currentParticipantConsents)
  ) {
    return deny("INCOMPLETE_CONTEXT");
  }

  if (
    !isNonEmptyString(subject.id) ||
    !isNonEmptyString(subject.membershipStatus) ||
    !isNonEmptyString(authorization.id) ||
    !isNonEmptyString(authorization.applicantId) ||
    !isNonEmptyString(authorization.protocolId) ||
    !isNonEmptyString(authorization.resourceId) ||
    !isNonEmptyString(authorization.communityKey) ||
    !isNonEmptyString(protocol.id) ||
    !isNonEmptyString(protocol.applicantId) ||
    !isNonEmptyString(protocol.communityKey) ||
    !isNonEmptyString(communityPolicy.communityKey) ||
    !isNonEmptyString(operation.resourceId) ||
    !isNonEmptyString(operation.type) ||
    !isNonEmptyString(operation.purpose)
  ) {
    return deny("MISSING_REQUIRED_FIELDS");
  }

  if (subject.membershipStatus !== "active") {
    return deny("REQUESTER_MEMBERSHIP_INACTIVE");
  }
  if (subject.id !== authorization.applicantId) {
    return deny("REQUESTER_NOT_AUTHORISED");
  }
  if (authorization.status !== "approved") {
    return deny("AUTHORISATION_NOT_APPROVED");
  }
  if (authorization.revokedAt) {
    return deny("AUTHORISATION_REVOKED");
  }

  const currentTime = now === undefined ? Date.now() : toEpoch(now);
  const expiresAt = toEpoch(authorization.expiresAt);
  if (!Number.isFinite(currentTime) || !Number.isFinite(expiresAt)) {
    return deny("INVALID_TIME_BOUNDARY");
  }
  if (expiresAt <= currentTime) {
    return deny("AUTHORISATION_EXPIRED");
  }

  if (protocol.status !== "approved") {
    return deny("PROTOCOL_NOT_APPROVED");
  }
  if (
    authorization.protocolId !== protocol.id ||
    authorization.protocolVersion !== protocol.version
  ) {
    return deny("PROTOCOL_VERSION_MISMATCH");
  }
  if (
    protocol.applicantId !== authorization.applicantId ||
    authorization.purpose !== protocol.purpose ||
    operation.purpose !== protocol.purpose
  ) {
    return deny("PURPOSE_OR_OWNER_MISMATCH");
  }
  if (
    authorization.scope !== "synthetic-demo" ||
    protocol.scope !== "synthetic-demo"
  ) {
    return deny("SCOPE_NOT_SUPPORTED");
  }

  if (
    authorization.communityKey !== protocol.communityKey ||
    communityPolicy.communityKey !== protocol.communityKey ||
    communityPolicy.status !== "active"
  ) {
    return deny("COMMUNITY_POLICY_NOT_ACTIVE");
  }
  if (
    !Number.isSafeInteger(authorization.policyVersion) ||
    !Number.isSafeInteger(communityPolicy.version) ||
    authorization.policyVersion !== communityPolicy.version
  ) {
    return deny("COMMUNITY_POLICY_VERSION_MISMATCH");
  }

  if (operation.resourceId !== authorization.resourceId) {
    return deny("RESOURCE_NOT_AUTHORISED");
  }
  if (!SUPPORTED_OPERATIONS.has(operation.type)) {
    return deny("OPERATION_NOT_SUPPORTED");
  }
  if (
    !Array.isArray(authorization.allowedOperations) ||
    !authorization.allowedOperations.includes(operation.type) ||
    !Array.isArray(communityPolicy.allowedOperations) ||
    !communityPolicy.allowedOperations.includes(operation.type)
  ) {
    return deny("OPERATION_NOT_AUTHORISED");
  }

  const categories = operation.dataCategories;
  if (!isUniqueStringArray(categories) || categories.some((value) => !DATA_CATEGORIES.has(value))) {
    return deny("INVALID_DATA_CATEGORIES");
  }
  if (
    !isUniqueStringArray(authorization.requestedCategories) ||
    !isUniqueStringArray(protocol.dataCategories) ||
    !isSubset(categories, authorization.requestedCategories) ||
    !isSubset(categories, protocol.dataCategories)
  ) {
    return deny("DATA_CATEGORY_OUTSIDE_APPROVAL");
  }

  const consentedParticipantExists = currentParticipantConsents.some((consent) =>
    isRecord(consent) &&
    consent.status === "granted" &&
    consent.scope === "synthetic-demo" &&
    consent.protocolId === protocol.id &&
    consent.protocolVersion === protocol.version &&
    consent.purpose === protocol.purpose &&
    consent.communityKey === protocol.communityKey &&
    consent.membershipStatus === "active" &&
    isNonEmptyString(consent.participantId) &&
    consent.participantId !== protocol.applicantId &&
    isSubset(categories, consent.dataCategories)
  );

  if (!consentedParticipantExists) {
    return deny("CURRENT_PARTICIPANT_CONSENT_REQUIRED");
  }

  return {
    decision: "allow",
    allowed: true,
    reason: "AUTHORISATION_VALID",
    authorizationId: authorization.id,
    protocolId: protocol.id,
    protocolVersion: protocol.version,
    policyVersion: communityPolicy.version,
    resourceId: operation.resourceId,
    operation: operation.type,
    dataCategories: [...categories],
    expiresAt: new Date(expiresAt).toISOString()
  };
}

module.exports = {
  DATA_CATEGORIES,
  SUPPORTED_OPERATIONS,
  evaluatePolicyDecision
};
