const { DATA_CATEGORIES, evaluatePolicyDecision } = require("./policyDecision");

const MAX_SYNTHETIC_RECORDS = 10000;
const EVENT_TYPE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;
const ALLOWED_RECORD_FIELDS = new Set(["eventType", "dataCategory"]);

function deny(reason, decision) {
  return {
    executed: false,
    decision: decision || { decision: "deny", allowed: false, reason },
    result: null
  };
}

/**
 * Execute a deliberately narrow aggregate over synthetic governance metadata.
 * This is a proof adapter only; it never connects to MongoDB or external data.
 */
function executeSyntheticAggregate(context, records) {
  const decision = evaluatePolicyDecision(context);
  if (!decision.allowed) return deny(decision.reason, decision);

  if (!context || !context.operation || context.operation.type !== "aggregate-analysis") {
    return deny("SYNTHETIC_ADAPTER_OPERATION_NOT_IMPLEMENTED");
  }

  if (!Array.isArray(records) || records.length > MAX_SYNTHETIC_RECORDS) {
    return deny("SYNTHETIC_DATASET_INVALID");
  }

  const permittedCategories = context.operation.dataCategories;
  const counts = new Map();

  for (const record of records) {
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      return deny("SYNTHETIC_RECORD_INVALID");
    }

    const keys = Object.keys(record);
    if (
      keys.length !== 2 ||
      keys.some((key) => !ALLOWED_RECORD_FIELDS.has(key)) ||
      typeof record.eventType !== "string" ||
      !EVENT_TYPE_PATTERN.test(record.eventType) ||
      typeof record.dataCategory !== "string" ||
      !DATA_CATEGORIES.has(record.dataCategory) ||
      !permittedCategories.includes(record.dataCategory)
    ) {
      return deny("SYNTHETIC_RECORD_OUTSIDE_SCOPE");
    }

    counts.set(record.eventType, (counts.get(record.eventType) || 0) + 1);
  }

  const eventTypeCounts = Array.from(counts.entries())
    .map(([eventType, count]) => ({ eventType, count }))
    .sort((a, b) => a.eventType.localeCompare(b.eventType));

  return {
    executed: true,
    decision,
    result: {
      totalRecords: records.length,
      eventTypeCounts
    }
  };
}

module.exports = {
  MAX_SYNTHETIC_RECORDS,
  executeSyntheticAggregate
};
