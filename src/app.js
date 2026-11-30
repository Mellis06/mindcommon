(() => {
  "use strict";

  const API_BASE = window.MINDCOMMON_CONFIG?.apiBase || (window.location.origin + "/api");
  const PURPOSES = {
    programme: {
      label: "Programme participation",
      description: "Allow the programme team to use the minimum information needed to deliver the service described to you."
    },
    research: {
      label: "Research use",
      description: "Allow eligible research use under a separately reviewed protocol, with a defined purpose and scope."
    },
    ai: {
      label: "AI development or evaluation",
      description: "Allow a separately governed use for AI research or evaluation. This does not permit automated clinical decisions."
    }
  };

  const state = {
    user: null,
    view: "overview",
    authMode: "login",
    consents: [],
    requests: [],
    events: [],
    governanceProposals: [],
    memberships: [],
    nominations: [],
    conflictDeclarations: [],
    governanceDecisions: [],
    governanceAppeals: [],
    adminUsers: [],
    adminPagination: { page: 1, pages: 1, total: 0, limit: 25 },
    adminSearch: "",
    resetCredential: null,
    pendingConsents: new Set()
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit"
    }).format(date);
  }

  function initials(name) {
    return String(name || "M").trim().split(/\s+/).slice(0, 2)
      .map(part => part.charAt(0).toUpperCase()).join("");
  }

  async function api(path, options) {
    const config = options || {};
    const headers = Object.assign({ Accept: "application/json" }, config.headers || {});
    const requestOptions = {
      method: config.method || "GET",
      credentials: "include",
      cache: "no-store",
      headers
    };

    if (config.body !== undefined) {
      headers["Content-Type"] = "application/json";
      requestOptions.body = JSON.stringify(config.body);
    }

    let response;
    try {
      response = await fetch(API_BASE + path, requestOptions);
    } catch (error) {
      throw new Error("Could not reach the MINDCOMMON API. Check that the server is running and the frontend origin is allowed.");
    }

    let payload = null;
    if (response.status !== 204) payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload && payload.message ? payload.message : "Request failed (" + response.status + ").";
      throw Object.assign(new Error(message), { status: response.status });
    }
    return payload;
  }

  function flash(message, type) {
    const authVisible = $("#auth-shell") && !$("#auth-shell").hidden;
    const target = authVisible ? $("#auth-flash") : $("#flash");
    if (!target) return;
    target.textContent = message || "";
    target.className = "flash" + (type === "error" ? " error" : "");
    target.hidden = !message;
  }

  function setBusy(form, busy) {
    $$("button", form).forEach(button => { button.disabled = busy; });
  }

  function showAuth() {
    $("#app-shell").hidden = true;
    $("#auth-shell").hidden = false;
    renderAuth();
  }

  function renderAuth() {
    const registering = state.authMode === "register";
    const html = [
      '<section class="auth-card">',
      '<a class="brand auth-brand" href="#" aria-label="MINDCOMMON home"><span class="brand-mark">M</span><span><strong>MINDCOMMON</strong><small>COMMUNITY DATA GOVERNANCE</small></span></a>',
      '<span class="eyebrow">PUBLIC INTEREST TECHNOLOGY</span>',
      '<h1>' + (registering ? "Create your account" : "Welcome back") + '</h1>',
      '<p class="auth-intro">' + (registering
        ? "Create a participant account to explore the synthetic governance demonstration."
        : "Sign in to review consent choices and governance requests in the prototype.") + '</p>',
      '<div class="auth-warning"><strong>Prototype notice</strong><p>Use a fictional name and synthetic information. Do not enter real mental-health, patient, or participant data.</p></div>',
      '<div id="auth-flash" class="flash" role="status" aria-live="polite" hidden></div>',
      '<form id="auth-form" data-mode="' + (registering ? "register" : "login") + '">',
      registering ? '<label for="auth-name">Name</label><input id="auth-name" name="name" autocomplete="name" maxlength="100" minlength="2" required>' : "",
      '<label for="auth-email">Email address</label><input id="auth-email" name="email" type="email" autocomplete="email" maxlength="254" required>',
      '<label for="auth-password">Password</label><input id="auth-password" name="password" type="password" autocomplete="' + (registering ? "new-password" : "current-password") + '" minlength="' + (registering ? "12" : "1") + '" maxlength="128" required>',
      '<p class="field-hint">' + (registering
        ? "Use at least 12 characters. This is a demo account, not a real patient identity."
        : "Reviewer and administrator accounts must be provisioned separately by a trusted maintainer.") + '</p>',
      '<button class="btn auth-submit" type="submit">' + (registering ? "Create account" : "Sign in") + '</button>',
      '</form>',
      '<p class="auth-switch">' + (registering
        ? 'Already registered? <button type="button" class="text-button" data-auth-mode="login">Sign in</button>'
        : 'New to the prototype? <button type="button" class="text-button" data-auth-mode="register">Create an account</button>') + '</p>',
      '<p class="auth-api">API endpoint: <code>' + escapeHtml(API_BASE) + '</code></p>',
      '</section>'
    ];
    $("#auth-shell").innerHTML = html.join("");
  }

  function showApp() {
    $("#auth-shell").hidden = true;
    $("#app-shell").hidden = false;
    showAppHeader();
    render();
  }

  function showAppHeader() {
    if (!state.user) return;
    $("#user-chip").innerHTML =
      '<span class="avatar">' + escapeHtml(initials(state.user.name)) + '</span>' +
      '<span><strong>' + escapeHtml(state.user.name) + '</strong><small>' +
      escapeHtml(state.user.role) + ' · ' + escapeHtml(state.user.email) + '</small></span>';
  }

  function latestConsentMap() {
    const latest = {};
    // The API returns newest first; retain the first event for each purpose.
    for (const record of state.consents) {
      if (!latest[record.purpose]) latest[record.purpose] = record;
    }
    return latest;
  }

  async function loadData() {
    const results = await Promise.all([
      api("/consents/me"),
      api("/access-requests"),
      api("/audit-events/me"),
      api("/governance/proposals?status=all&limit=100"),
      api("/representation/memberships"),
      api("/representation/nominations"),
      api("/representation/conflicts"),
      api("/representation/decisions"),
      api("/representation/appeals")
    ]);
    state.consents = Array.isArray(results[0] && results[0].records) ? results[0].records : [];
    state.requests = Array.isArray(results[1] && results[1].requests) ? results[1].requests : [];
    state.events = Array.isArray(results[2] && results[2].events) ? results[2].events : [];
    state.governanceProposals = Array.isArray(results[3] && results[3].proposals) ? results[3].proposals : [];
    state.memberships = Array.isArray(results[4] && results[4].memberships) ? results[4].memberships : [];
    state.nominations = Array.isArray(results[5] && results[5].nominations) ? results[5].nominations : [];
    state.conflictDeclarations = Array.isArray(results[6] && results[6].disclosures) ? results[6].disclosures : [];
    state.governanceDecisions = Array.isArray(results[7] && results[7].decisions) ? results[7].decisions : [];
    state.governanceAppeals = Array.isArray(results[8] && results[8].appeals) ? results[8].appeals : [];
  }

  function statusPill(status) {
    const styles = { granted: "approved", active: "approved", appointed: "approved", cleared: "approved", "mitigation-agreed": "approved", upheld: "approved", withdrawn: "revoked", left: "revoked", rejected: "revoked", "not-appointed": "revoked", dismissed: "revoked", "recusal-required": "revoked", pending: "pending", submitted: "pending", open: "pending", closed: "revoked", varied: "pending", "under-review": "pending" };
    return '<span class="pill ' + (styles[status] || "") + '">' + escapeHtml(status) + '</span>';
  }

  function viewOverview() {
    const latest = latestConsentMap();
    const granted = Object.values(latest).filter(record => record.status === "granted").length;
    const pending = state.requests.filter(request => request.status === "pending").length;
    const roleLabel = ["reviewer", "admin"].includes(state.user.role) ? "Requests awaiting your review" : "Your pending requests";

    const consentRows = Object.keys(PURPOSES).map(key => {
      const record = latest[key];
      const status = record ? record.status : "Not set";
      return '<div class="status-line"><span>' + escapeHtml(PURPOSES[key].label) + '</span>' +
        (record ? statusPill(status) : '<span class="pill pending">Not set</span>') + '</div>';
    }).join("");

    return [
      '<div class="grid">',
      '<article class="stat"><div class="label">Purpose permissions granted</div><div class="value">' + granted + ' / 3</div><div class="hint">Based on the latest recorded choice for each purpose.</div></article>',
      '<article class="stat"><div class="label">' + escapeHtml(roleLabel) + '</div><div class="value">' + pending + '</div><div class="hint">All proposals are restricted to synthetic demo scope.</div></article>',
      '<article class="stat"><div class="label">Governance events</div><div class="value">' + state.events.length + '</div><div class="hint">Events recorded by the API for your account.</div></article>',
      '</div>',
      '<div class="section-head"><div><h2>Your data, your decisions</h2><p>Consent history and access decisions are loaded from the MINDCOMMON API.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh</button></div>',
      '<div class="two-col"><section class="panel"><h3>Consent at a glance</h3>' + consentRows +
      '<div class="panel-actions"><button class="btn" data-go="consent" type="button">Review permissions</button></div></section>',
      '<section class="panel"><h3>Community oversight</h3><p>Individual choices matter, but decisions about shared data use also require community participation, clear accountability, and fair consideration of who benefits.</p><div class="callout"><p>These account-level controls do not establish collective consent or replace independent ethics review.</p></div></section></div>'
    ].join("");
  }

  function viewConsent() {
    const latest = latestConsentMap();
    const cards = Object.keys(PURPOSES).map(key => {
      const purpose = PURPOSES[key];
      const record = latest[key];
      const granted = record && record.status === "granted";
      const status = record ? record.status : "not set";
      const action = granted ? "withdrawn" : "granted";
      const button = granted
        ? '<button type="button" class="btn danger" data-consent="' + key + '" data-status="withdrawn">Withdraw</button>'
        : '<button type="button" class="btn" data-consent="' + key + '" data-status="granted">Grant permission</button>';
      return '<div class="permission permission-card"><div class="permission-copy"><strong>' + escapeHtml(purpose.label) +
        '</strong><p>' + escapeHtml(purpose.description) + '</p><small>Latest choice: ' + escapeHtml(status) +
        (record ? ' · ' + escapeHtml(formatDate(record.createdAt)) : "") + '</small></div><div class="permission-actions">' +
        button + '</div></div>';
    }).join("");

    return '<div class="section-head"><div><h2>Purpose-specific permissions</h2><p>Each choice is saved as a new consent record. Earlier records remain in your history.</p></div></div>' +
      '<div class="panel">' + cards + '<div class="callout"><p>A real deployment must explain each purpose in accessible language, record the notice shown, and apply withdrawal to future processing wherever the permission is relied upon. This prototype records choices but is not a legally sufficient consent process.</p></div></div>';
  }

  function viewMemberRequests() {
    const rows = state.requests.map(request => {
      const reference = String(request._id || "").slice(-8);
      return '<tr><td><code>' + escapeHtml(reference) + '</code></td><td>' + escapeHtml(request.recipientName) +
        '</td><td>' + escapeHtml(request.recipientOrganisation) + '</td><td>' +
        escapeHtml(PURPOSES[request.purpose] ? PURPOSES[request.purpose].label : request.purpose) +
        '</td><td>' + statusPill(request.status) + '</td><td>' +
        escapeHtml(request.reviewNote || "Awaiting review") + '</td></tr>';
    }).join("");

    return [
      '<div class="section-head"><div><h2>Propose a data-use request</h2><p>In this demo, you are proposing a use of a synthetic record. No health information is transferred.</p></div></div>',
      '<section class="panel"><form id="request-form" class="form-grid">',
      '<div><label for="recipient-name">Recipient name</label><input id="recipient-name" name="recipientName" required minlength="2" maxlength="100" placeholder="e.g. Community Research Team"></div>',
      '<div><label for="recipient-org">Recipient organisation</label><input id="recipient-org" name="recipientOrganisation" required minlength="2" maxlength="120" placeholder="Organisation or institution"></div>',
      '<div><label for="request-purpose">Purpose</label><select id="request-purpose" name="purpose" required><option value="programme">Programme participation</option><option value="research">Research use</option><option value="ai">AI development or evaluation</option></select></div>',
      '<div><label for="request-scope">Data scope</label><input id="request-scope" value="Synthetic demonstration only" disabled><input type="hidden" name="scope" value="synthetic-demo"></div>',
      '<div class="span-2"><label for="request-rationale">Why is this use being proposed?</label><textarea id="request-rationale" name="rationale" required minlength="20" maxlength="500" rows="3" placeholder="Describe the specific purpose and expected public benefit."></textarea></div>',
      '<div class="span-2 form-footer"><p class="field-hint">A reviewer or community steward will review the proposal. Approval does not provide access to actual records.</p><button class="btn" type="submit">Submit proposal</button></div>',
      '</form></section>',
      '<div class="section-head"><div><h2>Your proposals</h2><p>Track the status and reviewer notes for each proposal.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh</button></div>',
      '<div class="table-wrap"><table><thead><tr><th>REFERENCE</th><th>RECIPIENT</th><th>ORGANISATION</th><th>PURPOSE</th><th>STATUS</th><th>REVIEW NOTE</th></tr></thead><tbody>',
      rows || '<tr><td colspan="6" class="empty">You have not submitted any proposals yet.</td></tr>',
      '</tbody></table></div>'
    ].join("");
  }

  function viewReviewerRequests() {
    const pending = state.requests.filter(request => request.status === "pending");
    const reviewed = state.requests.filter(request => request.status !== "pending");

    function reviewCard(request) {
      const member = request.submittedBy || {};
      const memberId = member._id || member;
      const own = String(memberId) === String(state.user.id);
      const identity = member && member.name
        ? escapeHtml(member.name) + (member.email ? " (" + escapeHtml(member.email) + ")" : "")
        : "Member";
      let actionMarkup = "";

      if (request.status === "pending" && !own) {
        actionMarkup = '<form class="review-form" data-review-id="' + escapeHtml(request._id) + '">' +
          '<label for="review-note-' + escapeHtml(request._id) + '">Decision note</label>' +
          '<textarea id="review-note-' + escapeHtml(request._id) + '" name="reviewNote" minlength="10" maxlength="500" required rows="2" placeholder="Explain the governance reason for your decision."></textarea>' +
          '<div class="actions"><button class="btn" type="submit" name="decision" value="approved">Approve proposal</button><button class="btn danger" type="submit" name="decision" value="rejected">Reject proposal</button></div></form>';
      } else {
        const note = request.reviewNote || (own ? "Self-review is not permitted." : "No note recorded.");
        actionMarkup = '<div class="review-note"><strong>' + (own && request.status === "pending" ? "Your own request" : "Review note") + '</strong><p>' + escapeHtml(note) + '</p></div>';
      }

      return '<article class="review-card"><div class="review-head"><div><span class="eyebrow">ACCESS PROPOSAL</span><h3>' +
        escapeHtml(request.recipientName) + ' · ' + escapeHtml(request.recipientOrganisation) +
        '</h3><p>Submitted by ' + identity + '</p></div>' + statusPill(request.status) + '</div>' +
        '<div class="review-meta"><span><strong>Purpose</strong>' + escapeHtml(PURPOSES[request.purpose] ? PURPOSES[request.purpose].label : request.purpose) +
        '</span><span><strong>Scope</strong>Synthetic demo only</span><span><strong>Submitted</strong>' + escapeHtml(formatDate(request.createdAt)) +
        '</span></div><p class="review-rationale">' + escapeHtml(request.rationale) + '</p>' + actionMarkup + '</article>';
    }

    return '<div class="section-head"><div><h2>Reviewer queue</h2><p>Review purpose, scope, consent status and rationale. Decisions apply only to synthetic demo requests.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh queue</button></div>' +
      (pending.length ? pending.map(reviewCard).join("") : '<div class="panel empty-panel">There are no requests awaiting review.</div>') +
      (reviewed.length ? '<div class="section-head"><div><h2>Previously reviewed</h2><p>Decision history available to this reviewer account.</p></div></div>' + reviewed.map(reviewCard).join("") : "");
  }

  function viewRequests() {
    return ["reviewer", "admin"].includes(state.user.role) ? viewReviewerRequests() : viewMemberRequests();
  }

  function viewAudit() {
    const rows = state.events.map(event => {
      const actor = event.actorId && typeof event.actorId === "object" ? event.actorId.name : "Account event";
      const detail = event.details && Object.keys(event.details).length ? JSON.stringify(event.details) : "—";
      return '<tr><td>' + escapeHtml(formatDate(event.createdAt)) + '</td><td>' + escapeHtml(actor || "Account event") +
        '</td><td>' + escapeHtml(event.action) + '</td><td>' + escapeHtml(event.resourceType) + ' ' + escapeHtml(detail) + '</td></tr>';
    }).join("");

    return '<div class="section-head"><div><h2>Audit trail</h2><p>Server-recorded governance events performed by or concerning your account.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh</button></div>' +
      '<div class="table-wrap"><table><thead><tr><th>TIME</th><th>ACTOR</th><th>EVENT</th><th>DETAILS</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="empty">No audit events are available for this account.</td></tr>') +
      '</tbody></table></div><div class="callout"><p>Events are stored by the API and are append-only through application routes. This does not make database records cryptographically immutable or prevent privileged infrastructure administrators from changing them.</p></div>';
  }

  function viewCommunity() {
    const categoryLabels = {
      "data-use": "Data use and sharing",
      consent: "Consent and participant choice",
      "community-representation": "Community representation",
      "benefit-sharing": "Benefit-sharing",
      transparency: "Transparency and accountability",
      safeguarding: "Safeguarding and complaints",
      other: "Other governance issue"
    };
    const stanceLabels = {
      support: "Support",
      concern: "Concern",
      question: "Question",
      suggestion: "Suggestion"
    };

    const cards = state.governanceProposals.map(proposal => {
      const counts = proposal.responseSummary || {};
      const myResponse = proposal.myResponse;
      const moderationHistory = Array.isArray(proposal.moderationHistory) ? proposal.moderationHistory : [];
      const summary = ["support", "concern", "question", "suggestion"].map(key =>
        '<span class="feedback-count"><strong>' + Number(counts[key] || 0) + '</strong> ' + stanceLabels[key] + '</span>'
      ).join("");
      const responseForm = proposal.status === "open"
        ? '<form class="governance-response-form" data-governance-response="' + escapeHtml(proposal.id) + '">' +
          '<div class="response-form-heading"><strong>' + (myResponse ? "Update your feedback" : "Add your perspective") + '</strong><span class="field-hint">One current response per account</span></div>' +
          '<label for="stance-' + escapeHtml(proposal.id) + '">Your response</label><select id="stance-' + escapeHtml(proposal.id) + '" name="stance" required>' +
          Object.keys(stanceLabels).map(key => '<option value="' + key + '"' + (myResponse && myResponse.stance === key ? " selected" : "") + '>' + stanceLabels[key] + '</option>').join("") +
          '</select><label for="comment-' + escapeHtml(proposal.id) + '">Your comment</label><textarea id="comment-' + escapeHtml(proposal.id) + '" name="comment" rows="3" minlength="10" maxlength="800" required placeholder="Share a specific concern, question, or suggestion. Do not include personal or health information.">' +
          escapeHtml(myResponse ? myResponse.comment : "") + '</textarea><button class="btn" type="submit">' +
          (myResponse ? "Update feedback" : "Submit feedback") + '</button></form>'
        : '<div class="closed-discussion">This discussion is closed. New feedback is no longer accepted.</div>';

      const moderationForm = ["reviewer", "admin"].includes(state.user.role)
        ? '<form class="governance-moderation-form" data-governance-moderation="' + escapeHtml(proposal.id) + '" data-next-status="' + (proposal.status === "open" ? "closed" : "open") + '">' +
          '<label for="moderation-note-' + escapeHtml(proposal.id) + '">' + (proposal.status === "open" ? "Closure summary / next steps" : "Reason for reopening") + '</label>' +
          '<textarea id="moderation-note-' + escapeHtml(proposal.id) + '" name="note" rows="2" minlength="20" maxlength="600" required placeholder="Record why this governance status is changing."></textarea>' +
          '<button class="btn secondary" type="submit">' + (proposal.status === "open" ? "Close discussion" : "Reopen discussion") + '</button></form>'
        : "";

      const moderationNotes = moderationHistory.length
        ? '<div class="moderation-history"><strong>Moderation history</strong>' + moderationHistory.map(entry =>
            '<p><span class="pill ' + (entry.status === "closed" ? "revoked" : "approved") + '">' + escapeHtml(entry.status) +
            '</span> ' + escapeHtml(formatDate(entry.createdAt)) + ' — ' + escapeHtml(entry.note) + '</p>'
          ).join("") + '</div>'
        : "";

      const moderatorFeedback = Array.isArray(proposal.moderatedFeedback) && ["reviewer", "admin"].includes(state.user.role)
        ? '<details class="moderator-feedback"><summary>Private reviewer view: individual anonymous feedback (' + proposal.moderatedFeedback.length + ')</summary>' +
          (proposal.moderatedFeedback.length
            ? proposal.moderatedFeedback.map(item => '<article class="anonymous-feedback"><span class="pill">' + escapeHtml(stanceLabels[item.stance] || item.stance) +
              '</span><p>' + escapeHtml(item.comment) + '</p><small>' + escapeHtml(formatDate(item.createdAt)) + '</small></article>').join("")
            : '<p class="field-hint">No written feedback has been submitted yet.</p>') + '</details>'
        : "";

      return '<article class="governance-card"><div class="governance-card-head"><div><span class="eyebrow">' +
        escapeHtml(categoryLabels[proposal.category] || proposal.category) + '</span><h3>' + escapeHtml(proposal.title) +
        '</h3><small>Raised ' + escapeHtml(formatDate(proposal.createdAt)) + (proposal.createdByMe ? ' · You raised this' : '') +
        '</small></div>' + statusPill(proposal.status) + '</div><p class="governance-description">' + escapeHtml(proposal.description) +
        '</p><div class="feedback-summary"><strong>Community feedback summary</strong><div class="feedback-counts">' + summary +
        '<span class="feedback-total">' + Number(counts.total || 0) + ' responses</span></div></div>' +
        (myResponse ? '<p class="your-feedback-note">Your current response: <strong>' + escapeHtml(stanceLabels[myResponse.stance] || myResponse.stance) +
          '</strong> · Updated ' + escapeHtml(formatDate(myResponse.updatedAt)) + '</p>' : '') +
        responseForm + moderationNotes + moderationForm + moderatorFeedback + '</article>';
    }).join("");

    return '<div class="governance-disclaimer"><strong>Participation is not a vote or consent.</strong><p>These responses record perspectives for deliberation. Counts are descriptive only: they do not establish community-wide agreement, participant consent, research approval, or authorisation to use data. Do not post personal, identifying, or health information.</p></div>' +
      '<div class="section-head"><div><h2>Raise a governance proposal</h2><p>Suggest a policy question or community safeguard for structured discussion.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh discussions</button></div>' +
      '<section class="panel"><form id="governance-proposal-form" class="form-grid">' +
      '<div class="span-2"><label for="proposal-title">Proposal title</label><input id="proposal-title" name="title" minlength="10" maxlength="120" required placeholder="A clear, specific governance question"></div>' +
      '<div><label for="proposal-category">Topic</label><select id="proposal-category" name="category" required>' +
      Object.keys(categoryLabels).map(key => '<option value="' + key + '">' + categoryLabels[key] + '</option>').join("") +
      '</select></div><div><label>Discussion status</label><input value="Open for community feedback" disabled></div>' +
      '<div class="span-2"><label for="proposal-description">What should the community consider?</label><textarea id="proposal-description" name="description" rows="4" minlength="40" maxlength="2000" required placeholder="Describe the question, why it matters, and what decision or safeguard needs discussion. Do not include personal or health information."></textarea></div>' +
      '<div class="span-2 form-footer"><p class="field-hint">Your proposal will be visible to signed-in MINDCOMMON users. Avoid naming individuals or sharing private case details.</p><button class="btn" type="submit">Publish proposal</button></div>' +
      '</form></section>' +
      '<div class="section-head"><div><h2>Community discussions</h2><p>' + state.governanceProposals.length + ' proposal(s) currently recorded. Members see response totals and their own feedback; individual comments are visible only to reviewers and admins.</p></div></div>' +
      (cards || '<div class="panel empty-panel">No community proposals yet. Start the first discussion using the form above.</div>');
  }

  function viewUsers() {
    const rows = state.adminUsers.map(user => {
      const isSelf = String(user.id) === String(state.user.id);
      const resetAllowed = user.role !== "admin" && !isSelf;
      return '<tr><td>' + escapeHtml(user.name) + '</td><td>' + escapeHtml(user.email) +
        '</td><td>' + escapeHtml(user.role) + '</td><td>' + escapeHtml(formatDate(user.createdAt)) +
        '</td><td>' + (user.mustChangePassword ? '<span class="pill pending">Change required</span>' : '<span class="pill approved">Active</span>') +
        '</td><td>' + (resetAllowed
          ? '<button class="btn danger" type="button" data-reset-user="' + escapeHtml(user.id) + '">Reset password</button>'
          : '<span class="field-hint">' + (isSelf ? "Your account" : "Admin recovery restricted") + '</span>') +
        '</td></tr>';
    }).join("");

    const credential = state.resetCredential
      ? '<section class="panel reset-credential"><h3>Temporary password — shown once</h3><p>' + escapeHtml(state.resetCredential.notice) + '</p>' +
        '<div class="temporary-password"><label for="temporary-password">Temporary password for ' + escapeHtml(state.resetCredential.email) + '</label>' +
        '<input id="temporary-password" value="' + escapeHtml(state.resetCredential.password) + '" readonly>' +
        '<button type="button" class="btn secondary" data-copy-reset>Copy password</button></div>' +
        '<p class="field-hint">Send this temporary password to the account holder through a verified private channel. It is not emailed automatically and will not be displayed again after you leave or refresh this page.</p>' +
        '<button type="button" class="btn secondary" data-clear-reset>Dismiss temporary password</button></section>'
      : "";

    return credential +
      '<div class="section-head"><div><h2>Registered accounts</h2><p>Admin-only directory. Passwords and password hashes are never shown.</p></div><button type="button" class="btn secondary" data-action="refresh-users">Refresh</button></div>' +
      '<section class="panel"><form id="users-search-form" class="search-form"><div><label for="users-search">Search by name or email</label><input id="users-search" name="q" maxlength="80" value="' + escapeHtml(state.adminSearch) + '" placeholder="Enter a name or email"></div><button class="btn" type="submit">Search users</button></form></section>' +
      '<div class="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>REGISTERED</th><th>ACCOUNT STATUS</th><th>ACTION</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty">No registered accounts match this search.</td></tr>') +
      '</tbody></table></div>' +
      '<div class="pagination"><span>Showing ' + state.adminUsers.length + ' of ' + state.adminPagination.total + ' accounts · Page ' + state.adminPagination.page + ' of ' + state.adminPagination.pages + '</span>' +
      '<div class="actions"><button class="btn secondary" type="button" data-users-page="' + Math.max(1, state.adminPagination.page - 1) + '"' + (state.adminPagination.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
      '<button class="btn secondary" type="button" data-users-page="' + Math.min(state.adminPagination.pages, state.adminPagination.page + 1) + '"' + (state.adminPagination.page >= state.adminPagination.pages ? ' disabled' : '') + '>Next</button></div></div>' +
      '<div class="callout"><p>Administrative resets invalidate the account’s existing sessions, issue a temporary password once to the administrator, and require the user to choose a new password at their next sign-in. Self-service email reset is not configured because no email delivery provider is connected yet.</p></div>';
  }

  function viewChangePassword() {
    return '<section class="auth-card password-change-card"><span class="eyebrow">ACCOUNT SECURITY</span><h2>Choose a new password</h2>' +
      '<p class="auth-intro">An administrator reset your password. Set a new private password before using MINDCOMMON.</p>' +
      '<div class="auth-warning"><strong>Required action</strong><p>Your temporary password should not be reused. Choose a new password of at least 12 characters.</p></div>' +
      '<form id="password-change-form"><label for="current-password">Temporary or current password</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required>' +
      '<label for="new-password">New password</label><input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>' +
      '<label for="confirm-password">Confirm new password</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>' +
      '<p class="field-hint">Use a unique password that you do not use for another account.</p><button class="btn auth-submit" type="submit">Save new password</button></form></section>';
  }

  const views = {
    overview: { title: "Overview", render: viewOverview },
    consent: { title: "My consent", render: viewConsent },
    requests: { title: "Access requests", render: viewRequests },
    audit: { title: "Audit trail", render: viewAudit },
    community: { title: "Community governance", render: viewCommunity },
    users: { title: "User management", render: viewUsers },
    "change-password": { title: "Change password", render: viewChangePassword }
  };

  function render() {
    if (!state.user) return showAuth();
    if (state.user.mustChangePassword) state.view = "change-password";
    else if (state.view === "change-password") state.view = "overview";
    if (state.view === "users" && state.user.role !== "admin") state.view = "overview";
    if (!views[state.view]) state.view = "overview";

    $("#app-shell").hidden = false;
    $("#auth-shell").hidden = true;
    $("#page-title").textContent = views[state.view].title;
    $$(".nav-item").forEach(button => {
      const adminOnly = button.dataset.role === "admin";
      button.hidden = state.user.mustChangePassword || (adminOnly && state.user.role !== "admin");
      button.classList.toggle("active", button.dataset.view === state.view);
    });
    $("#view").innerHTML = views[state.view].render();
    showAppHeader();
  }

  function handleApiError(error) {
    if (error.status === 401) {
      state.user = null;
      state.consents = [];
      state.requests = [];
      state.events = [];
      state.adminUsers = [];
      state.resetCredential = null;
      state.authMode = "login";
      showAuth();
      flash(error.message, "error");
      return;
    }
    flash(error.message || "Something went wrong. Please try again.", "error");
  }

  async function submitAuth(form) {
    const mode = form.dataset.mode;
    const values = new FormData(form);
    const body = mode === "register"
      ? { name: values.get("name"), email: values.get("email"), password: values.get("password") }
      : { email: values.get("email"), password: values.get("password") };

    setBusy(form, true);
    try {
      const response = await api("/auth/" + mode, { method: "POST", body });
      state.user = response.user;
      state.view = state.user.mustChangePassword ? "change-password" : "overview";
      if (!state.user.mustChangePassword) await loadData();
      showApp();
      flash(state.user.mustChangePassword
        ? "Please choose a new password to continue."
        : (mode === "register" ? "Your demo account has been created." : "You are signed in."));
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitRequest(form) {
    const values = new FormData(form);
    const body = {
      recipientName: values.get("recipientName"),
      recipientOrganisation: values.get("recipientOrganisation"),
      purpose: values.get("purpose"),
      scope: "synthetic-demo",
      rationale: values.get("rationale")
    };
    setBusy(form, true);
    try {
      await api("/access-requests", { method: "POST", body });
      await loadData();
      render();
      flash("Your synthetic-data use proposal has been submitted.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitGovernanceProposal(form) {
    const values = new FormData(form);
    const body = {
      title: values.get("title"),
      category: values.get("category"),
      description: values.get("description")
    };
    setBusy(form, true);
    try {
      await api("/governance/proposals", { method: "POST", body });
      await loadData();
      state.view = "community";
      render();
      flash("Your governance proposal is open for community feedback.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitGovernanceResponse(form) {
    const values = new FormData(form);
    const proposalId = form.dataset.governanceResponse;
    const body = {
      stance: values.get("stance"),
      comment: values.get("comment")
    };
    setBusy(form, true);
    try {
      await api("/governance/proposals/" + encodeURIComponent(proposalId) + "/responses", {
        method: "POST",
        body
      });
      await loadData();
      render();
      flash("Your feedback has been saved. You may revise it while the discussion remains open.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitGovernanceModeration(form) {
    const proposalId = form.dataset.governanceModeration;
    const body = {
      status: form.dataset.nextStatus,
      note: new FormData(form).get("note")
    };
    setBusy(form, true);
    try {
      await api("/governance/proposals/" + encodeURIComponent(proposalId) + "/moderate", {
        method: "POST",
        body
      });
      await loadData();
      render();
      flash(body.status === "closed" ? "The discussion has been closed." : "The discussion has been reopened.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitReview(form, submitter) {
    const status = submitter && submitter.value;
    const reviewNote = new FormData(form).get("reviewNote");
    if (!["approved", "rejected"].includes(status)) {
      flash("Choose approve or reject to record a decision.", "error");
      return;
    }
    setBusy(form, true);
    try {
      await api("/access-requests/" + encodeURIComponent(form.dataset.reviewId) + "/review", {
        method: "POST",
        body: { status, reviewNote }
      });
      await loadData();
      render();
      flash("The proposal was " + status + ".");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function changeConsent(purpose, status, button) {
    // Prevent double-clicks or overlapping grant/withdraw requests for the same purpose.
    if (state.pendingConsents.has(purpose)) return;
    state.pendingConsents.add(purpose);
    if (button) button.disabled = true;

    try {
      await api("/consents", {
        method: "POST",
        body: { purpose, status, noticeVersion: "mindcommon-demo-v0.3" }
      });
      await loadData();
      render();
      flash(PURPOSES[purpose].label + ": " + (status === "granted" ? "permission recorded." : "withdrawal recorded."));
    } catch (error) {
      handleApiError(error);
    } finally {
      state.pendingConsents.delete(purpose);
      if (button && button.isConnected) button.disabled = false;
    }
  }

  async function refreshData() {
    try {
      await loadData();
      render();
      flash("Information refreshed from the API.");
    } catch (error) {
      handleApiError(error);
    }
  }

  async function loadAdminUsers(page) {
    const currentPage = page || 1;
    const query = new URLSearchParams({
      page: String(currentPage),
      limit: String(state.adminPagination.limit || 25),
      q: state.adminSearch
    });
    const response = await api("/admin/users?" + query.toString());
    state.adminUsers = Array.isArray(response.users) ? response.users : [];
    state.adminPagination = response.pagination || state.adminPagination;
  }

  async function resetAccountPassword(userId) {
    if (!window.confirm("Reset this account's password? Existing sessions will be signed out and the user must set a new password.")) return;
    try {
      const response = await api("/admin/users/" + encodeURIComponent(userId) + "/reset-password", { method: "POST" });
      state.resetCredential = {
        email: response.user.email,
        password: response.temporaryPassword,
        notice: response.notice
      };
      await loadAdminUsers(state.adminPagination.page);
      render();
      flash("Temporary password generated. Copy it now and deliver it privately to the user.");
    } catch (error) {
      handleApiError(error);
    }
  }

  async function submitPasswordChange(form) {
    const values = new FormData(form);
    const currentPassword = values.get("currentPassword");
    const newPassword = values.get("newPassword");
    const confirmPassword = values.get("confirmPassword");
    if (newPassword !== confirmPassword) {
      flash("The new password and confirmation do not match.", "error");
      return;
    }
    if (newPassword.length < 12) {
      flash("The new password must contain at least 12 characters.", "error");
      return;
    }

    setBusy(form, true);
    try {
      const response = await api("/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword }
      });
      state.user = response.user;
      state.view = "overview";
      await loadData();
      showApp();
      flash("Your password has been changed successfully.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function signOut() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (error) {
      // Clear the current browser view even if the API cannot be reached.
    }
    state.user = null;
    state.consents = [];
    state.requests = [];
    state.events = [];
    state.adminUsers = [];
    state.resetCredential = null;
    state.view = "overview";
    state.authMode = "login";
    showAuth();
    flash("You have been signed out.");
  }

  document.addEventListener("click", async event => {
    const modeButton = event.target.closest("[data-auth-mode]");
    if (modeButton) {
      state.authMode = modeButton.dataset.authMode;
      renderAuth();
      return;
    }

    const nav = event.target.closest("[data-view]");
    if (nav && state.user) {
      if (nav.dataset.view !== "users") state.resetCredential = null;
      if (nav.dataset.view === "users" && state.user.role === "admin") {
        try {
          state.view = "users";
          await loadAdminUsers(1);
          render();
        } catch (error) {
          handleApiError(error);
        }
      } else {
        state.view = nav.dataset.view;
        render();
      }
      return;
    }

    const go = event.target.closest("[data-go]");
    if (go && state.user) {
      state.view = go.dataset.go;
      render();
      return;
    }

    const consent = event.target.closest("[data-consent]");
    if (consent && state.user) {
      await changeConsent(consent.dataset.consent, consent.dataset.status, consent);
      return;
    }

    const resetButton = event.target.closest("[data-reset-user]");
    if (resetButton && state.user?.role === "admin") {
      await resetAccountPassword(resetButton.dataset.resetUser);
      return;
    }

    const pageButton = event.target.closest("[data-users-page]");
    if (pageButton && state.user?.role === "admin") {
      try {
        await loadAdminUsers(Number(pageButton.dataset.usersPage));
        render();
      } catch (error) {
        handleApiError(error);
      }
      return;
    }

    const clearReset = event.target.closest("[data-clear-reset]");
    if (clearReset) {
      state.resetCredential = null;
      render();
      return;
    }

    const copyReset = event.target.closest("[data-copy-reset]");
    if (copyReset && state.resetCredential) {
      try {
        await navigator.clipboard.writeText(state.resetCredential.password);
        flash("Temporary password copied. Deliver it to the user privately.");
      } catch (error) {
        const field = $("#temporary-password");
        if (field) {
          field.focus();
          field.select();
        }
        flash("Select the temporary password field and copy it manually.", "error");
      }
      return;
    }

    const action = event.target.closest("[data-action]");
    if (action && action.dataset.action === "refresh-users" && state.user?.role === "admin") {
      try {
        await loadAdminUsers(state.adminPagination.page);
        render();
        flash("Registered accounts refreshed.");
      } catch (error) {
        handleApiError(error);
      }
      return;
    }
    if (action && action.dataset.action === "refresh") await refreshData();
  });

  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();

    if (form.id === "auth-form") await submitAuth(form);
    else if (form.id === "request-form") await submitRequest(form);
    else if (form.id === "governance-proposal-form") await submitGovernanceProposal(form);
    else if (form.matches("[data-governance-response]")) await submitGovernanceResponse(form);
    else if (form.matches("[data-governance-moderation]")) await submitGovernanceModeration(form);
    else if (form.id === "password-change-form") await submitPasswordChange(form);
    else if (form.id === "users-search-form" && state.user?.role === "admin") {
      state.adminSearch = String(new FormData(form).get("q") || "").trim();
      try {
        await loadAdminUsers(1);
        render();
      } catch (error) {
        handleApiError(error);
      }
    } else if (form.matches("[data-review-id]")) await submitReview(form, event.submitter);
  });

  $("#signout-button").addEventListener("click", signOut);

  async function initialise() {
    try {
      await api("/health");
    } catch (error) {
      showAuth();
      flash(error.message, "error");
      return;
    }

    try {
      const response = await api("/auth/me");
      state.user = response.user;
      if (!state.user.mustChangePassword) await loadData();
      state.view = state.user.mustChangePassword ? "change-password" : "overview";
      showApp();
    } catch (error) {
      showAuth();
      if (error.status !== 401) flash(error.message, "error");
    }
  }

  initialise();
})();
