/* UI: public site, staff console, management dashboard. */

let state = loadState();
const app = document.getElementById('app');

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = t => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtDay = t => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;
function ago(t) {
  const d = Date.now() - t;
  if (d < HOUR) return `${Math.max(1, Math.round(d / 60000))} min ago`;
  if (d < DAY) return `${Math.round(d / HOUR)} h ago`;
  return `${Math.round(d / DAY)} d ago`;
}
function durH(ms) {
  const h = ms / HOUR;
  return h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} d`;
}
const sevBadge = s => `<span class="badge sev-${s}">${RULES[s].label}</span>`;
const statusBadge = s => `<span class="badge status-${s}">${STATUSES[s]}</span>`;
function median(arr) {
  if (!arr.length) return null;
  const a = [...arr].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function persist() { saveState(state); }
function getCase(id) { return state.cases.find(c => c.id === id); }

/* overdue checks */
function overdueEscalations(c) {
  const rule = RULES[c.severity];
  return c.escalations.filter(e => !e.ackAt && Date.now() - e.at > rule.ackH * HOUR);
}
function takedownOverdue(c) {
  return c.contentReported && !c.contentRemovedAt && Date.now() - c.createdAt > TAKEDOWN_H * HOUR;
}
function mohOverdue(c) {
  return c.mohRequired && !c.mohReportedAt && Date.now() - c.createdAt > RULES[c.severity].mohH * HOUR;
}
function responseOverdue(c) {
  return !c.firstResponseAt && Date.now() - c.createdAt > RULES[c.severity].responseH * HOUR;
}

/* cluster alerts: same host reported many times, or many critical cases */
function clusterAlerts() {
  const since = Date.now() - CLUSTER.windowDays * DAY;
  const recent = state.cases.filter(c => c.createdAt >= since);
  const byHost = {};
  recent.forEach(c => { if (c.hostName) (byHost[c.hostName] = byHost[c.hostName] || []).push(c); });
  const alerts = [];
  Object.entries(byHost).forEach(([host, list]) => {
    if (list.length >= CLUSTER.hostReports) {
      const type = list[0].hostType;
      alerts.push({
        kind: 'host',
        level: list.some(c => c.severity === 'critical') ? 'critical' : 'high',
        title: `${host} reported ${list.length} times in ${CLUSTER.windowDays} days`,
        detail: `${HOST_TYPES[type] || 'Unknown'} · ${list.filter(c => c.severity === 'critical').length} critical case(s). Notify Lotus Reach + platform to suspend host.`,
      });
    }
  });
  const crit = recent.filter(c => c.severity === 'critical').length;
  if (crit >= CLUSTER.criticalSignal) {
    alerts.unshift({
      kind: 'signal',
      level: 'critical',
      title: `Safety signal: ${crit} critical cases in ${CLUSTER.windowDays} days`,
      detail: 'Automatic alert to Country Manager and Amsterdam HQ. Board-level review required.',
    });
  }
  return alerts;
}

/* ---------- router ---------- */
function route() {
  const h = location.hash || '#/';
  document.querySelectorAll('.main-nav a').forEach(a => a.classList.remove('active'));
  if (h.startsWith('#/staff')) { setActive('staff'); renderStaff(); }
  else if (h.startsWith('#/dashboard')) { setActive('dashboard'); renderDashboard(); }
  else { setActive('public'); renderPublic(h); }
  window.scrollTo(0, 0);
  if (h === '#/report') setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 30);
  if (h === '#/fund') setTimeout(() => document.getElementById('fund')?.scrollIntoView({ behavior: 'smooth' }), 30);
}
function setActive(r) { document.querySelector(`.main-nav a[data-route="${r}"]`)?.classList.add('active'); }
window.addEventListener('hashchange', route);
// clicking a link to the hash we are already on (e.g. "Report online" twice) should still scroll
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
});

/* ======================================================================
   PUBLIC SITE
   ====================================================================== */
function renderPublic() {
  app.innerHTML = `
  <section class="hero">
    <div>
      <p class="eyebrow">Free · Confidential · 24/7</p>
      <h1>Worried about GlucoCare or something you saw in a livestream?</h1>
      <p class="lead">Talk to a trained health adviser. We will help you, connect you with medical care if needed, and act on misleading promotions.</p>
      <div class="hotline-box">
        <span class="hotline-label">Call the Patient Safety Line</span>
        <a class="hotline-number" href="tel:18000000">1800 0000</a>
        <span class="hotline-note">Free from any phone in Vietnam · Vietnamese &amp; English · <em>demo number</em></span>
      </div>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#/report">Report online</a>
        <a class="btn btn-ghost" href="#/fund">Patient Support Fund</a>
      </div>
    </div>
    <aside class="safety-card">
      <h2>Important safety information</h2>
      <p><strong>GlucoCare is a nutrition product (a food). It is not a medicine and cannot treat diabetes.</strong></p>
      <ul>
        <li>Do <strong>not</strong> stop or reduce your diabetes medicine.</li>
        <li>If you already stopped, talk to your doctor today.</li>
        <li>Claims such as “replaces the pills” or “repairs the pancreas” are false.</li>
      </ul>
      <div class="emergency">
        <strong>Emergency?</strong> Very high blood sugar, confusion, vomiting or fainting:
        <span>call <a href="tel:115">115</a> or go to the nearest hospital now.</span>
      </div>
    </aside>
  </section>

  <section class="cards-3">
    <a class="option-card" href="#/report" data-type="health">
      <span class="option-icon">1</span>
      <h3>Report a health problem</h3>
      <p>You or a family member changed diabetes medicine after a GlucoCare promotion, or feel unwell.</p>
    </a>
    <a class="option-card" href="#/report" data-type="content">
      <span class="option-icon">2</span>
      <h3>Report a misleading livestream</h3>
      <p>A seller said GlucoCare treats diabetes, dressed as a doctor, or pressured viewers to buy.</p>
    </a>
    <a class="option-card" href="#/fund">
      <span class="option-icon">3</span>
      <h3>Get support</h3>
      <p>Help with medical costs and follow-up care through the Patient Support Fund.</p>
    </a>
  </section>

  <section id="how" class="how">
    <h2>What happens after you contact us</h2>
    <ol class="steps">
      <li><strong>We listen</strong><span>A trained adviser records your report (phone or online).</span></li>
      <li><strong>We assess the risk</strong><span>Serious cases are flagged automatically, not left to one person’s judgement.</span></li>
      <li><strong>The right people are told</strong><span>Serious cases go straight to Medical Affairs and senior management within 1 hour.</span></li>
      <li><strong>We follow up</strong><span>A medical adviser calls you back. Misleading videos are removed within 72 hours.</span></li>
    </ol>
  </section>

  <section id="report" class="panel">
    <h2>Report online</h2>
    <p class="muted">Fields marked * are required. Your information is confidential and used only to help you and to report safety issues to the health authorities.</p>
    ${reportForm()}
  </section>

  <section id="fund" class="panel fund">
    <div class="fund-head">
      <h2>Patient Support Fund</h2>
      <span class="tag">Proposed for this case study</span>
    </div>
    <div class="fund-grid">
      <div>
        <h3>Who can apply</h3>
        <p>People who stopped or reduced their diabetes medicine after seeing a GlucoCare promotion and had a health problem as a result. It does not matter whether the seller had a contract with Aurelle.</p>
        <h3>What it covers</h3>
        <ul>
          <li>Hospital and emergency treatment costs</li>
          <li>Follow-up doctor visits and blood sugar tests</li>
          <li>Glucose testing supplies for 3 months</li>
          <li>Transport to hospital for follow-up visits</li>
        </ul>
      </div>
      <div>
        <h3>What to send</h3>
        <ul>
          <li>Hospital discharge paper or receipts</li>
          <li>Any proof of the livestream (screenshot, link, host name) – if you have it</li>
          <li>Proof of purchase – <em>if you have it</em>. No receipt? You can still apply.</li>
        </ul>
        <h3>How long it takes</h3>
        <ol class="timeline">
          <li><strong>Day 0</strong> Submit by phone or online</li>
          <li><strong>Within 2 working days</strong> A case manager contacts you</li>
          <li><strong>Within 15 working days</strong> Independent medical review and decision</li>
          <li><strong>Within 5 working days after approval</strong> Payment</li>
        </ol>
      </div>
    </div>
    <p class="muted small">Applying does not stop you from making a complaint to the authorities or taking legal action.</p>
  </section>

  <section class="panel faq">
    <h2>Questions</h2>
    <details><summary>Is GlucoCare dangerous?</summary><p>GlucoCare is a food product. The danger comes from stopping diabetes medicine because of false claims. Please keep taking the medicine your doctor prescribed.</p></details>
    <details><summary>The seller was not from Aurelle. Can I still report?</summary><p>Yes. We want every report, including from affiliates and sellers with no contract with Aurelle.</p></details>
    <details><summary>Will my information be shared?</summary><p>Only with the medical team handling your case and, for serious cases, with the Ministry of Health as required. We do not use it for marketing.</p></details>
  </section>`;

  bindReportForm();
}

function reportForm() {
  const cb = (name, obj) => Object.entries(obj).map(([k, v]) =>
    `<label class="check"><input type="checkbox" name="${name}" value="${k}"> ${esc(v)}</label>`).join('');
  return `
  <form id="reportForm" class="form" novalidate>
    <fieldset>
      <legend>1. About you</legend>
      <div class="grid-2">
        <label>I am *
          <select name="reporterType" required>
            ${Object.entries(REPORTER_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </label>
        <label>I want to report *
          <select name="type" id="typeSelect">
            <option value="health">A health problem (me or someone I care for)</option>
            <option value="content">A misleading livestream / advert only</option>
          </select>
        </label>
      </div>
    </fieldset>

    <fieldset id="healthFields">
      <legend>2. The patient</legend>
      <div class="grid-3">
        <label>Patient age<input type="number" name="age" min="1" max="120"></label>
        <label>Takes diabetes medicine?
          <select name="takesMedicine"><option value="yes">Yes</option><option value="no">No</option><option value="unsure">Not sure</option></select>
        </label>
        <label>After seeing a GlucoCare promotion, the medicine was… *
          <select name="medChange">
            <option value="no">Not changed</option>
            <option value="reduced">Reduced</option>
            <option value="stopped">Stopped</option>
            <option value="unsure">Not sure</option>
          </select>
        </label>
      </div>
      <div class="field-group">
        <span class="group-label">Symptoms now (tick all that apply)</span>
        <div class="checks">${cb('symptoms', SYMPTOMS)}</div>
      </div>
      <label>Hospital care
        <select name="hospital">
          <option value="no">Not in hospital</option>
          <option value="admitted">Admitted to hospital</option>
          <option value="icu">In intensive care (ICU)</option>
        </select>
      </label>
    </fieldset>

    <fieldset>
      <legend id="promoLegend">3. The promotion you saw</legend>
      <div class="grid-3">
        <label>Platform
          <select name="platform"><option>TikTok Shop</option><option>Shopee Live</option><option>Facebook Live</option><option>Pharmacy / in store</option><option>Other</option></select>
        </label>
        <label>Seller / host name<input name="hostName" placeholder="e.g. @seller.name"></label>
        <label>Link (if you have it)<input name="link" type="url" placeholder="https://"></label>
      </div>
      <div class="field-group">
        <span class="group-label">What did the seller say or do?</span>
        <div class="checks">${cb('claims', CLAIMS)}</div>
      </div>
    </fieldset>

    <fieldset>
      <legend>4. Tell us what happened</legend>
      <textarea name="description" rows="4" placeholder="In your own words"></textarea>
    </fieldset>

    <fieldset>
      <legend>5. How can we contact you?</legend>
      <div class="grid-3">
        <label>Your name *<input name="name" required></label>
        <label>Phone / Zalo *<input name="phone" required inputmode="tel"></label>
        <label>Province / city<input name="province"></label>
      </div>
      <label class="check consent"><input type="checkbox" name="consent" required> I agree that Aurelle may use this information to support me and to report safety issues to the health authorities. *</label>
    </fieldset>

    <p id="formError" class="form-error" hidden></p>
    <button class="btn btn-primary btn-lg" type="submit">Send report</button>
  </form>`;
}

let presetType = null;
function bindReportForm() {
  const form = document.getElementById('reportForm');
  const typeSel = document.getElementById('typeSelect');
  const health = document.getElementById('healthFields');
  const legend = document.getElementById('promoLegend');
  const sync = () => {
    const isHealth = typeSel.value === 'health';
    health.hidden = !isHealth;
    legend.textContent = isHealth ? '3. The promotion you saw' : '2. The promotion you saw';
  };
  typeSel.addEventListener('change', sync);
  document.querySelectorAll('.option-card[data-type]').forEach(a =>
    a.addEventListener('click', () => { presetType = a.dataset.type; typeSel.value = presetType; sync(); }));
  if (presetType) { typeSel.value = presetType; presetType = null; }
  sync();

  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form);
    const err = document.getElementById('formError');
    const missing = [];
    if (!fd.get('name')?.trim()) missing.push('your name');
    if (!fd.get('phone')?.trim()) missing.push('phone number');
    if (!fd.get('consent')) missing.push('consent');
    if (missing.length) {
      err.textContent = `Please add: ${missing.join(', ')}.`;
      err.hidden = false;
      return;
    }
    const isHealth = fd.get('type') === 'health';
    const input = {
      reporterType: fd.get('reporterType'),
      type: fd.get('type'),
      name: fd.get('name').trim(),
      phone: fd.get('phone').trim(),
      province: fd.get('province')?.trim() || '',
      age: isHealth ? Number(fd.get('age')) || null : null,
      takesMedicine: isHealth ? fd.get('takesMedicine') : '',
      medChange: isHealth ? fd.get('medChange') : 'no',
      symptoms: isHealth ? fd.getAll('symptoms') : [],
      hospital: isHealth ? fd.get('hospital') : 'no',
      platform: fd.get('platform'),
      hostName: fd.get('hostName')?.trim() || '',
      hostType: 'unknown',
      link: fd.get('link')?.trim() || '',
      claims: fd.getAll('claims'),
      description: fd.get('description')?.trim() || '',
      channel: 'web form',
    };
    // match a known host to show contracted vs affiliate
    const known = state.cases.find(c => c.hostName && c.hostName.toLowerCase() === input.hostName.toLowerCase());
    if (known) input.hostType = known.hostType;

    state.seq += 1;
    const c = buildCase(input, Date.now(), state.seq);
    state.cases.push(c);
    persist();
    showConfirmation(c);
  });
}

function showConfirmation(c) {
  const msgs = {
    critical: `<div class="alert alert-critical"><strong>Please get medical help now.</strong> Call <a href="tel:115">115</a> or go to the nearest hospital. Bring the medicine you were prescribed.</div>
      <p>A medical adviser will call you <strong>within 1 hour</strong>. Your report has been sent straight to our Medical Affairs team and senior management.</p>`,
    high: `<div class="alert alert-high"><strong>Please contact your doctor today</strong> before making any change to your diabetes medicine.</div>
      <p>A medical adviser will call you <strong>within 4 hours</strong>.</p>`,
    medium: `<p>Thank you. Our compliance team will review this promotion and ask for it to be removed <strong>within 72 hours</strong>. We may contact you for more details.</p>`,
    low: `<p>Thank you. A customer care adviser will contact you <strong>within 24 hours</strong>.</p>`,
  };
  app.innerHTML = `
  <section class="panel confirm">
    <p class="eyebrow">Report received</p>
    <h1>Your reference: <span class="ref">${esc(c.id)}</span></h1>
    ${msgs[c.severity]}
    <p class="muted">Keep this reference number. You can also call <a href="tel:18000000">1800 0000</a> and quote it.</p>
    <div class="hero-actions">
      <a class="btn btn-primary" href="#/">Back to home</a>
      <a class="btn btn-ghost" href="#/staff" data-open="${esc(c.id)}">See this case in the staff console →</a>
    </div>
    <p class="muted small">Demo tip: open the staff console to see how this report was triaged and escalated automatically.</p>
  </section>`;
  app.querySelector('[data-open]').addEventListener('click', () => { pendingOpen = c.id; });
  window.scrollTo(0, 0);
}

/* ======================================================================
   STAFF CONSOLE
   ====================================================================== */
let pendingOpen = null;
const filters = { severity: 'all', status: 'open', q: '' };

function renderStaff() {
  const alerts = [];
  state.cases.forEach(c => {
    if (c.status === 'resolved') return;
    const od = overdueEscalations(c);
    if (od.length) alerts.push({ level: c.severity, id: c.id, title: `${c.id}: escalation not acknowledged`, detail: `${od.map(e => e.team).join(', ')} · sent ${ago(od[0].at)}` });
    if (mohOverdue(c)) alerts.push({ level: 'critical', id: c.id, title: `${c.id}: Ministry of Health report overdue`, detail: `Due ${RULES[c.severity].mohH} h after report` });
  });
  const clusters = clusterAlerts();

  app.innerHTML = `
  <div class="page-head">
    <div>
      <p class="eyebrow">Hotline staff · Medical Affairs</p>
      <h1>Staff console</h1>
    </div>
    <button class="btn btn-ghost" id="rulesBtn" type="button">Escalation rules</button>
  </div>

  <section class="alert-zone">
    <h2>Needs action now <span class="count">${alerts.length + clusters.length}</span></h2>
    ${alerts.length + clusters.length === 0 ? '<p class="muted">Nothing overdue. Good.</p>' : ''}
    <div class="alert-list">
      ${clusters.map(a => `<div class="alert-item lvl-${a.level}"><strong>${esc(a.title)}</strong><span>${esc(a.detail)}</span></div>`).join('')}
      ${alerts.slice(0, 8).map(a => `<button class="alert-item lvl-${a.level}" data-open="${a.id}" type="button"><strong>${esc(a.title)}</strong><span>${esc(a.detail)}</span></button>`).join('')}
    </div>
  </section>

  <section class="panel">
    <div class="filters">
      <label>Severity
        <select id="fSev">
          <option value="all">All</option>
          ${Object.entries(RULES).map(([k, v]) => `<option value="${k}" ${filters.severity === k ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </label>
      <label>Status
        <select id="fStatus">
          <option value="open" ${filters.status === 'open' ? 'selected' : ''}>Open (not resolved)</option>
          <option value="all" ${filters.status === 'all' ? 'selected' : ''}>All</option>
          ${Object.entries(STATUSES).map(([k, v]) => `<option value="${k}" ${filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </label>
      <label class="grow">Search
        <input id="fQ" placeholder="Reference, name, host…" value="${esc(filters.q)}">
      </label>
    </div>
    <div class="table-wrap"><table class="cases">
      <thead><tr><th>Reference</th><th>Received</th><th>Severity</th><th>Summary</th><th>Host</th><th>Status</th><th>Flags</th></tr></thead>
      <tbody id="caseRows"></tbody>
    </table></div>
  </section>`;

  const draw = () => {
    const q = filters.q.toLowerCase();
    const rows = state.cases
      .filter(c => filters.severity === 'all' || c.severity === filters.severity)
      .filter(c => filters.status === 'all' || (filters.status === 'open' ? c.status !== 'resolved' : c.status === filters.status))
      .filter(c => !q || [c.id, c.name, c.hostName, c.province].join(' ').toLowerCase().includes(q))
      .sort((a, b) => ['critical', 'high', 'medium', 'low'].indexOf(a.severity) - ['critical', 'high', 'medium', 'low'].indexOf(b.severity) || b.createdAt - a.createdAt);
    document.getElementById('caseRows').innerHTML = rows.length ? rows.map(c => {
      const flags = [];
      if (overdueEscalations(c).length) flags.push('<span class="flag">Not acknowledged</span>');
      if (responseOverdue(c)) flags.push('<span class="flag">No response</span>');
      if (takedownOverdue(c)) flags.push('<span class="flag">Takedown &gt;72h</span>');
      if (mohOverdue(c)) flags.push('<span class="flag">MoH overdue</span>');
      const summary = c.type === 'content' ? 'Misleading promotion' :
        c.medChange === 'stopped' ? 'Stopped medicine' : c.medChange === 'reduced' ? 'Reduced medicine' : 'Enquiry';
      const hosp = c.hospital === 'icu' ? ' · ICU' : c.hospital === 'admitted' ? ' · Hospital' : '';
      return `<tr data-open="${c.id}" tabindex="0">
        <td class="mono">${c.id}</td>
        <td>${fmt(c.createdAt)}<br><small class="muted">${ago(c.createdAt)}</small></td>
        <td>${sevBadge(c.severity)}</td>
        <td>${esc(summary + hosp)}<br><small class="muted">${[c.name, c.province].filter(Boolean).map(esc).join(' · ')}</small></td>
        <td>${c.hostName ? `${esc(c.hostName)}<br><small class="muted">${HOST_TYPES[c.hostType]}</small>` : '<span class="muted">—</span>'}</td>
        <td>${statusBadge(c.status)}</td>
        <td>${flags.join(' ') || '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="muted">No cases match these filters.</td></tr>';
  };
  draw();

  document.getElementById('fSev').onchange = e => { filters.severity = e.target.value; draw(); };
  document.getElementById('fStatus').onchange = e => { filters.status = e.target.value; draw(); };
  document.getElementById('fQ').oninput = e => { filters.q = e.target.value; draw(); };
  document.getElementById('rulesBtn').onclick = showRules;
  app.addEventListener('click', openFromClick);
  app.addEventListener('keydown', openFromKey);

  if (pendingOpen) { const id = pendingOpen; pendingOpen = null; openCase(id); }
}

function openFromKey(e) { if (e.key === 'Enter') openFromClick(e); }
function openFromClick(e) {
  const el = e.target.closest('[data-open]');
  if (el && location.hash.startsWith('#/staff')) openCase(el.dataset.open);
}

function showRules() {
  openModal(`
    <h2 id="modalTitle">Escalation rules</h2>
    <p class="muted">Every report is triaged automatically. Escalation does not depend on one person deciding to pass it on. <em>Rules proposed for this case study.</em></p>
    <div class="table-wrap"><table class="rules">
      <thead><tr><th>Level</th><th>When</th><th>Who is notified</th><th>Acknowledge</th><th>Call back</th><th>Report to MoH</th></tr></thead>
      <tbody>
      ${Object.entries(RULES).map(([k, r]) => `<tr><td>${sevBadge(k)}</td><td>${esc(r.meaning)}</td><td>${r.teams.join('<br>')}</td><td>${r.ackH} h</td><td>${r.responseH} h</td><td>${r.mohH ? r.mohH + ' h' : '—'}</td></tr>`).join('')}
      </tbody>
    </table></div>
    <h3>Pattern alerts</h3>
    <ul>
      <li>Same host reported <strong>${CLUSTER.hostReports}+ times in ${CLUSTER.windowDays} days</strong> → alert to Marketing Compliance, Lotus Reach and the platform to suspend the host.</li>
      <li><strong>${CLUSTER.criticalSignal}+ critical cases in ${CLUSTER.windowDays} days</strong> → safety signal to Country Manager and Amsterdam HQ.</li>
      <li>Any misleading content must be removed within <strong>${TAKEDOWN_H} hours</strong>.</li>
      <li>Unacknowledged escalations stay on the “Needs action now” list and the management dashboard until someone takes ownership.</li>
    </ul>`);
}

function openCase(id) {
  const c = getCase(id);
  if (!c) return;
  const rule = RULES[c.severity];
  const list = (keys, dict) => keys && keys.length ? keys.map(k => `<li>${esc(dict[k] || k)}</li>`).join('') : '<li class="muted">None reported</li>';
  const mohLine = !c.mohRequired ? '<span class="muted">Not required</span>' :
    c.mohReportedAt ? `Reported ${fmt(c.mohReportedAt)} (${durH(c.mohReportedAt - c.createdAt)} after report)` :
      `<span class="${mohOverdue(c) ? 'text-danger' : ''}">Not yet reported · due ${fmt(c.createdAt + rule.mohH * HOUR)}</span>`;
  const takedown = !c.contentReported ? '<span class="muted">No content reported</span>' :
    c.contentRemovedAt ? `Removed ${fmt(c.contentRemovedAt)} (${durH(c.contentRemovedAt - c.createdAt)})` :
      `<span class="${takedownOverdue(c) ? 'text-danger' : ''}">Pending · due ${fmt(c.createdAt + TAKEDOWN_H * HOUR)}</span>`;

  openModal(`
    <div class="case-head">
      <div>
        <p class="eyebrow mono">${esc(c.id)}</p>
        <h2 id="modalTitle">${esc(c.name)} ${c.age ? `<small class="muted">· ${c.age} y</small>` : ''}</h2>
        <p class="muted">${[REPORTER_TYPES[c.reporterType], c.province, c.phone, 'via ' + c.channel].filter(Boolean).map(esc).join(' · ')}</p>
      </div>
      <div class="case-badges">${sevBadge(c.severity)} ${statusBadge(c.status)}</div>
    </div>

    <div class="case-grid">
      <div class="case-block">
        <h3>Health</h3>
        <dl>
          <dt>Medicine</dt><dd>${c.type === 'content' ? '—' : esc({ no: 'Not changed', reduced: 'Reduced', stopped: 'Stopped', unsure: 'Not sure' }[c.medChange])}</dd>
          <dt>Hospital</dt><dd>${esc({ no: 'No', admitted: 'Admitted', icu: 'Intensive care' }[c.hospital] || '—')}</dd>
        </dl>
        <ul class="tight">${list(c.symptoms, SYMPTOMS)}</ul>
      </div>
      <div class="case-block">
        <h3>Promotion</h3>
        <dl>
          <dt>Host</dt><dd>${esc(c.hostName || '—')} ${c.hostName ? `<small class="muted">(${HOST_TYPES[c.hostType]})</small>` : ''}</dd>
          <dt>Platform</dt><dd>${esc(c.platform || '—')}</dd>
        </dl>
        <ul class="tight">${list(c.claims, CLAIMS)}</ul>
      </div>
    </div>

    ${c.description ? `<blockquote>${esc(c.description)}</blockquote>` : ''}

    <div class="case-block">
      <h3>Escalation chain</h3>
      <p class="muted small">Auto-triaged as <strong>${rule.label}</strong>: ${esc(rule.meaning)}.</p>
      <table class="esc-table">
        <thead><tr><th>Team</th><th>Notified</th><th>Acknowledged</th><th></th></tr></thead>
        <tbody>
        ${c.escalations.map((e, i) => `<tr class="${!e.ackAt && Date.now() - e.at > rule.ackH * HOUR ? 'row-danger' : ''}">
          <td>${esc(e.team)}</td>
          <td>${fmt(e.at)}</td>
          <td>${e.ackAt ? `${fmt(e.ackAt)}<br><small class="muted">${esc(e.ackBy)} · ${durH(e.ackAt - e.at)}</small>` : `<span class="text-danger">Waiting (target ${rule.ackH} h)</span>`}</td>
          <td>${e.ackAt ? '' : `<button class="btn btn-sm btn-primary" data-ack="${i}" type="button">Acknowledge</button>`}</td>
        </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <div class="case-grid">
      <div class="case-block">
        <h3>Follow-up</h3>
        <dl>
          <dt>First response</dt><dd>${c.firstResponseAt ? `${fmt(c.firstResponseAt)} (${durH(c.firstResponseAt - c.createdAt)})` : `<span class="${responseOverdue(c) ? 'text-danger' : ''}">Not yet · target ${rule.responseH} h</span>`}</dd>
          <dt>Content takedown</dt><dd>${takedown}</dd>
          <dt>Ministry of Health</dt><dd>${mohLine}</dd>
        </dl>
      </div>
      <div class="case-block">
        <h3>Actions</h3>
        <div class="action-btns">
          ${c.firstResponseAt ? '' : '<button class="btn btn-sm" data-act="respond" type="button">Log first response</button>'}
          ${c.contentReported && !c.contentRemovedAt ? '<button class="btn btn-sm" data-act="removed" type="button">Mark content removed</button>' : ''}
          ${c.mohRequired && !c.mohReportedAt ? '<button class="btn btn-sm" data-act="moh" type="button">Mark reported to MoH</button>' : ''}
          ${c.severity !== 'critical' ? '<button class="btn btn-sm btn-danger" data-act="upgrade" type="button">Upgrade to critical</button>' : ''}
        </div>
        <label class="inline">Status
          <select id="statusSel">${Object.entries(STATUSES).map(([k, v]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        </label>
      </div>
    </div>

    <div class="case-block">
      <h3>Case log</h3>
      <ul class="log">${c.log.slice().reverse().map(l => `<li><time>${fmt(l.at)}</time> ${esc(l.text)}</li>`).join('')}</ul>
      <form id="noteForm" class="note-form">
        <input name="note" placeholder="Add a note (e.g. called family, advised to restart medicine)">
        <button class="btn btn-sm btn-primary" type="submit">Add</button>
      </form>
    </div>`);

  const body = document.getElementById('modalBody');
  const refresh = () => { persist(); openCase(id); if (location.hash.startsWith('#/staff')) renderStaffKeepModal(); };

  body.querySelectorAll('[data-ack]').forEach(b => b.onclick = () => {
    const e = c.escalations[Number(b.dataset.ack)];
    e.ackAt = Date.now(); e.ackBy = `${e.team} lead`;
    c.log.push({ at: e.ackAt, text: `Escalation acknowledged by ${e.ackBy}` });
    if (c.status === 'new') c.status = 'in_progress';
    refresh();
  });
  body.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const now = Date.now();
    const act = b.dataset.act;
    if (act === 'respond') { c.firstResponseAt = now; c.log.push({ at: now, text: 'First response: adviser contacted reporter' }); if (c.status === 'new') c.status = 'in_progress'; }
    if (act === 'removed') { c.contentRemovedAt = now; c.log.push({ at: now, text: `Content removal confirmed for ${c.hostName || 'reported promotion'}` }); }
    if (act === 'moh') { c.mohReportedAt = now; c.log.push({ at: now, text: 'Serious case reported to Ministry of Health' }); }
    if (act === 'upgrade') {
      c.severity = 'critical'; c.status = 'escalated'; c.mohRequired = true;
      RULES.critical.teams.forEach(t => { if (!c.escalations.some(e => e.team === t)) c.escalations.push({ team: t, at: now, ackAt: null, ackBy: null }); });
      c.log.push({ at: now, text: `Manually upgraded to CRITICAL → notified: ${RULES.critical.teams.join(', ')}` });
    }
    refresh();
  });
  document.getElementById('statusSel').onchange = e => {
    c.status = e.target.value;
    c.log.push({ at: Date.now(), text: `Status changed to ${STATUSES[c.status]}` });
    refresh();
  };
  document.getElementById('noteForm').onsubmit = e => {
    e.preventDefault();
    const v = new FormData(e.target).get('note').trim();
    if (!v) return;
    c.log.push({ at: Date.now(), text: `Note: ${v}` });
    refresh();
  };
}

function renderStaffKeepModal() {
  // re-render the list behind the open modal without closing it
  const modalOpen = !document.getElementById('modal').hidden;
  const scroll = window.scrollY;
  app.removeEventListener('click', openFromClick);
  renderStaff();
  window.scrollTo(0, scroll);
  if (modalOpen) document.getElementById('modal').hidden = false;
}

/* ======================================================================
   MANAGEMENT DASHBOARD
   ====================================================================== */
function renderDashboard() {
  const cs = state.cases;
  const now = Date.now();
  const since30 = now - 30 * DAY;
  const last30 = cs.filter(c => c.createdAt >= since30);

  // KPI 1: response time
  const responded = cs.filter(c => c.firstResponseAt);
  const respTimes = responded.map(c => c.firstResponseAt - c.createdAt);
  const withinResp = responded.filter(c => c.firstResponseAt - c.createdAt <= RULES[c.severity].responseH * HOUR).length;
  const critResp = responded.filter(c => c.severity === 'critical').map(c => c.firstResponseAt - c.createdAt);

  // KPI 2: critical escalations acknowledged within 1h
  const critEsc = cs.filter(c => c.severity === 'critical').flatMap(c => c.escalations);
  const critAckOnTime = critEsc.filter(e => e.ackAt && e.ackAt - e.at <= RULES.critical.ackH * HOUR).length;
  const openEsc = cs.filter(c => c.status !== 'resolved').flatMap(c => overdueEscalations(c).map(e => ({ c, e })));

  // KPI 3: takedown
  const contentCases = cs.filter(c => c.contentReported && now - c.createdAt > TAKEDOWN_H * HOUR);
  const removedOnTime = contentCases.filter(c => c.contentRemovedAt && c.contentRemovedAt - c.createdAt <= TAKEDOWN_H * HOUR).length;

  // KPI 4: MoH
  const mohCases = cs.filter(c => c.mohRequired);
  const mohOnTime = mohCases.filter(c => c.mohReportedAt && c.mohReportedAt - c.createdAt <= RULES.critical.mohH * HOUR).length;
  const mohLate = mohCases.filter(mohOverdue);

  const kpi = (label, value, target, ok, sub) => `
    <div class="kpi ${ok ? 'kpi-ok' : 'kpi-bad'}">
      <span class="kpi-label">${label}</span>
      <span class="kpi-value">${value}</span>
      <span class="kpi-target">Target: ${target}</span>
      <span class="kpi-sub">${sub}</span>
    </div>`;

  const respPct = pct(withinResp, responded.length);
  const ackPct = pct(critAckOnTime, critEsc.length);
  const tdPct = pct(removedOnTime, contentCases.length);
  const mohPct = pct(mohOnTime, mohCases.length);
  const medCrit = median(critResp);

  // weekly chart (last 8 weeks)
  const weeks = [];
  for (let w = 7; w >= 0; w--) {
    const end = now - w * 7 * DAY, start = end - 7 * DAY;
    const inW = cs.filter(c => c.createdAt >= start && c.createdAt < end);
    weeks.push({ start, total: inW.length, critical: inW.filter(c => c.severity === 'critical').length });
  }
  const maxW = Math.max(1, ...weeks.map(w => w.total));

  // hosts
  const hostMap = {};
  cs.forEach(c => { if (c.hostName) { const h = hostMap[c.hostName] = hostMap[c.hostName] || { n: 0, crit: 0, type: c.hostType }; h.n++; if (c.severity === 'critical') h.crit++; } });
  const hostsTop = Object.entries(hostMap).sort((a, b) => b[1].n - a[1].n).slice(0, 6);
  const maxH = Math.max(1, ...hostsTop.map(h => h[1].n));
  const withHost = cs.filter(c => c.hostName);
  const affShare = pct(withHost.filter(c => c.hostType === 'affiliate').length, withHost.length);

  // claims
  const claimCount = {};
  cs.forEach(c => (c.claims || []).forEach(k => claimCount[k] = (claimCount[k] || 0) + 1));
  const claimsTop = Object.entries(claimCount).sort((a, b) => b[1] - a[1]);
  const maxC = Math.max(1, ...claimsTop.map(c => c[1]));

  const sevCounts = Object.keys(RULES).map(k => [k, last30.filter(c => c.severity === k).length]);
  const clusters = clusterAlerts();

  app.innerHTML = `
  <div class="page-head">
    <div>
      <p class="eyebrow">Country Manager · Medical Affairs · Legal</p>
      <h1>Management dashboard</h1>
      <p class="muted">All reports since the hotline opened (${cs.length} cases). Updated live from the staff console.</p>
    </div>
    <button class="btn btn-primary" id="mohBtn" type="button">Ministry of Health summary</button>
  </div>

  ${openEsc.length || mohLate.length || clusters.length ? `
  <section class="alert-zone">
    <h2>Escalations waiting for an owner <span class="count">${openEsc.length + mohLate.length + clusters.length}</span></h2>
    <div class="alert-list">
      ${clusters.map(a => `<div class="alert-item lvl-${a.level}"><strong>${esc(a.title)}</strong><span>${esc(a.detail)}</span></div>`).join('')}
      ${openEsc.slice(0, 6).map(({ c, e }) => `<a class="alert-item lvl-${c.severity}" href="#/staff" data-pending="${c.id}"><strong>${c.id} · ${esc(e.team)} has not acknowledged</strong><span>${RULES[c.severity].label} case · sent ${ago(e.at)}</span></a>`).join('')}
      ${mohLate.map(c => `<a class="alert-item lvl-critical" href="#/staff" data-pending="${c.id}"><strong>${c.id} · MoH report overdue</strong><span>Serious case reported ${ago(c.createdAt)}</span></a>`).join('')}
    </div>
  </section>` : ''}

  <section class="kpis">
    ${kpi('Hotline response time', `${respPct}%`, 'call-back within SLA', respPct >= 90, `Median critical call-back: ${medCrit != null ? durH(medCrit) : '—'} · ${responded.length} responded`)}
    ${kpi('Critical cases escalated on time', `${ackPct}%`, `acknowledged ≤ ${RULES.critical.ackH} h`, ackPct >= 95, `${openEsc.length} escalation(s) still waiting`)}
    ${kpi('Misleading content removed ≤ 72 h', `${tdPct}%`, '≥ 90% within 72 h', tdPct >= 90, `${contentCases.length} promotions reported (older than 72 h)`)}
    ${kpi('MoH reports on time', `${mohPct}%`, `100% within ${RULES.critical.mohH} h`, mohPct === 100, `${mohCases.length} serious cases · ${mohLate.length} overdue`)}
  </section>

  <section class="chart-grid">
    <div class="panel">
      <h2>Reports per week</h2>
      <p class="muted small">Total reports and critical cases, last 8 weeks.</p>
      <div class="colchart" role="img" aria-label="Weekly reports bar chart">
        ${weeks.map(w => `<div class="col" title="${w.total} reports, ${w.critical} critical">
          <span class="col-val">${w.total}</span>
          <div class="col-bar" style="height:${(w.total / maxW) * 100}%">
            <div class="col-crit" style="height:${w.total ? (w.critical / w.total) * 100 : 0}%"></div>
          </div>
          <span class="col-label">${fmtDay(w.start)}</span>
        </div>`).join('')}
      </div>
      <div class="legend"><span><i class="sw sw-total"></i>All reports</span><span><i class="sw sw-crit"></i>Critical</span></div>
    </div>

    <div class="panel">
      <h2>Severity, last 30 days</h2>
      <div class="hbars">
        ${sevCounts.map(([k, n]) => `<div class="hbar"><span class="hbar-label">${RULES[k].label}</span><div class="hbar-track"><div class="hbar-fill sevfill-${k}" style="width:${pct(n, Math.max(1, last30.length))}%"></div></div><span class="hbar-val">${n}</span></div>`).join('')}
      </div>
    </div>

    <div class="panel">
      <h2>Most reported hosts</h2>
      <p class="muted small"><strong>${affShare}%</strong> of reports name an affiliate with no Aurelle contract.</p>
      <div class="hbars">
        ${hostsTop.map(([h, v]) => `<div class="hbar"><span class="hbar-label">${esc(h)}<small>${HOST_TYPES[v.type]}</small></span><div class="hbar-track"><div class="hbar-fill" style="width:${(v.n / maxH) * 100}%"></div></div><span class="hbar-val">${v.n}</span></div>`).join('')}
      </div>
    </div>

    <div class="panel">
      <h2>False claims heard</h2>
      <div class="hbars">
        ${claimsTop.map(([k, n]) => `<div class="hbar"><span class="hbar-label">${esc(CLAIMS[k])}</span><div class="hbar-track"><div class="hbar-fill" style="width:${(n / maxC) * 100}%"></div></div><span class="hbar-val">${n}</span></div>`).join('')}
      </div>
    </div>
  </section>`;

  document.getElementById('mohBtn').onclick = showMohSummary;
  app.querySelectorAll('[data-pending]').forEach(a => a.addEventListener('click', () => { pendingOpen = a.dataset.pending; }));
}

function showMohSummary() {
  const now = Date.now();
  const since = now - 30 * DAY;
  const cs = state.cases.filter(c => c.createdAt >= since);
  const crit = cs.filter(c => c.severity === 'critical');
  const hosp = crit.filter(c => c.hospital === 'admitted' || c.hospital === 'icu').length;
  const icu = crit.filter(c => c.hospital === 'icu').length;
  const stopped = cs.filter(c => c.medChange === 'stopped').length;
  const reduced = cs.filter(c => c.medChange === 'reduced').length;
  const content = cs.filter(c => c.contentReported);
  const removed = content.filter(c => c.contentRemovedAt).length;
  const hosts = new Set(content.map(c => c.hostName).filter(Boolean));
  const text =
`AURELLE NUTRITION VIETNAM – PATIENT SAFETY REPORT
Period: ${new Date(since).toLocaleDateString('en-GB')} – ${new Date(now).toLocaleDateString('en-GB')}
Product: GlucoCare (registered as food, not a medicine)

1. Reports received: ${cs.length}
   - Critical: ${crit.length} (hospitalised: ${hosp}, intensive care: ${icu})
   - Patients who stopped diabetes medicine: ${stopped}
   - Patients who reduced diabetes medicine: ${reduced}

2. Serious cases reported individually to MoH: ${crit.filter(c => c.mohReportedAt).length} of ${crit.length}
   Case references: ${crit.map(c => c.id).join(', ') || 'none'}

3. Misleading promotions
   - Reports: ${content.length}, involving ${hosts.size} hosts
   - Removed: ${removed} of ${content.length}

4. Actions taken
   - 24/7 Patient Safety Line and online reporting
   - Automatic escalation of serious cases to Medical Affairs, Country Manager, Legal
   - Safety message on all channels: do not stop diabetes medicine
   - Patient Support Fund open for medical costs

(Generated by the hotline system – figures are fictional demo data.)`;
  openModal(`
    <h2 id="modalTitle">Ministry of Health summary</h2>
    <p class="muted">Draft generated from hotline data for the last 30 days. Review before sending.</p>
    <pre class="report" id="mohText">${esc(text)}</pre>
    <button class="btn btn-primary" id="copyMoh" type="button">Copy text</button>`);
  document.getElementById('copyMoh').onclick = async e => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied ✓'; }
    catch { e.target.textContent = 'Select the text and copy manually'; }
  };
}

/* ---------- modal ---------- */
function openModal(html) {
  document.getElementById('modalBody').innerHTML = html;
  const m = document.getElementById('modal');
  m.hidden = false;
  document.body.classList.add('no-scroll');
}
function closeModal() {
  document.getElementById('modal').hidden = true;
  document.body.classList.remove('no-scroll');
}
document.getElementById('modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

document.getElementById('resetDemo').addEventListener('click', () => {
  if (confirm('Reset all demo data? Reports you added will be removed.')) {
    state = resetState();
    closeModal();
    route();
  }
});

route();
