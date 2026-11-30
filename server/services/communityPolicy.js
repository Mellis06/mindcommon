const CommunityGovernancePolicy = require("../models/CommunityGovernancePolicy");

async function getCommunityPolicy(communityKey) {
  if (!communityKey) return null;
  return CommunityGovernancePolicy.findOne({ communityKey: String(communityKey).trim().toLocaleLowerCase() }).lean();
}

async function getActiveCommunityConfiguration(communityKey) {
  const policy = await getCommunityPolicy(communityKey);
  return policy && policy.activeVersion > 0 && policy.activeConfiguration
    ? policy.activeConfiguration
    : null;
}

async function getAppealSettings(communityKey) {
  const policy = await getCommunityPolicy(communityKey);
  const configuration = policy && policy.activeVersion > 0 ? policy.activeConfiguration : null;
  const policyVersion = policy ? policy.activeVersion : 0;
  if (!configuration) return { policyVersion, appealOpen: true, appealDeadline: null };

  const settings = configuration.appeals || {};
  if (settings.enabled === false) return { policyVersion, appealOpen: false, appealDeadline: null };

  const appealDeadline = Number.isInteger(settings.windowDays)
    ? new Date(Date.now() + settings.windowDays * 24 * 60 * 60 * 1000)
    : null;

  return { policyVersion, appealOpen: true, appealDeadline };
}

function termDurationInMonths(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth());
  if (end.getUTCDate() < start.getUTCDate()) months -= 1;
  return months;
}

function validateDecisionMethod(configuration, method) {
  const selected = method || "other";
  const allowed = configuration && configuration.decisionMaking
    ? configuration.decisionMaking.allowedMethods
    : null;
  if (Array.isArray(allowed) && !allowed.includes(selected)) {
    return {
      valid: false,
      error: "POLICY_DECISION_METHOD_NOT_ALLOWED",
      message: "The selected decision method is not included in the active community policy."
    };
  }
  return { valid: true, method: selected };
}

module.exports = {
  getCommunityPolicy,
  getActiveCommunityConfiguration,
  getAppealSettings,
  termDurationInMonths,
  validateDecisionMethod
};
