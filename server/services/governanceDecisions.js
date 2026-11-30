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
    affectedUserId,
    decidedBy,
    appealOpen,
    appealDeadline
  });
}

module.exports = { recordGovernanceDecision };
