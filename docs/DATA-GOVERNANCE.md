# Data governance principles

This document is a starting point for co-design. It is not a legal opinion, ethics approval, privacy notice, or substitute for community agreement.

## Purpose limitation

Every proposed data use should have a defined purpose, responsible organisation, scope, retention period, and review pathway. A broad statement such as "future research" is not an adequate design substitute for explaining foreseeable uses.

## Consent and choice

A future consent record should capture at least:

- participant-facing notice identifier and version;
- purpose and scope of the permission;
- affirmative choice and timestamp;
- method and context of collection;
- current status and any withdrawal;
- language/accessibility format presented;
- responsible controller or programme;
- applicable expiry or review trigger.

Consent must be understandable, voluntary, specific to the relevant use, and supported by meaningful alternatives where possible. The system must not imply that consent alone resolves every legal or ethical obligation.

## Withdrawal

A withdrawal should block future processing that relies on the withdrawn permission, subject to review of applicable legal obligations and clearly explained exceptions. The system should preserve a minimal record needed to demonstrate the change and accountability, without retaining unnecessary sensitive content.

## Access governance

Access decisions should be purpose- and scope-bound, time-limited, reviewed by authorised people, and subject to appeal. Separate request approval from technical enforcement. The enforcement layer must verify the current approval and consent/policy state every time.

## Community governance

The project should co-design how affected communities participate in setting policy, selecting representatives, reviewing new uses, challenging decisions, and receiving benefits. Representation, conflicts of interest, quorum, decision publication, and appeal mechanisms need explicit treatment.

## Minimisation and retention

Collect the minimum information needed for an agreed purpose. Establish retention and deletion schedules before collecting real information. Do not collect detailed narratives or identifiers merely because the software can store them.

## Incident accountability

A future operating model should define incident reporting, response roles, notification decisions, support for affected people, evidence preservation, and post-incident community accountability.


## Research governance and controlled data-use decisions (v0.9)

A research proposal should identify the community sponsor, responsible lead, organisation, question, methodology, purpose, data categories, access mode, retention/deletion plan, security/minimisation plan, participant safeguards, and intended outputs. These details support deliberation; they do not themselves establish that a proposed use is ethical or lawful.

### Non-disableable review requirements

The v0.9 policy requires community review, external ethics evidence or an evidence-backed determination that ethics review is not required, a specific benefit-sharing plan, independent reviewers, and individual consent before any future real-data use. The software does not allow a community policy to turn these safeguards off.

### External ethics evidence

The application records the name of the ethics body, an evidence reference and a determination summary. A reviewer records what an external body has determined; a reviewer must not represent their own judgement as ethics approval. The reference is not a verification of the underlying letter or decision.

### Data-use conditions

The prototype conditions require synthetic-only scope, purpose limitation, no re-identification, no redistribution, incident reporting, and usage/benefit reporting. Applicant acknowledgement and independent countersignature are governance records, not legally valid electronic signatures or substitutes for a negotiated agreement.

### Grants and expiry

A grant records the approved purpose, permitted synthetic metadata categories, access mode, policy version, grantee, approval date and expiry. The grantee must submit periodic usage reports. An incident report or departure from the community suspends an active grant; expiry and revocation close the grant. There is no underlying data-release mechanism in v0.9.

### Individual consent and future real data

No community approval, research grant, ethics reference, or prototype agreement authorises real participant data use. A future real-data system would need purpose-specific participant information and consent where applicable, legal basis and controller/processor roles, ethics review, data protection impact assessment where required, safeguarding, security controls, community agreement and a separate release-enforcement mechanism. Consent withdrawal must be checked at each future processing operation and applied to future use as required.

### Benefit-sharing and accountability

Benefit plans require a community benefit summary, returned outputs, capacity-building approach, community oversight and at least one deliverable with a beneficiary and due date. Activated commitments can be tracked as planned, in progress, completed or blocked. Reports should communicate outcomes in accessible formats and avoid exposing participant-level information.
