# Privacy review and data inventory (v1.0)

## Purpose and limitation

This is an initial engineering inventory for a synthetic-only prototype. It is not a completed data protection impact assessment, legal opinion, privacy notice or controller determination.

Before real-world use, the responsible organisation must identify the data controller(s), processor(s), purposes, lawful basis, applicable data-subject rights, retention periods and cross-border transfers with qualified advice.

## Current application record inventory

| Record type | Fields or examples | Visibility/design note |
| --- | --- | --- |
| User account | Name, email, password hash, role, password-change and session-version metadata | Password hash is excluded from ordinary user queries; privileged roles require trusted provisioning. |
| Consent history | User ID, purpose, status, notice version, timestamp | Purpose-specific history. Do not place health narratives in metadata. |
| Governance proposals and responses | Proposal text, stance, comment, author ID | Proposal/comment content may be visible to signed-in users; contributors are warned not to include personal or health information. |
| Community membership and representative records | Community name/key, user reference, participation type, selection and appointment metadata | Membership and representation are self-declared and do not verify identity or authority. |
| Conflict-of-interest declarations | Candidate, declaration and review metadata | Sensitive declaration details are restricted to the candidate and authorised reviewers/admins. |
| Meetings and attendance | Meeting agenda, public minutes, attendance status, reviewer metadata | Individual attendance is restricted; community members see aggregate counts and their own record. |
| Resolutions and action items | Public decision summaries, tasks, owners, due dates and progress notes | Public-facing notes must not contain personal or health case details. |
| Research protocols | Purpose, questions, methods, synthetic categories, applicant-reported ethics position, outputs and benefits | Public summary is separated from internal review notes and applicant-supplied ethics reference. |
| Research participant consent | User ID, protocol/version, category selections, status, notice version and timestamp | Account-level prototype records; not proof of identity, comprehension or legally sufficient consent. |
| Research access requests | Applicant, protocol, categories, duration, rationale, decision, consent count and expiry | Internal rationale/review notes are restricted to the applicant and authorised reviewers/admins. |
| Research usage declarations | Operation type, applicant description, public summary, synthetic-only attestation and consent count | Self-reported declarations; no underlying data operation is performed by this API. |
| Audit events | Actor, affected account, action, resource ID and limited event metadata | Append-only through application routes, not cryptographically immutable. Avoid free text and sensitive content. |

## Data not intentionally supported

The v1.0 prototype does not provide:
- clinical notes or diagnosis/treatment records;
- real participant or patient records;
- direct health-record retrieval, export or download;
- medical image, audio or narrative storage;
- automated clinical decisions.

Synthetic category labels in the research workflow do not establish that a future real-data implementation is approved or safe.

## Data minimisation and disclosure

- Collect only fields necessary for a defined governance purpose.
- Keep public summaries separate from internal notes.
- Never put health details, credentials, session tokens or secret values in audit events.
- Review any free-text field before allowing it to become public.
- Apply access checks on the server, not only in the interface.
- Do not interpret an aggregate count as proof of identity, consent quality, representativeness or community agreement.

## Retention and deletion decisions still required

This repository does not establish final retention periods for user accounts, governance comments, attendance, consent records, access decisions, audit events, backups or derived outputs. The responsible controller and affected communities must define and document:
- the purpose and retention justification for each record type;
- how withdrawal affects future processing and any previously derived outputs;
- how account closure, deletion, legal holds and audit evidence are handled;
- when backup copies expire;
- how access requests from data subjects are verified and fulfilled.

Do not invent a blanket deletion period or promise that a withdrawal automatically erases all historical records.

## Before a real-data pilot

Complete a data-flow map, data protection impact assessment, privacy notice, consent comprehension work, retention schedule, safeguarding and incident-response plan, ethics review, community agreement and independent security assessment.
