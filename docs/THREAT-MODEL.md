# Initial threat model

This is an early design checklist, not a completed security assessment.

## Assets to protect

- Participant identity and contact information.
- Mental-health-related information and programme records.
- Consent choices and withdrawal history.
- Access requests, reviewer decisions, and audit records.
- Credentials, signing keys, and service configuration.
- Community governance records where disclosure could expose individuals.

## Threat actors and failure modes

| Threat | Possible impact | Initial mitigation direction |
| --- | --- | --- |
| Unauthorised staff access | Exposure or misuse of sensitive information | Least privilege, role separation, access reviews |
| Stolen account/session | Unauthorised access or decisions | MFA for privileged roles, session expiry, rotation, monitoring |
| Over-broad research request | Use outside agreed purpose | Purpose and scope review, policy enforcement, expiry |
| Consent state not propagated | Processing continues after withdrawal | Central consent check at each protected operation |
| Insider alters event history | Loss of accountability | Restricted append path, integrity monitoring, external review |
| Re-identification of de-identified records | Participant exposure | Data minimisation, disclosure review, small-cell suppression where appropriate |
| Misleading interface | Participant misunderstands a choice | Plain language, accessibility testing, comprehension checks |
| Data breach or misconfiguration | Exposure at rest or in transit | Secure configuration, encryption, patching, incident response |

## Prototype limitations

The static demonstration has no identity verification, access control, server-side data protection, secure audit trail, or durable storage. Anyone able to use browser developer tools can alter local state. It is unsuitable for real data.

## Before any real-data pilot

- Complete a documented data-flow map and threat assessment.
- Conduct a data protection impact assessment and legal review for applicable requirements.
- Obtain appropriate ethics review and host/community approval.
- Define a safeguarding and incident-response plan.
- Commission independent application and infrastructure security testing.
- Verify backups, recovery, key management, access review, and retention/deletion procedures.
- Test with synthetic data before considering any controlled pilot.


## Research-specific threat considerations (v0.9)

| Threat | Potential impact | Controls in this prototype | Remaining work |
| --- | --- | --- | --- |
| Research purpose drifts after approval | Use outside the community-reviewed purpose | Protocol purpose and synthetic categories stored; access request bound to approved protocol version | Change-control/amendment workflow and external enforcement |
| Consent is withdrawn after access approval | Continued processing despite withdrawal | Latest consent rechecked before each usage declaration | Enforce revocation at every data-processing system; handle derived outputs |
| Access authorisation remains active too long | Unbounded or stale access | Expiry capped by policy and protocol retention; revocation record | Automated expiry job and integration with real data access controls |
| Research applicant reviews their own request | Conflict of interest | Self-review checks; reviewer must be an active community member | Conflict declarations and independent review at protocol/access level |
| Ethics reference is fabricated or misunderstood | False assurance of ethics approval | Clearly labelled applicant-reported ethics status/reference | Document verification by an appropriate independent process |
| Benefit delivery is overstated | Community is told a benefit was delivered when it was not | Updates identified as owner-reported; no verification claim | Community evidence/acceptance workflow and independent checks |
| Public summaries disclose personal information | Exposure of sensitive details | Public summaries separated from internal notes; UI warnings | Automated detection, moderation, reporting and a response process |
| Usage declaration misrepresents activity | False evidence of synthetic-only work | Explicit synthetic-only attestation; no data retrieval endpoint | Monitoring and independent inspection of future execution environments |

The v0.9 module does not implement a data-processing engine or provide research data downloads. Controls in this table apply to workflow records only; they do not protect a separate data store until one is designed and independently assessed.


## Security and deployment controls (v1.0)

| Threat | Potential impact | v1.0 control | Remaining work |
| --- | --- | --- | --- |
| Weak or placeholder JWT secret | Session forgery | Startup rejects short and known placeholder secrets | Secret-manager integration, rotation and emergency revocation |
| Untrusted browser origin | Cross-origin access or state change | Exact-origin CORS allow-list and API origin gate | Independent CSRF testing of actual production topology |
| Brute-force login/registration | Account compromise or service abuse | Separate failed-authentication rate limiters | Shared rate-limit store for multiple instances; privileged MFA |
| API request flood | Resource exhaustion | General API per-IP rate limit | WAF/CDN and distributed rate-limit store |
| Sensitive response cached by intermediary/browser | Unintended exposure | API responses use no-store | Verify ingress/CDN does not override cache headers |
| Internal error disclosure | Database, schema or implementation details leaked | Generic client errors and redacted server logs | Central protected log review and alerting |
| Database traffic intercepted | Credential or record exposure | Production requires MongoDB TLS | Verify encryption at rest, network rules and key rotation |
| Abrupt process termination | Incomplete request/database cleanup | SIGTERM/SIGINT graceful shutdown | Orchestrator testing and disaster-recovery exercise |
| Misconfigured readiness checks | Traffic sent to unavailable service | Separate liveness and DB readiness probes | Deployment-specific ingress/orchestrator policy |

The v1.0 controls are implementation baselines, not independent assurance. Multi-instance deployment, real data processing and privileged identity management remain blocked on the additional work documented in [PRODUCTION-READINESS.md](PRODUCTION-READINESS.md).
