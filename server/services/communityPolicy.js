const CommunityGovernancePolicy = require("../models/CommunityGovernancePolicy");

async function getCommunityPolicy(communityKey) {
  if (!communityKey) return null;
  return CommunityGovernancePolicy.findOne({ communityKey: String(communityKey).trim().toLocaleLowerCase() }).lean();
}

async function getConfigurationForVersion(communityKey, version) {
  const policy = await getCommunityPolicy(communityKey);
  if (!policy) return null;
  const selectedVersion = Number.isInteger(version) ? version : policy.activeVersion;
  if (selectedVersion === 0) return null;
  if (policy.activeVersion === selectedVersion && policy.activeConfiguration) {
    return policy.activeConfiguration;
  }
  const historical = (policy.history || []).find((entry) => entry.version === selectedVersion);
  return historical ? historical.configuration : null;
}

async function getActiveCommunityConfiguration(communityKey) {
  return getConfigurationForVersion(communityKey);
}

function defaultOperationsSettings() {
  return {
    agendaRequired: true,
    minutesRequired: true,
    attendanceRecordRequired: true,
    resolutionsRequireAgendaItem: true,
    minimumMeetingNoticeHours: 24
  };
}

async function getOperationsSettings(communityKey, version) {
  const configuration = await getConfigurationForVersion(communityKey, version);
  return {
    ...(defaultOperationsSettings()),
    ...((configuration && configuration.operations) || {})
  };
}

function defaultResearchSettings() {
  return {
    communityReviewRequired: true,
    ethicsEvidenceRequired: true,
    benefitPlanRequired: true,
    independentReviewRequired: true,
    participantConsentRequiredForFutureRealData: true,
    maximumGrantDays: 90,
    usageReportIntervalDays: 30
  };
}

async function getResearchSettings(communityKey, version) {
  const configuration = await getConfigurationForVersion(communityKey, version);
  return {
    ...defaultResearchSettings(),
    ...((configuration && configuration.research) || {})
  };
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
  getConfigurationForVersion,
  getActiveCommunityConfiguration,
  getOperationsSettings,
  defaultOperationsSettings,
  getResearchSettings,
  defaultResearchSettings,
  getAppealSettings,
  termDurationInMonths,
  validateDecisionMethod
};
