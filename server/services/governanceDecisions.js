const GovernanceDecision = require("../models/GovernanceDecision");

async function recordGovernanceDecision({
  decisionType,
  subjectType,
  subjectId,
  relatedDecisionId,
  relatedAppealId,
  communityName,
  title,
  publicSummary,
  outcome,
  decisionMethod,
  policyVersion = 0,
  affectedUserId,
  decidedBy,
  appealOpen = true,
  appealDeadline = null
}) {
  return GovernanceDecision.create({
    decisionType,
    subjectType,
    subjectId,
    relatedDecisionId,
    relatedAppealId,
    communityName,
    title,
    publicSummary,
    outcome,
    decisionMethod,
    policyVersion,
    affectedUserId,
    decidedBy,
    appealOpen,
    appealDeadline
  });
}

module.exports = { recordGovernanceDecision };
