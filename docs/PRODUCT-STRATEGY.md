# MINDCOMMON product strategy

## Product vision

MINDCOMMON is an open-source, community-centred governance system for mental-health-related information and its use in research and artificial intelligence. It should help people and communities set conditions for data use, evaluate proposed uses, make purpose-specific choices, see how decisions were made, challenge decisions and track how benefits are returned.

It is not a clinical service, medical record system, diagnosis engine, therapy chatbot or mental-health screening product. It should complement health programmes by governing the information and AI uses around them.

## North-star outcome

A person or community should be able to answer in plain language: what information is requested; who wants to use it; for what purpose; under which policy and protocol; what has been agreed; how to change or withdraw permission; what happens after a change; who reviewed the request; what benefits were promised; and how to challenge a decision.

A database record is not enough. These questions must be understandable and actionable for the people affected.

## Primary users

- **Participants and people with lived experience:** clear notices, choice, permission history, accessible withdrawal and visibility into relevant decisions.
- **Community members and representatives:** understandable proposals, deliberation, benefit review, community-defined representation, conflict controls and appeals.
- **Community health workers:** accessible explanations and workflows that fit community settings without assigning responsibilities outside their role.
- **Researchers and AI developers:** a way to describe purpose, protocol, categories, methods, outputs, retention and benefits, then receive a time- and scope-bound decision.
- **Reviewers and administrators:** narrow, separable and auditable permissions. A person must not decide their own request or use administrator access to bypass policy.

## Product modules and next-level work

| Module | Current position | Next level |
| --- | --- | --- |
| Identity and roles | Prototype account, session and role controls | MFA, privileged recovery, role issuance/removal governance |
| Participant consent | Purpose- and protocol-specific metadata and withdrawal history | Co-designed notices, accessibility, comprehension support and stronger consent evidence |
| Community governance | Proposals, policies, representation, conflicts, meetings, decisions and appeals | Validate rules with communities; strengthen evidence and independent review |
| Research protocol | Synthetic-only protocol workflow | Host-defined templates, better review evidence and verified ethics boundaries |
| Access governance | Synthetic approval, expiry and revocation records | Enforce permissions against a controlled data environment at operation time |
| Audit and transparency | Application audit metadata | Stronger integrity, event correlation and independent verification |
| Benefit-sharing | Commitments and owner-reported updates | Community-defined benefits, evidence, recipient review and transparent reporting |
| Research/AI usage | Synthetic-only declarations | Data lineage, external enforcement, model/dataset versioning and output review |
| Reporting | Initial governance summaries | Accessible, privacy-preserving measures that do not expose individuals or imply consensus |

## Three-plane architecture

1. **User experience plane:** accessible participant, community, researcher and reviewer interfaces. Responsive, keyboard-accessible, plain-language, usable on low-cost devices and practical under intermittent connectivity. Language choices must be co-designed.
2. **Governance and policy plane:** the current Node.js/Express and MongoDB application. It contains identity, consent metadata, community policy versions, protocols, decisions, authorisations, benefit commitments and audit metadata.
3. **Governed data plane:** a future environment controlled by the responsible organisation, such as an approved research workspace or data store. It must independently verify current authorisation before protected operations.

A record that access was approved does not stop an unauthorised database query or AI-training job. The planes must not be conflated.

## Core workflow

1. A researcher submits a protocol describing purpose, organisation, methods, requested categories, retention, outputs and proposed benefits.
2. The relevant community reviews the proposal under its agreed process.
3. An authorised reviewer independent of the request records a decision and reason.
4. Each participant makes a separate, affirmative, purpose- and category-specific choice where required. Protocol approval does not enrol a person.
5. An access request is checked against protocol version, policy, current consent, membership, purpose, categories and duration.
6. A future enforcement adapter checks the current authorisation and consent state at each data operation.
7. Withdrawal, expiry, revocation, protocol suspension or policy changes block future operations as applicable.
8. Usage and benefit commitments are recorded for community review.
9. Participants and community members can inspect relevant records and use an agreed challenge pathway.

## Product principles

- **Agency:** people understand and exercise meaningful choices.
- **Community authority:** communities define governance; software does not invent legitimacy.
- **Purpose limitation:** no blanket permission for unspecified future research or AI uses.
- **Data minimisation:** keep source mental-health data out of MINDCOMMON unless a justified, reviewed design requires otherwise.
- **Separation of duties:** requesters cannot approve themselves; privileged powers are narrow and reviewed.
- **Enforcement over display:** rules are checked server-side at the point of use.
- **Reversibility:** withdrawal and revocation change what can happen next; derived-output implications must be governed.
- **Transparency:** public summaries explain decisions without exposing private details.
- **Shared benefit:** commitments are defined with communities and tracked.
- **Open infrastructure:** core components, specifications and non-confidential learning are independently reusable.

## Deliberate non-goals

MINDCOMMON will not become a diagnosis, therapy, triage or clinical decision-support system; a replacement for SRHIN's care programmes; a general-purpose patient record; a data marketplace; a mechanism for administrators to consent on behalf of participants; a voting system that treats counts as collective consent; or a promise that all existing model weights can always be retroactively untrained.

Any expansion beyond these boundaries requires a new product and risk assessment.

## Quality bar before a controlled pilot

A proposed pilot is not ready until there is evidence that:
1. Intended users understand the consent and governance workflows.
2. Community-defined governance and representation procedures are accepted by the relevant community.
3. Access authorisations are enforced by the data environment, not merely recorded in MINDCOMMON.
4. Withdrawal, expiry, revocation and policy changes are tested through the complete operation path.
5. Controller/processor responsibilities, lawful basis, retention, deletion, backups and incident processes are agreed.
6. Relevant ethics, privacy, safeguarding and independent security reviews are complete.
7. Accessibility and usability findings have been addressed.
8. Operators have deployment, backup, recovery, monitoring and incident-response procedures.
9. Public documentation distinguishes implemented functionality from assumptions and future capabilities.

A failed gate should delay real-data processing, not be hidden by a release label.

## Immediate build priorities

Before the Letter of Intent deadline, focus on a reviewable feature stack, a synthetic end-to-end demonstration, the enforcement design, API contract documentation and browser end-to-end tests. Correct confusing user workflows and keep screenshots and fixtures synthetic.

The Fellowship period should prioritise host-led co-design, requirements validation and the data-plane enforcement prototype. Each new feature should answer a problem identified with the people who will use or be affected by it.
