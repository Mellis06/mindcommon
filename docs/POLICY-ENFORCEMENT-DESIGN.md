# Policy enforcement design

## Purpose and boundary

MINDCOMMON currently records governance decisions and synthetic-demo authorisations. A future implementation must ensure those decisions are applied by the system that actually holds or processes a dataset. This document defines the target design; it does not claim that external data access is implemented.

## Governance authorisation is not technical enforcement

- **Governance authorisation:** a reviewer records that a request meets a defined policy and consent threshold.
- **Technical enforcement:** the data environment checks that the specific person or service is currently authorised to perform the specific operation on the specific resource.

The first is not proof of the second. The current prototype does not retrieve data, export data, execute analysis or train AI models.

## Proposed components

### Policy decision service
A server-side function receives a structured request and returns an allow/deny decision. It should evaluate:

- Authenticated subject and role.
- Current community membership and status.
- Active protocol ID and version.
- Approved purpose and permitted operation.
- Dataset/resource identifier and version.
- Requested categories and scope.
- Current participant consent covering the purpose and categories.
- Current community policy version.
- Access-request status, reviewer decision and expiry.
- Revocation/suspension state.
- Obligations such as output review or benefit reporting.

Default to deny. Missing, stale, ambiguous or unavailable policy evidence is not permission.

### Policy enforcement point
A narrowly scoped adapter sits between the requester and protected data environment. It asks the policy decision service for a current decision before allowing a read, query, export or computation. It must not trust browser flags, client-supplied roles, stale approval screens or old access tokens as final authority.

### Data environment
The responsible controller or host organisation retains control of the dataset and infrastructure. MINDCOMMON should not become a central repository for raw mental-health narratives merely because a connector is being developed. The first adapter should use a synthetic dataset or isolated test environment.

### Audit and evidence
Record enough to reconstruct each decision without copying sensitive source data: request/correlation ID, subject or service, protocol and authorisation versions, resource and version, operation, categories, policy/consent references, allow/deny reason, timestamp, expiry, adapter identity and result. Do not put health narratives, raw records, credentials or secrets in audit events.

## Operation model

A protected operation should be modelled as:

**Subject + Resource + Action + Purpose + Protocol + Consent + Policy + Time**

Actions may include reading a permitted synthetic record, running an aggregate query, generating descriptive statistics, evaluating an AI model, submitting data to a training job or exporting a reviewed output.

These actions are not interchangeable. Approval for aggregate analysis must not automatically authorise raw export or model training.

## Consent, versioning and withdrawal

Consent must refer to the exact protocol version, purpose and categories presented to the person. A materially changed purpose or protocol may require renewed participant choice, as determined through community and ethics review.

Re-check the latest eligible consent before an operation. A snapshot taken when an access request was submitted is historical evidence, not permanent permission.

Withdrawal must affect subsequent access checks. The treatment of existing outputs, model weights, backups and legal-retention copies must be defined with the controller and community. Do not promise that a model can always be retroactively untrained; assess lineage, deletion and unlearning mechanisms where technically feasible.

## Revocation, expiry and policy changes

Deny operations when consent is withdrawn or no longer covers the categories; membership is no longer eligible under agreed rules; a protocol is suspended, closed or superseded; an authorisation is expired or revoked; community policy no longer permits the action; the requester's role or service credential is removed; or the requested purpose, action, category or duration exceeds the approved scope.

Long-running jobs need explicit rules. A preflight check may be insufficient if consent changes while a job is running. Determine whether a job can pause, cancel, quarantine or complete under documented conditions.

## Security requirements

- Deny by default and fail closed if the policy service is unavailable.
- Use short-lived, narrowly scoped service credentials.
- Keep data-plane credentials out of browsers and ordinary accounts.
- Enforce on the server/data platform, never only in the UI.
- Use least-privilege database and service accounts.
- Separate identity from research data wherever practical.
- Encrypt data in transit and at rest according to the approved deployment.
- Prevent unrestricted bulk export.
- Review and log privileged actions.
- Protect audit integrity and historical governance evidence.
- Avoid errors that reveal whether a sensitive record exists.
- Rate-limit and monitor protected operations.

## Required negative tests

The adapter must deny access if there is no approved protocol; the purpose differs; the category is outside protocol or consent; latest consent is withdrawn; the participant is no longer eligible; the request is expired or revoked; protocol or policy version changed; the requester is not authorised; the operation is more permissive than approved; the policy service is unavailable or incomplete; or an in-flight job becomes ineligible under the agreed revocation rules.

Positive tests must prove that only the precise permitted action, resource, purpose, category and time window succeeds.

## Implementation sequence

1. **Synthetic proof:** implement a small policy decision function and test adapter against a synthetic dataset; test allowed and denied operations.
2. **Independent review:** review with security, privacy, data-protection, ethics and community-governance advisers; test revocation, auditability and failure handling.
3. **Host-specific design:** only with host agreement, map the real data environment, controller/processor responsibilities, operational roles and incident process.
4. **Pilot decision:** proceed with real-data activity only after community approval, ethics determination, legal/privacy review, safeguarding and independent security assessment. Synthetic-only evaluation remains the safe fallback.

## Open questions for co-design

Which organisation is the controller? Which categories and AI uses are in scope? How is identity or community membership established without disproportionate surveillance? Which notices and languages are understandable? What does withdrawal mean for derived outputs and trained models? Who verifies benefits? Who handles complaints and incidents? Which data environment can be connected without unnecessary transfer? Who maintains and funds the adapter after the Fellowship?

These are product requirements, not details a developer should decide alone.

## Initial synthetic policy decision engine

The repository now includes a pure, fail-closed decision function in \`server/services/policyDecision.js\`, with unit coverage in \`tests/policy-decision.test.js\`. It evaluates the structured enforcement context without connecting to a database or touching records.

The first implementation checks requester membership and identity, access approval status, expiry and revocation, protocol status and version, purpose and scope, active community-policy version, resource identity, explicitly approved operation types, category scope and at least one current active participant consent that excludes the protocol applicant.

It returns a structured allow/deny decision and reason code only. It does not fetch, release, export or compute over data. The unit fixture uses synthetic governance metadata and is not a connection to SRHIN or any real dataset.

**Important integration gap:** the current access-request model does not yet persist all fields expected by this future enforcement contract, including a resource identifier, explicitly allowed operation types and the policy version actually used at access approval. The current API therefore does not call this engine, and existing approvals must not be treated as data-plane permissions. Those schema/API changes require separate design and migration review before the engine can be wired into an adapter.

## Synthetic data adapter proof

A first test-only adapter now exists in \`server/services/syntheticDataAdapter.js\`. It calls the policy decision engine before inspecting records, supports only \`aggregate-analysis\`, caps the synthetic fixture at 10,000 rows, accepts only the two allowlisted fields \`eventType\` and \`dataCategory\`, verifies that each category is within the approved synthetic scope, and returns aggregate counts rather than source records.

The test suite checks that a withdrawn-consent decision stops before the adapter reads the dataset, that policy-approved but unimplemented operations remain denied, and that free text, unexpected fields and out-of-scope categories are rejected.

This is an in-memory synthetic proof, not a database connector, not a production query service and not a real-data integration.
