# Production-readiness checklist (v1.0)

## Current decision

**MINDCOMMON is not production-ready for real mental-health, patient, clinical, or sensitive participant data.**

The v1.0 milestone strengthens the development baseline and adds readiness checks. It does not provide independent security assurance, ethics approval, legal clearance, a validated clinical environment, or a production data plane.

A production deployment for synthetic demonstrations may be considered only after the operator completes the relevant infrastructure and operational checks below. A real-data pilot requires every applicable community, privacy, ethics and security gate to be completed and documented.

## 1. Environment and secrets

- [ ] Set \`NODE_ENV=production\`.
- [ ] Generate a unique JWT secret with a cryptographically secure random generator; store it in a hosting secret manager.
- [ ] Configure secret rotation, access review and emergency revocation.
- [ ] Store \`MONGODB_URI\` in a secret manager and verify TLS.
- [ ] Configure exact HTTPS frontend origins in \`CORS_ORIGINS\`.
- [ ] Configure \`COOKIE_SECURE=true\`; review SameSite behaviour against the actual hosting topology.
- [ ] Set \`TRUST_PROXY\` to the exact trusted proxy-hop count, and prevent direct untrusted access to the application port.
- [ ] Remove local-only role and password helper permissions from production workflows.

## 2. Infrastructure

- [ ] Use supported Node.js runtime and a maintained operating-system image.
- [ ] Terminate TLS at a trusted ingress or load balancer.
- [ ] Restrict database network access to the application runtime.
- [ ] Use least-privilege database credentials and rotate them.
- [ ] Verify encryption at rest, backups, point-in-time recovery and restore procedures.
- [ ] Create and verify MongoDB indexes through a controlled migration process; production auto-indexing is disabled.
- [ ] Configure a shared rate-limit store before running multiple API instances.
- [ ] Configure process supervision, health probes, resource limits and graceful shutdown.
- [ ] Separate development, test, staging and production databases and credentials.

## 3. Identity and access management

- [ ] Define an approved process for creating, reviewing, changing and removing admin/reviewer roles.
- [ ] Enable MFA for privileged accounts at the identity or access layer.
- [ ] Establish a separately verified administrator recovery and break-glass process.
- [ ] Review session expiry, invalidation, logout and compromised-account procedures.
- [ ] Test role checks and object-level community membership restrictions across every protected endpoint.

## 4. Privacy and governance

- [ ] Identify the data controller(s), processor(s), purposes and responsibilities for each deployment.
- [ ] Complete a data inventory and data-flow map.
- [ ] Complete a data protection impact assessment and applicable legal review.
- [ ] Co-design participant notices, consent, withdrawal and complaint/appeal procedures with affected communities.
- [ ] Agree retention, deletion, legal hold and backup-expiry schedules before collecting any real data.
- [ ] Define what happens to derived outputs after consent withdrawal or access revocation.
- [ ] Establish incident notification, safeguarding and participant support procedures.
- [ ] Confirm community membership, representation, quorum and benefit-sharing processes outside software assumptions.

## 5. Ethics and research governance

- [ ] Obtain independent ethics review or a documented determination from the appropriate ethics body for any proposed research involving people or health data.
- [ ] Verify ethics documentation outside the applicant self-report fields.
- [ ] Confirm research protocol, purpose, scope, retention, publication and benefit-sharing agreements.
- [ ] Confirm access restrictions are enforced in the actual data system, not merely recorded in MINDCOMMON.
- [ ] Test consent withdrawal and access revocation end-to-end in that system.
- [ ] Complete output disclosure review and re-identification risk assessment.

## 6. Security assurance and operations

- [ ] Complete independent architecture and threat-model review.
- [ ] Complete dependency, static-analysis and container/image scanning.
- [ ] Complete independent penetration testing and remediate findings.
- [ ] Add MongoDB-backed integration tests for concurrent approvals, consent withdrawal, expiry, revocation and membership removal.
- [ ] Add browser end-to-end tests for member, applicant, reviewer and admin roles.
- [ ] Verify monitoring, log access controls, alerting and log retention.
- [ ] Test incident response, backup restoration and disaster recovery.
- [ ] Review CI permissions, pin third-party actions to verified commit SHAs, and enable repository secret scanning.
- [ ] Publish an operator runbook and escalation contacts.

## 7. Release gates

A release manager should record the evidence, owner and approval date for every completed item. A checkbox without evidence is not a completed control.

**No real mental-health or participant data should be introduced while any relevant privacy, ethics, security, safeguarding or community governance gate remains incomplete.**

- [ ] Verify CSRF-token and Origin protection against the actual frontend/API deployment topology, including cross-site cookie settings where applicable.
