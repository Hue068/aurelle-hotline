/* UI: public site (step-by-step flows), case tracking, staff console, management dashboard. */

let state = loadState();
const app = document.getElementById('app');

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = t => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtDay = t => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
const vnd = n => n ? `${Number(n).toLocaleString('en-US')} VND` : '—';
const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;
const digits = s => String(s || '').replace(/\D/g, '');
const validPhone = p => { const d = digits(p); return d.length >= 9 && d.length <= 11; };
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
const typeBadge = t => `<span class="badge type-${t}">${CASE_TYPES[t]}</span>`;
function median(arr) {
  if (!arr.length) return null;
  const a = [...arr].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function persist() { saveState(state); }
function getCase(id) { return state.cases.find(c => c.id.toLowerCase() === String(id).trim().toLowerCase()); }
const displayName = c => c.anonymous ? 'Anonymous' : (c.name || '—');

/* overdue checks */
function overdueEscalations(c) {
  const sla = slaFor(c);
  return c.escalations.filter(e => !e.ackAt && Date.now() - e.at > sla.ackH * HOUR);
}
function takedownOverdue(c) {
  return c.contentReported && !c.contentRemovedAt && Date.now() - c.createdAt > TAKEDOWN_H * HOUR;
}
function mohOverdue(c) {
  return c.mohRequired && !c.mohReportedAt && Date.now() - c.createdAt > RULES.critical.mohH * HOUR;
}
function responseOverdue(c) {
  if (c.anonymous || c.status === 'resolved') return false;
  return !c.firstResponseAt && Date.now() - c.createdAt > slaFor(c).responseH * HOUR;
}

function caseSummary(c) {
  if (c.type === 'callback') return `Call-back · ${CALL_TIMES_SHORT[c.callback?.time] || '—'}`;
  if (c.type === 'fund') return `Fund application · ${FUND_STATUSES[c.fund?.status] || '—'}`;
  if (c.type === 'content') return 'Misleading promotion';
  const base = c.medChange === 'stopped' ? 'Stopped medicine' : c.medChange === 'reduced' ? 'Reduced medicine' :
    hasDanger(c) ? 'Danger signs' : 'Enquiry';
  const hosp = c.hospital === 'icu' ? ' · ICU' : c.hospital === 'admitted' ? ' · Hospital' : '';
  return base + hosp;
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
      alerts.push({
        level: list.some(c => c.severity === 'critical') ? 'critical' : 'high',
        title: `${host} reported ${list.length} times in ${CLUSTER.windowDays} days`,
        detail: `${HOST_TYPES[list[0].hostType] || 'Unknown'} · ${list.filter(c => c.severity === 'critical').length} critical case(s). Notify Lotus Reach + platform to suspend host.`,
      });
    }
  });
  const crit = recent.filter(c => c.severity === 'critical').length;
  if (crit >= CLUSTER.criticalSignal) {
    alerts.unshift({
      level: 'critical',
      title: `Safety signal: ${crit} critical cases in ${CLUSTER.windowDays} days`,
      detail: 'Automatic alert to Country Manager and Amsterdam HQ. Board-level review required.',
    });
  }
  return alerts;
}

/* ---------- router ---------- */
let pendingOpen = null;
function parseHash() {
  const h = (location.hash || '#/').slice(1);
  const [path, query] = h.split('?');
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query || '') };
}
function route() {
  const { parts, params } = parseHash();
  document.querySelectorAll('.main-nav a').forEach(a => a.classList.remove('active'));
  closeModal();
  const top = parts[0] || '';
  if (top === 'staff') { setActive('staff'); renderStaff(); }
  else if (top === 'dashboard') { setActive('dashboard'); renderDashboard(); }
  else if (top === 'flow' && FLOWS[parts[1]]) { setActive('public'); startFlow(parts[1], params); }
  else if (top === 'track') { setActive('public'); renderTrack(params.get('ref') || ''); }
  else if (top === 'fund-track') { setActive('public'); renderFundTrack(params.get('ref') || ''); }
  else { setActive('public'); renderHome(); if (top && document.getElementById(top)) setTimeout(() => document.getElementById(top).scrollIntoView({ behavior: 'smooth' }), 30); }
  document.body.classList.toggle('on-public', !['staff', 'dashboard'].includes(top));
  if (!(top === '' || document.getElementById(top))) window.scrollTo(0, 0);
  else if (top === '') window.scrollTo(0, 0);
}
function setActive(r) { document.querySelector(`.main-nav a[data-route="${r}"]`)?.classList.add('active'); }
window.addEventListener('hashchange', route);

/* ---------- one global click handler (attached once) ---------- */
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a?.dataset.pending) pendingOpen = a.dataset.pending;
  // same-hash links should still work (e.g. clicking a tile twice)
  if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); return; }

  const open = e.target.closest('[data-open]');
  if (open && location.hash.startsWith('#/staff')) { openCase(open.dataset.open); return; }

  if (e.target.closest('[data-zalo]')) { showZalo(); return; }
  if (e.target.closest('[data-close]')) closeModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Enter' && e.target.matches('tr[data-open]') && location.hash.startsWith('#/staff')) openCase(e.target.dataset.open);
});

/* ======================================================================
   PUBLIC – HOME
   ====================================================================== */
function renderHome() {
  const tiles = [
    ['#/flow/health', '💊', 'I stopped or reduced my medicine', 'Get medical advice now and report what happened.'],
    ['#/flow/content', '📺', 'Report a misleading livestream', 'A seller said GlucoCare treats diabetes or pressured you to buy.'],
    ['#/flow/fund', '🧾', 'Apply for cost support', 'Help with hospital costs and follow-up care.'],
    ['#/flow/callback', '📞', 'Request a call back', 'A trained adviser calls you at a time that suits you.'],
    ['#/track', '🔎', 'Track my case', 'See what has happened with your report.'],
    ['#/faq', '❓', 'Ask about GlucoCare', 'Common questions about the product and your medicine.'],
  ];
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
        <div class="contact-btns">
          <a class="btn btn-primary" href="tel:18000000">📞 Call now</a>
          <a class="btn" href="#/flow/callback">⏱ Call me back</a>
          <button class="btn btn-zalo" type="button" data-zalo>💬 Message on Zalo</button>
        </div>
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

  <section class="help">
    <h2>How can we help?</h2>
    <div class="tiles">
      ${tiles.map(([href, icon, title, text]) => `
        <a class="tile" href="${href}">
          <span class="tile-icon" aria-hidden="true">${icon}</span>
          <span><strong>${title}</strong><small>${text}</small></span>
        </a>`).join('')}
    </div>
  </section>

  <section class="how">
    <h2>What happens after you contact us</h2>
    <ol class="steps">
      <li><strong>We listen</strong><span>A trained adviser records your report (phone or online).</span></li>
      <li><strong>We assess the risk</strong><span>Serious cases are flagged automatically, not left to one person’s judgement.</span></li>
      <li><strong>The right people are told</strong><span>Serious cases go straight to Medical Affairs and senior management within 1 hour.</span></li>
      <li><strong>We follow up</strong><span>A medical adviser calls you back. Misleading videos are removed within 72 hours.</span></li>
    </ol>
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
        <ul>${Object.values(SUPPORT_ITEMS).map(v => `<li>${v}</li>`).join('')}</ul>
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
    <div class="fund-cta">
      <a class="btn btn-primary btn-lg" href="#/flow/fund">Apply online</a>
      <a class="btn btn-lg" href="#/fund-track">Track my application</a>
      <span class="muted small">Applying does not stop you from making a complaint to the authorities or taking legal action.</span>
    </div>
  </section>

  <section id="about" class="panel about">
    <div class="about-grid">
      <div>
        <h2>About Aurelle Nutrition</h2>
        <p>Aurelle Nutrition is a European nutrition company headquartered in Amsterdam. It has sold nutrition products in Vietnam for more than 20 years.</p>
        <p><strong>GlucoCare</strong> is a nutrition milk for adults with diabetes. It is registered in Vietnam as a <strong>food, not a medicine</strong>, and is not approved to treat diabetes.</p>
      </div>
      <div class="commitment">
        <h3>Our commitment</h3>
        <ul>
          <li><strong>Taking responsibility</strong> for how GlucoCare was promoted, including by sellers we did not directly contract.</li>
          <li><strong>Setting up the Patient Support Fund</strong> to help people harmed after stopping their medicine.</li>
          <li><strong>Independent review</strong> of our marketing, selling kits and affiliate programme, with results shared with the health authorities.</li>
        </ul>
      </div>
    </div>
    <p class="fictional-note">Note: Aurelle Nutrition is a fictional company from a university case study. This page is part of an academic prototype.</p>
  </section>

  <section id="faq" class="panel faq">
    <h2>Questions about GlucoCare</h2>
    <details><summary>Is GlucoCare dangerous?</summary><p>GlucoCare is a food product. The danger comes from stopping diabetes medicine because of false claims. Please keep taking the medicine your doctor prescribed.</p></details>
    <details><summary>Can I take GlucoCare together with my diabetes medicine?</summary><p>GlucoCare is a food, so it does not replace your medicine. If you want to drink it, keep taking your medicine as prescribed and ask your doctor how it fits into your diet, because it contains carbohydrates and calories.</p></details>
    <details><summary>The seller was not from Aurelle. Can I still report?</summary><p>Yes. We want every report, including from affiliates and sellers with no contract with Aurelle.</p></details>
    <details><summary>What kind of company is Aurelle?</summary><p>Aurelle Nutrition is a European nutrition company (headquartered in Amsterdam) that makes food and nutrition products. It is not a pharmaceutical company and GlucoCare is not a medicine. <em>(Fictional company for a case study.)</em></p></details>
    <details><summary>Will my information be shared?</summary><p>Only with the medical team handling your case and, for serious cases, with the Ministry of Health as required. We do not use it for marketing.</p></details>
    <p class="faq-more">Still have a question? <a href="#/flow/callback">Request a call back</a> or call <a href="tel:18000000">1800 0000</a>.</p>
  </section>`;
}

function showZalo() {
  openModal(`
    <h2 id="modalTitle">Message us on Zalo</h2>
    <p>In the real service, this button would open Aurelle’s <strong>official Zalo account</strong>, where a trained adviser answers messages 24/7.</p>
    <p class="muted">This is a demo placeholder: no Zalo account is connected in this prototype.</p>
    <p>For now you can <a href="tel:18000000">call 1800 0000</a> or <a href="#/flow/callback">request a call back</a>.</p>`);
}

/* ======================================================================
   PUBLIC – STEP-BY-STEP FLOWS
   ====================================================================== */
const opt = obj => Object.entries(obj);
const dangerList = () => `<ul class="danger-list">${DANGER_SYMPTOMS.map(k => `<li>${SYMPTOMS[k]}</li>`).join('')}</ul>`;

function contactStep({ optional = false, withProvince = true, withWho = false, withTime = false } = {}) {
  return {
    id: 'contact', kind: 'form',
    q: optional ? 'How can we contact you? (optional)' : 'How can we contact you?',
    help: optional ? 'You can stay anonymous. If you leave your details, we can update you on what happens.' : 'We only use this to help you.',
    fields: [
      optional && { key: 'anonymous', type: 'checkbox', label: 'Report anonymously (we will not be able to contact you)', rerender: true },
      { key: 'name', type: 'text', label: 'Your name', required: !optional, hideIf: a => a.anonymous },
      { key: 'phone', type: 'tel', label: 'Phone / Zalo number', required: !optional, hideIf: a => a.anonymous, placeholder: 'e.g. 0901 234 567' },
      withTime && { key: 'time', type: 'select', label: 'Best time to call', options: opt(CALL_TIMES), required: true },
      withWho && { key: 'who', type: 'select', label: 'I am', options: opt(REPORTER_TYPES) },
      withProvince && { key: 'province', type: 'text', label: 'Province / city', hideIf: a => a.anonymous },
      { key: 'consent', type: 'consent', label: 'I agree that Aurelle may use this information to support me and to report safety issues to the health authorities.', required: true },
    ].filter(Boolean),
  };
}

const FLOWS = {
  health: {
    title: 'Report a health problem',
    defaults: { symptoms: [], claims: [] },
    steps: [
      { id: 'who', kind: 'single', key: 'reporterType', q: 'Who is reporting?', options: opt(REPORTER_TYPES) },
      {
        id: 'med', kind: 'single', key: 'medChange', q: 'After seeing a GlucoCare promotion, the diabetes medicine was…',
        options: [['stopped', 'Stopped completely'], ['reduced', 'Reduced (less or not every day)'], ['no', 'Not changed'], ['unsure', 'Not sure']],
      },
      { id: 'symptoms', kind: 'multi', key: 'symptoms', q: 'Any of these symptoms now?', help: 'Tick all that apply.', options: [...opt(SYMPTOMS), ['none', 'None of these']], exclusive: 'none', min: 1 },
      { id: 'danger', kind: 'danger', when: a => (a.symptoms || []).some(s => DANGER_SYMPTOMS.includes(s)) },
      { id: 'hospital', kind: 'single', key: 'hospital', q: 'Is the patient in hospital now?', options: [['no', 'No'], ['admitted', 'Yes, admitted to hospital'], ['icu', 'Yes, in intensive care (ICU)']] },
      {
        id: 'promo', kind: 'form', q: 'The promotion you saw (optional)', help: 'This helps us find and remove misleading videos. Skip if you are not sure.',
        fields: [
          { key: 'platform', type: 'select', label: 'Where did you see it?', options: PLATFORMS.map(p => [p, p]), blank: 'Not sure' },
          { key: 'hostName', type: 'text', label: 'Seller / host name', placeholder: 'e.g. @seller.name' },
          { key: 'claims', type: 'toggles', label: 'What did the seller say or do?', options: opt(CLAIMS) },
        ],
      },
      contactStep(),
    ],
    toInput: a => ({
      type: 'health', reporterType: a.reporterType, medChange: a.medChange,
      symptoms: (a.symptoms || []).filter(s => s !== 'none'), hospital: a.hospital,
      platform: a.platform || '', hostName: a.hostName || '', claims: a.claims || [],
      name: a.name, phone: a.phone, province: a.province || '',
    }),
  },

  content: {
    title: 'Report a misleading livestream',
    defaults: { claims: [] },
    steps: [
      { id: 'platform', kind: 'single', key: 'platform', q: 'Where did you see it?', options: PLATFORMS.map(p => [p, p]) },
      { id: 'claims', kind: 'multi', key: 'claims', q: 'What did the seller say or do?', help: 'Tick all that apply.', options: opt(CLAIMS), min: 1 },
      {
        id: 'seller', kind: 'form', q: 'About the seller',
        fields: [
          { key: 'hostName', type: 'text', label: 'Seller / host name', placeholder: 'e.g. @seller.name' },
          { key: 'link', type: 'url', label: 'Link to the video or shop (if you have it)', placeholder: 'https://' },
          { key: 'watchedOn', type: 'date', label: 'When did you watch it?' },
          { key: 'description', type: 'textarea', label: 'Anything else we should know?' },
        ],
      },
      contactStep({ optional: true, withProvince: false, withWho: false }),
    ],
    toInput: a => ({
      type: 'content', reporterType: 'other', platform: a.platform, claims: a.claims || [],
      hostName: a.hostName || '', link: a.link || '', watchedOn: a.watchedOn || '', description: a.description || '',
      anonymous: !!a.anonymous, name: a.anonymous ? '' : (a.name || ''), phone: a.anonymous ? '' : (a.phone || ''),
    }),
  },

  callback: {
    title: 'Request a call back',
    defaults: { reasons: [] },
    steps: [
      { id: 'reasons', kind: 'multi', key: 'reasons', q: 'What would you like to talk about?', help: 'Tick all that apply.', options: opt(CALLBACK_REASONS), min: 1 },
      {
        id: 'dangerq', kind: 'single', key: 'dangerNow', q: 'Does the patient have any of these danger signs right now?',
        helpHtml: dangerList(), options: [['yes', 'Yes'], ['no', 'No']],
      },
      { id: 'danger', kind: 'danger', when: a => a.dangerNow === 'yes' },
      contactStep({ withTime: true, withWho: true, withProvince: false }),
    ],
    toInput: a => ({
      type: 'callback', reporterType: a.who || 'patient', dangerNow: a.dangerNow === 'yes',
      callback: { reasons: a.reasons || [], time: a.time || 'asap' },
      name: a.name, phone: a.phone,
    }),
  },

  fund: {
    title: 'Apply for cost support',
    defaults: { treatments: [], supportNeeded: [], documents: [], files: [] },
    steps: [
      {
        id: 'med', kind: 'single', key: 'medChange', q: 'Did the patient stop or reduce their diabetes medicine after seeing a GlucoCare promotion?',
        options: [['stopped', 'Yes, stopped'], ['reduced', 'Yes, reduced'], ['no', 'No']],
      },
      { id: 'notfor', kind: 'info', when: a => a.medChange === 'no' },
      { id: 'treat', kind: 'multi', key: 'treatments', q: 'What treatment did the patient receive?', help: 'Tick all that apply.', options: opt(TREATMENTS), min: 1 },
      {
        id: 'dangerq', kind: 'single', key: 'dangerNow', q: 'Does the patient have any of these danger signs right now?',
        helpHtml: dangerList(), options: [['yes', 'Yes'], ['no', 'No']],
      },
      { id: 'danger', kind: 'danger', when: a => a.dangerNow === 'yes' },
      {
        id: 'details', kind: 'form', q: 'Treatment and costs',
        fields: [
          { key: 'hospitalName', type: 'text', label: 'Hospital or clinic', required: true },
          { key: 'treatmentDate', type: 'date', label: 'Date of treatment', required: true },
          { key: 'costs', type: 'number', label: 'Total costs so far (VND, estimate is fine)', placeholder: 'e.g. 5000000' },
          { key: 'supportNeeded', type: 'toggles', label: 'What support do you need?', options: opt(SUPPORT_ITEMS), required: true },
        ],
      },
      {
        id: 'docs', kind: 'form', q: 'Documents', help: 'Send what you have. No receipt? You can still apply – a case manager will help you.',
        fields: [
          { key: 'documents', type: 'toggles', label: 'Which documents do you have?', options: opt(DOCUMENTS) },
          { key: 'files', type: 'file', label: 'Upload photos or PDFs (optional)' },
          { key: 'nobank', type: 'note', html: '🔒 <strong>We never ask for bank details in this form.</strong> If your application is approved, a case manager will arrange payment with you by phone. Be careful of anyone asking for bank details by message.' },
        ],
      },
      contactStep({ withWho: true }),
    ],
    toInput: a => ({
      type: 'fund', reporterType: a.who || 'patient', medChange: a.medChange, dangerNow: a.dangerNow === 'yes',
      fund: {
        treatments: a.treatments || [], hospitalName: a.hospitalName || '', treatmentDate: a.treatmentDate || '',
        costs: Number(a.costs) || 0, supportNeeded: a.supportNeeded || [], documents: a.documents || [], files: a.files || [],
      },
      name: a.name, phone: a.phone, province: a.province || '',
    }),
  },
};

let flow = null; // { name, answers, i, error }

function startFlow(name, params) {
  const f = FLOWS[name];
  flow = { name, answers: JSON.parse(JSON.stringify(f.defaults || {})), i: 0, error: '' };
  if (params?.get('reason') && CALLBACK_REASONS[params.get('reason')]) flow.answers.reasons = [params.get('reason')];
  renderFlow();
}
const visibleSteps = () => FLOWS[flow.name].steps.filter(s => !s.when || s.when(flow.answers));

function renderFlow() {
  const f = FLOWS[flow.name];
  const steps = visibleSteps();
  const step = steps[flow.i];
  const n = flow.i + 1, total = steps.length;
  let body = '';

  if (step.kind === 'single') {
    body = `
      <h2 class="q">${esc(step.q)}</h2>
      ${step.help ? `<p class="muted">${esc(step.help)}</p>` : ''}${step.helpHtml || ''}
      <div class="choices">${step.options.map(([v, l]) =>
        `<button type="button" class="choice ${flow.answers[step.key] === v ? 'selected' : ''}" data-single="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  } else if (step.kind === 'multi') {
    const sel = flow.answers[step.key] || [];
    body = `
      <h2 class="q">${esc(step.q)}</h2>
      ${step.help ? `<p class="muted">${esc(step.help)}</p>` : ''}
      <div class="choices multi">${step.options.map(([v, l]) =>
        `<button type="button" class="choice toggle" aria-pressed="${sel.includes(v)}" data-multi="${esc(v)}"><span class="tick" aria-hidden="true"></span>${esc(l)}</button>`).join('')}</div>
      ${flowError()}
      <div class="flow-nav"><button type="button" class="btn btn-primary btn-lg" data-next>Continue</button></div>`;
  } else if (step.kind === 'danger') {
    body = `
      <div class="danger-screen">
        <p class="danger-icon" aria-hidden="true">!</p>
        <h2>These signs can be an emergency</h2>
        <p>Call <strong>115</strong> now or go to the nearest hospital. Bring the diabetes medicine the patient was prescribed.</p>
        <a class="btn btn-danger-solid btn-xl" href="tel:115">📞 Call 115</a>
        <p class="small">Once the patient is safe or help is on the way, you can continue. We will also call you back as a priority.</p>
        <button type="button" class="btn" data-next>I have called / the patient is safe – continue</button>
      </div>`;
  } else if (step.kind === 'info') {
    body = `
      <h2 class="q">Who the Patient Support Fund is for</h2>
      <p>The fund helps people who <strong>stopped or reduced their diabetes medicine</strong> after seeing a GlucoCare promotion and had a health problem as a result.</p>
      <p>If that does not describe your situation, we can still help in other ways:</p>
      <div class="choices">
        <a class="choice" href="#/flow/callback">Request a call back</a>
        <a class="choice" href="#/flow/content">Report a misleading livestream</a>
      </div>
      <div class="flow-nav"><button type="button" class="btn" data-next>My situation is different – continue anyway</button></div>`;
  } else if (step.kind === 'form') {
    body = `
      <h2 class="q">${esc(step.q)}</h2>
      ${step.help ? `<p class="muted">${esc(step.help)}</p>` : ''}
      <form class="form flow-form" novalidate>${step.fields.map(renderField).join('')}</form>
      ${flowError()}
      <div class="flow-nav"><button type="button" class="btn btn-primary btn-lg" data-next>${n === total ? 'Send' : 'Continue'}</button></div>`;
  }

  app.innerHTML = `
  <section class="flow panel">
    <div class="flow-top">
      <button type="button" class="btn btn-ghost btn-sm" data-back>← Back</button>
      <span class="flow-title">${esc(f.title)}</span>
      <span class="flow-count">Step ${n} of ${total}</span>
    </div>
    <div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${n}"><div style="width:${(n / total) * 100}%"></div></div>
    <div class="flow-body ${step.kind === 'danger' ? 'is-danger' : ''}">${body}</div>
    <p class="flow-emergency">Emergency? Call <a href="tel:115">115</a></p>
  </section>`;
  bindFlow(step);
  window.scrollTo(0, 0);
}
const flowError = () => flow.error ? `<p class="form-error" role="alert">${esc(flow.error)}</p>` : '';

function renderField(fd) {
  const a = flow.answers;
  if (fd.hideIf && fd.hideIf(a)) return '';
  const req = fd.required ? ' *' : '';
  const v = a[fd.key];
  switch (fd.type) {
    case 'select':
      return `<label>${esc(fd.label)}${req}<select name="${fd.key}">${fd.blank ? `<option value="">${esc(fd.blank)}</option>` : ''}${fd.options.map(([k, l]) => `<option value="${esc(k)}" ${v === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    case 'textarea':
      return `<label>${esc(fd.label)}${req}<textarea name="${fd.key}" rows="3">${esc(v)}</textarea></label>`;
    case 'toggles': {
      const sel = v || [];
      return `<div class="field-group"><span class="group-label">${esc(fd.label)}${req}</span><div class="choices multi compact">${fd.options.map(([k, l]) =>
        `<button type="button" class="choice toggle" aria-pressed="${sel.includes(k)}" data-field="${fd.key}" data-val="${esc(k)}"><span class="tick" aria-hidden="true"></span>${esc(l)}</button>`).join('')}</div></div>`;
    }
    case 'checkbox':
      return `<label class="check"><input type="checkbox" name="${fd.key}" ${v ? 'checked' : ''} ${fd.rerender ? 'data-rerender' : ''}> ${esc(fd.label)}</label>`;
    case 'consent':
      return `<label class="check consent"><input type="checkbox" name="${fd.key}" ${v ? 'checked' : ''}> ${esc(fd.label)}${req}</label>`;
    case 'file':
      return `<label>${esc(fd.label)}<input type="file" name="${fd.key}" multiple accept="image/*,.pdf">
        ${(v || []).length ? `<small class="muted">Selected: ${v.map(esc).join(', ')}</small>` : ''}
        <small class="muted">Demo: only the file names are saved, files are not uploaded.</small></label>`;
    case 'note':
      return `<p class="note-box">${fd.html}</p>`;
    default:
      return `<label>${esc(fd.label)}${req}<input type="${fd.type}" name="${fd.key}" value="${esc(v)}" ${fd.placeholder ? `placeholder="${esc(fd.placeholder)}"` : ''} ${fd.type === 'tel' ? 'inputmode="tel" autocomplete="tel"' : ''} ${fd.type === 'number' ? 'min="0" step="1000"' : ''}></label>`;
  }
}

function readForm(step) {
  const form = app.querySelector('.flow-form');
  if (!form) return;
  step.fields.forEach(fd => {
    const el = form.elements[fd.key];
    if (!el || fd.type === 'toggles' || fd.type === 'note') return;
    if (fd.type === 'checkbox' || fd.type === 'consent') flow.answers[fd.key] = el.checked;
    else if (fd.type === 'file') { if (el.files.length) flow.answers[fd.key] = [...el.files].map(f => f.name); }
    else flow.answers[fd.key] = el.value.trim();
  });
}

function validateStep(step) {
  const a = flow.answers;
  if (step.kind === 'multi') {
    if ((a[step.key] || []).length < (step.min || 0)) return 'Please choose at least one option.';
    return '';
  }
  if (step.kind !== 'form') return '';
  const missing = [];
  step.fields.forEach(fd => {
    if (!fd.required || (fd.hideIf && fd.hideIf(a))) return;
    const v = a[fd.key];
    if (fd.type === 'consent') return;
    if (Array.isArray(v) ? !v.length : !v) missing.push(fd.label.toLowerCase());
  });
  if (missing.length) return `Please fill in: ${missing.join(', ')}.`;
  const phoneField = step.fields.find(fd => fd.key === 'phone');
  if (phoneField && !(phoneField.hideIf && phoneField.hideIf(a)) && a.phone && !validPhone(a.phone)) {
    return 'Please check the phone number: it should have 9 to 11 digits.';
  }
  const consent = step.fields.find(fd => fd.type === 'consent');
  if (consent && !a.consent) return 'Please tick the consent box so we can use your information to help you.';
  return '';
}

function bindFlow(step) {
  const next = () => {
    if (step.kind === 'form') readForm(step);
    flow.error = validateStep(step);
    if (flow.error) { renderFlow(); return; }
    const total = visibleSteps().length;
    if (flow.i + 1 >= total) { submitFlow(); return; }
    flow.i += 1;
    renderFlow();
  };
  app.querySelector('[data-back]').onclick = () => {
    if (step.kind === 'form') readForm(step);
    flow.error = '';
    if (flow.i === 0) { location.hash = '#/'; return; }
    flow.i -= 1;
    renderFlow();
  };
  app.querySelectorAll('[data-single]').forEach(b => b.onclick = () => {
    flow.answers[step.key] = b.dataset.single;
    flow.error = '';
    flow.i += 1;
    renderFlow();
  });
  app.querySelectorAll('[data-multi]').forEach(b => b.onclick = () => {
    toggleValue(step.key, b.dataset.multi, step.exclusive);
    flow.error = '';
    renderFlow();
  });
  app.querySelectorAll('[data-field]').forEach(b => b.onclick = () => {
    readForm(step);
    toggleValue(b.dataset.field, b.dataset.val);
    renderFlow();
  });
  app.querySelectorAll('[data-rerender]').forEach(el => el.onchange = () => { readForm(step); renderFlow(); });
  app.querySelector('[data-next]')?.addEventListener('click', next);
  app.querySelector('.flow-form')?.addEventListener('submit', e => { e.preventDefault(); next(); });
}

function toggleValue(key, val, exclusive) {
  let sel = flow.answers[key] || [];
  if (sel.includes(val)) sel = sel.filter(x => x !== val);
  else if (exclusive && val === exclusive) sel = [val];
  else sel = [...sel.filter(x => x !== exclusive), val];
  flow.answers[key] = sel;
}

function submitFlow() {
  const f = FLOWS[flow.name];
  const input = { ...f.toInput(flow.answers), channel: 'web form' };
  if (input.hostName) {
    const known = state.cases.find(c => c.hostName && c.hostName.toLowerCase() === input.hostName.toLowerCase());
    input.hostType = known ? known.hostType : 'unknown';
  }
  state.seq += 1;
  const c = buildCase(input, Date.now(), state.seq);
  state.cases.push(c);
  persist();
  flow = null;
  showConfirmation(c);
}

function showConfirmation(c) {
  const sla = slaFor(c);
  const msgs = {
    critical: `<div class="alert alert-critical"><strong>Please get medical help now.</strong> Call <a href="tel:115">115</a> or go to the nearest hospital. Bring the medicine that was prescribed.</div>
      <p>A medical adviser will call you <strong>within 1 hour</strong>. Your report has been sent straight to our Medical Affairs team and senior management.</p>`,
    high: `<div class="alert alert-high"><strong>Please contact your doctor today</strong> before making any change to your diabetes medicine.</div>
      <p>A medical adviser will call you <strong>within 4 hours</strong>.</p>`,
    medium: `<p>Thank you. Our compliance team will review this promotion and ask for it to be removed <strong>within 72 hours</strong>.</p>`,
    low: `<p>Thank you. ${c.type === 'callback' ? 'A customer care adviser will call you back' : 'We will contact you'} <strong>within ${sla.responseH} hours</strong>.</p>`,
  };
  let main = msgs[c.severity];
  const extras = [];
  if (c.type === 'fund') {
    if (c.severity !== 'critical') main = '';
    extras.push(`<p>Your Patient Support Fund application has been received. A case manager will contact you <strong>within 2 working days</strong> to go through your documents. A decision is made within 15 working days.</p>`);
  }
  if (c.type === 'callback') {
    extras.push(`<p>Your preferred time: <strong>${esc(CALL_TIMES[c.callback.time])}</strong>. We will call <strong>${esc(c.phone)}</strong>${c.severity === 'critical' || c.severity === 'high' ? ' as a priority, even outside this time' : ''}.</p>`);
  }
  if (c.anonymous) {
    extras.push(`<p class="note-box">You chose to stay anonymous, so we cannot contact you or show updates under “Track my case”. Thank you for helping us stop misleading promotions.</p>`);
  }
  app.innerHTML = `
  <section class="panel confirm">
    <p class="eyebrow">${esc(CASE_TYPES[c.type])} received</p>
    <h1>Your reference: <span class="ref">${esc(c.id)}</span></h1>
    ${main}
    ${extras.join('')}
    <p class="muted">Keep this reference number. You can also call <a href="tel:18000000">1800 0000</a> and quote it.</p>
    <div class="hero-actions">
      ${c.anonymous ? '' : c.type === 'fund'
        ? `<a class="btn btn-primary" href="#/fund-track?ref=${encodeURIComponent(c.id)}">Track my application</a>`
        : `<a class="btn btn-primary" href="#/track?ref=${encodeURIComponent(c.id)}">Track my case</a>`}
      <a class="btn" href="#/">Back to home</a>
    </div>
    <p class="demo-tip">Demo: <a href="#/staff" data-pending="${esc(c.id)}">open this case in the staff console →</a> to see how it was triaged and escalated.</p>
  </section>`;
  window.scrollTo(0, 0);
}

/* ======================================================================
   PUBLIC – TRACK MY CASE
   ====================================================================== */
function renderTrack(prefill, result) {
  const sample = [...state.cases].reverse().find(c => !c.anonymous && c.phone && c.type === 'fund') ||
    [...state.cases].reverse().find(c => !c.anonymous && c.phone);
  app.innerHTML = `
  <section class="panel track">
    <a class="btn btn-ghost btn-sm" href="#/">← Home</a>
    <h1>Track my case</h1>
    <p class="muted">Enter your reference number and the last 4 digits of the phone number you gave us.</p>
    <form id="trackForm" class="form track-form" novalidate>
      <label>Reference number<input name="ref" value="${esc(prefill)}" placeholder="AUR-2026-0001" autocomplete="off"></label>
      <label>Last 4 digits of your phone<input name="last4" inputmode="numeric" maxlength="4" placeholder="1234"></label>
      <button class="btn btn-primary" type="submit">Show progress</button>
    </form>
    <div id="trackResult">${result || ''}</div>
    ${sample ? `<p class="demo-tip">Demo: try <strong>${sample.id}</strong> with <strong>${digits(sample.phone).slice(-4)}</strong>.</p>` : ''}
  </section>`;
  document.getElementById('trackForm').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const ref = fd.get('ref').trim();
    const last4 = digits(fd.get('last4'));
    const out = document.getElementById('trackResult');
    if (!ref || last4.length !== 4) { out.innerHTML = '<p class="form-error">Please enter the reference number and exactly 4 digits.</p>'; return; }
    const c = getCase(ref);
    if (!c || c.anonymous || !digits(c.phone).endsWith(last4)) {
      out.innerHTML = '<p class="form-error">We could not find a case with these details. Please check them, or call 1800 0000.</p>';
      return;
    }
    out.innerHTML = trackResult(c);
  };
}

function trackResult(c) {
  const m = [['Report received', c.createdAt], ['We contacted you', c.firstResponseAt]];
  if (c.contentReported) m.push(['Misleading promotion removed', c.contentRemovedAt]);
  if (c.type === 'fund') {
    m.push(['Medical review', c.fund.reviewAt]);
    if (c.fund.status === 'not_eligible') m.push(['Decision: not eligible – we will explain other support by phone', c.fund.decidedAt]);
    else { m.push(['Application approved', c.fund.decidedAt]); m.push(['Payment made', c.fund.paidAt]); }
  }
  m.push(['Case closed', c.closedAt]);
  const firstOpen = m.findIndex(x => !x[1]);
  return `
    <div class="track-card">
      <div class="track-head"><div><p class="eyebrow mono">${esc(c.id)}</p><strong>${esc(CASE_TYPES[c.type])}</strong></div><span class="muted small">Received ${fmt(c.createdAt)}</span></div>
      <ol class="milestones">${m.map(([label, t], i) => `
        <li class="${t ? 'done' : i === firstOpen ? 'current' : ''}">
          <span class="dot" aria-hidden="true"></span>
          <span><strong>${esc(label)}</strong><small>${t ? fmt(t) : i === firstOpen ? 'In progress' : 'Not yet'}</small></span>
        </li>`).join('')}</ol>
      ${c.type === 'fund' ? `<a class="btn btn-primary btn-sm" href="#/fund-track?ref=${encodeURIComponent(c.id)}">See full application details →</a>` : ''}
      <p class="muted small">Questions about your case? Call <a href="tel:18000000">1800 0000</a> and quote your reference.</p>
    </div>`;
}

/* ======================================================================
   PUBLIC – TRACK MY SUPPORT FUND APPLICATION
   ====================================================================== */
function addWorkingDays(ts, n) {
  const d = new Date(ts);
  let added = 0;
  while (added < n) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) added++;
  }
  return d.getTime();
}
const fmtDate = t => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/* recommended documents for a fund application */
const KEY_DOCS = ['discharge', 'receipts', 'prescription'];

function fundStages(c) {
  const f = c.fund;
  const contactBy = addWorkingDays(c.createdAt, 2);
  const decisionBy = addWorkingDays(c.createdAt, 15);
  const payBy = f.decidedAt ? addWorkingDays(f.decidedAt, 5) : null;
  const notEligible = f.status === 'not_eligible';
  return [
    { key: 'submitted', label: 'Application received', done: c.createdAt },
    { key: 'contact', label: 'Case manager contacted you', done: c.firstResponseAt, due: contactBy, dueText: 'within 2 working days' },
    { key: 'review', label: 'Independent medical review', done: f.reviewAt, due: null, dueText: 'starts once your documents are checked' },
    { key: 'decision', label: notEligible ? 'Decision: not eligible' : 'Decision', done: f.decidedAt, due: decisionBy, dueText: 'within 15 working days of applying', bad: notEligible },
    ...(notEligible ? [] : [{ key: 'paid', label: 'Payment made', done: f.paidAt, due: payBy, dueText: 'within 5 working days of approval' }]),
  ];
}

function fundNextStep(c) {
  const f = c.fund;
  if (f.status === 'paid') return ['done', 'Payment completed', 'Your support has been paid. If you still need follow-up care, call 1800 0000 – your case stays on record.'];
  if (f.status === 'not_eligible') return ['bad', 'Your application was not approved', 'A case manager will call you to explain the reason and other support we can offer. You can ask for the decision to be reviewed again.'];
  if (f.status === 'approved') return ['ok', 'Approved – payment is being arranged', 'A case manager will call you to agree how you receive the payment. We will never ask for bank details by message or on this website.'];
  if (f.status === 'review') return ['wait', 'An independent doctor is reviewing your documents', 'You do not need to do anything now. If something is missing, we will call you.'];
  if (!c.firstResponseAt) return ['wait', 'Waiting for your case manager to call', 'A case manager will call you within 2 working days to go through your application and documents.'];
  return ['wait', 'We are checking your documents', 'Your case manager has contacted you. Once your documents are complete, your application goes to medical review.'];
}

function renderFundTrack(prefill, caseId) {
  const funds = state.cases.filter(c => c.type === 'fund' && !c.anonymous && c.phone);
  const sample = funds.find(c => c.fund.status === 'review') || funds[funds.length - 1];
  app.innerHTML = `
  <section class="panel track fund-track">
    <a class="btn btn-ghost btn-sm" href="#/">← Home</a>
    <p class="eyebrow">Patient Support Fund</p>
    <h1>Track my application</h1>
    <p class="muted">Enter the reference number of your Support Fund application and the last 4 digits of your phone number.</p>
    <form id="fundTrackForm" class="form track-form" novalidate>
      <label>Reference number<input name="ref" value="${esc(prefill)}" placeholder="AUR-2026-0001" autocomplete="off"></label>
      <label>Last 4 digits of your phone<input name="last4" inputmode="numeric" maxlength="4" placeholder="1234"></label>
      <button class="btn btn-primary" type="submit">Show my application</button>
    </form>
    <div id="fundTrackResult"></div>
    ${sample ? `<p class="demo-tip">Demo: try <strong>${sample.id}</strong> with <strong>${digits(sample.phone).slice(-4)}</strong>. Other stages: ${funds.filter(c => c !== sample).slice(-4).map(c => `${c.id} / ${digits(c.phone).slice(-4)} (${FUND_STATUSES[c.fund.status]})`).join(' · ')}</p>` : ''}
  </section>`;

  const show = c => {
    document.getElementById('fundTrackResult').innerHTML = fundTrackResult(c);
    bindFundUpload(c);
  };
  document.getElementById('fundTrackForm').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const ref = fd.get('ref').trim();
    const last4 = digits(fd.get('last4'));
    const out = document.getElementById('fundTrackResult');
    if (!ref || last4.length !== 4) { out.innerHTML = '<p class="form-error">Please enter the reference number and exactly 4 digits.</p>'; return; }
    const c = getCase(ref);
    if (!c || c.anonymous || !digits(c.phone).endsWith(last4)) {
      out.innerHTML = '<p class="form-error">We could not find an application with these details. Please check them, or call 1800 0000.</p>';
      return;
    }
    if (c.type !== 'fund') {
      out.innerHTML = `<p class="form-error">This reference is not a Support Fund application. <a href="#/track?ref=${encodeURIComponent(c.id)}">Track it under “Track my case”</a>.</p>`;
      return;
    }
    show(c);
  };
  if (caseId) { const c = getCase(caseId); if (c) show(c); }
}

function fundTrackResult(c) {
  const f = c.fund;
  const now = Date.now();
  const stages = fundStages(c);
  const firstOpen = stages.findIndex(s => !s.done);
  const [tone, nextTitle, nextText] = fundNextStep(c);
  const approved = f.approvedAmount ?? (['approved', 'paid'].includes(f.status) ? f.costs : null);
  const have = f.documents || [];
  const missing = KEY_DOCS.filter(k => !have.includes(k));
  const firstName = (c.name || '').split(' ').slice(-1)[0];

  return `
  <div class="track-card fund-card">
    <div class="track-head">
      <div><p class="eyebrow mono">${esc(c.id)}</p><strong>Support Fund application${firstName ? ` · ${esc(firstName)}` : ''}</strong></div>
      <span class="badge fund-badge fb-${f.status}">${esc(FUND_STATUSES[f.status])}</span>
    </div>

    <ol class="fund-steps">
      ${stages.map((st, i) => {
        const cls = st.done ? (st.bad ? 'bad' : 'done') : i === firstOpen ? 'current' : '';
        let when;
        if (st.done) when = fmtDate(st.done);
        else if (st.due) when = (now > st.due && i === firstOpen) ? `<span class="late">Expected ${fmtDate(st.due)} – delayed, we will call you</span>` : `Expected by ${fmtDate(st.due)}`;
        else when = i === firstOpen ? 'In progress' : esc(st.dueText);
        return `<li class="${cls}"><span class="fdot" aria-hidden="true">${st.done ? (st.bad ? '✕' : '✓') : i + 1}</span><span><strong>${esc(st.label)}</strong><small>${when}</small></span></li>`;
      }).join('')}
    </ol>

    <div class="next-box tone-${tone}">
      <strong>${esc(nextTitle)}</strong>
      <p>${esc(nextText)}</p>
    </div>

    <div class="fund-cols">
      <div class="fund-col">
        <h3>Amounts</h3>
        <dl>
          <dt>Costs you declared</dt><dd>${vnd(f.costs)}</dd>
          <dt>Amount approved</dt><dd>${approved != null ? vnd(approved) : '<span class="muted">Not decided yet</span>'}</dd>
          <dt>Amount paid</dt><dd>${f.paidAt ? `${vnd(approved)} <small class="muted">on ${fmtDate(f.paidAt)}</small>` : '<span class="muted">—</span>'}</dd>
        </dl>
        <h3>Support you asked for</h3>
        <ul class="tight">${(f.supportNeeded || []).map(k => `<li>${esc(SUPPORT_ITEMS[k] || k)}</li>`).join('') || '<li class="muted">—</li>'}</ul>
        <p class="muted small">Treatment: ${esc(f.hospitalName || '—')} · ${esc(f.treatmentDate || '—')}</p>
      </div>
      <div class="fund-col">
        <h3>Documents</h3>
        <ul class="doc-list">
          ${Object.entries(DOCUMENTS).map(([k, label]) => {
            const ok = have.includes(k);
            const key = KEY_DOCS.includes(k);
            return `<li class="${ok ? 'ok' : key ? 'miss' : 'opt'}"><span aria-hidden="true">${ok ? '✓' : key ? '!' : '·'}</span>${esc(label)}<small>${ok ? 'Received' : key ? 'Missing' : 'Optional'}</small></li>`;
          }).join('')}
        </ul>
        ${(f.files || []).length ? `<p class="muted small">Files received: ${f.files.map(esc).join(', ')}</p>` : ''}
        ${['paid', 'not_eligible'].includes(f.status) ? '' : `
        <form id="fundUpload" class="upload-box">
          <strong>${missing.length ? 'Send missing documents' : 'Send more documents'}</strong>
          <select name="doc">${Object.entries(DOCUMENTS).map(([k, l]) => `<option value="${k}" ${k === missing[0] ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <input type="file" name="files" multiple accept="image/*,.pdf">
          <button class="btn btn-sm btn-primary" type="submit">Send</button>
          <small class="muted">Demo: only file names are saved. No receipt? Your case manager can help.</small>
        </form>`}
      </div>
    </div>

    <p class="nobank">🔒 We will never ask for bank details by message or on this website. Questions? Call <a href="tel:18000000">1800 0000</a> and quote ${esc(c.id)}.</p>
  </div>`;
}

function bindFundUpload(c) {
  const form = document.getElementById('fundUpload');
  if (!form) return;
  form.onsubmit = e => {
    e.preventDefault();
    const doc = form.elements.doc.value;
    const names = [...form.elements.files.files].map(f => f.name);
    if (!names.length) { form.querySelector('strong').textContent = 'Please choose a file first'; return; }
    const f = c.fund;
    f.documents = Array.from(new Set([...(f.documents || []), doc]));
    f.files = [...(f.files || []), ...names];
    c.log.push({ at: Date.now(), text: `Applicant sent documents online: ${DOCUMENTS[doc]} (${names.join(', ')})` });
    persist();
    document.getElementById('fundTrackResult').innerHTML =
      `<p class="success-msg">Thank you – we received “${esc(DOCUMENTS[doc])}”. Your case manager will check it.</p>` + fundTrackResult(c);
    bindFundUpload(c);
  };
}

/* ======================================================================
   STAFF CONSOLE
   ====================================================================== */
const filters = { severity: 'all', type: 'all', status: 'open', q: '' };

function renderStaff() {
  const alerts = [];
  state.cases.forEach(c => {
    if (c.status === 'resolved') return;
    const od = overdueEscalations(c);
    if (od.length) alerts.push({ level: c.severity, id: c.id, title: `${c.id}: escalation not acknowledged`, detail: `${od.map(e => e.team).join(', ')} · sent ${ago(od[0].at)}` });
    if (mohOverdue(c)) alerts.push({ level: 'critical', id: c.id, title: `${c.id}: Ministry of Health report overdue`, detail: `Due ${RULES.critical.mohH} h after report` });
  });
  const clusters = clusterAlerts();
  const sel = (id, obj, cur, extra = '') => `<select id="${id}"><option value="all">All</option>${extra}${Object.entries(obj).map(([k, v]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${typeof v === 'string' ? v : v.label}</option>`).join('')}</select>`;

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
      <label>Severity ${sel('fSev', RULES, filters.severity)}</label>
      <label>Type ${sel('fType', CASE_TYPES, filters.type)}</label>
      <label>Status
        <select id="fStatus">
          <option value="open" ${filters.status === 'open' ? 'selected' : ''}>Open (not resolved)</option>
          <option value="all" ${filters.status === 'all' ? 'selected' : ''}>All</option>
          ${Object.entries(STATUSES).map(([k, v]) => `<option value="${k}" ${filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </label>
      <label class="grow">Search
        <input id="fQ" placeholder="Reference, name, phone, host…" value="${esc(filters.q)}">
      </label>
    </div>
    <div class="table-wrap"><table class="cases">
      <thead><tr><th>Reference</th><th>Received</th><th>Severity</th><th>Summary</th><th>Host</th><th>Status</th><th>Flags</th></tr></thead>
      <tbody id="caseRows"></tbody>
    </table></div>
  </section>`;

  const order = ['critical', 'high', 'medium', 'low'];
  const draw = () => {
    const q = filters.q.toLowerCase().trim();
    const qd = digits(q);
    const rows = state.cases
      .filter(c => filters.severity === 'all' || c.severity === filters.severity)
      .filter(c => filters.type === 'all' || c.type === filters.type)
      .filter(c => filters.status === 'all' || (filters.status === 'open' ? c.status !== 'resolved' : c.status === filters.status))
      .filter(c => !q || [c.id, c.name, c.hostName, c.province].join(' ').toLowerCase().includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd)))
      .sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity) || b.createdAt - a.createdAt);
    document.getElementById('caseRows').innerHTML = rows.length ? rows.map(c => {
      const flags = [];
      if (overdueEscalations(c).length) flags.push('<span class="flag">Not acknowledged</span>');
      if (responseOverdue(c)) flags.push('<span class="flag">No response</span>');
      if (takedownOverdue(c)) flags.push('<span class="flag">Takedown &gt;72h</span>');
      if (mohOverdue(c)) flags.push('<span class="flag">MoH overdue</span>');
      return `<tr data-open="${c.id}" tabindex="0">
        <td class="mono">${c.id}</td>
        <td>${fmt(c.createdAt)}<br><small class="muted">${ago(c.createdAt)}</small></td>
        <td>${sevBadge(c.severity)}</td>
        <td>${esc(caseSummary(c))}<br><small class="muted">${[displayName(c), c.anonymous ? '' : c.province].filter(Boolean).map(esc).join(' · ')}</small></td>
        <td>${c.hostName ? `${esc(c.hostName)}<br><small class="muted">${HOST_TYPES[c.hostType]}</small>` : '<span class="muted">—</span>'}</td>
        <td>${statusBadge(c.status)}</td>
        <td>${flags.join(' ') || '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="muted">No cases match these filters.</td></tr>';
  };
  draw();

  document.getElementById('fSev').onchange = e => { filters.severity = e.target.value; draw(); };
  document.getElementById('fType').onchange = e => { filters.type = e.target.value; draw(); };
  document.getElementById('fStatus').onchange = e => { filters.status = e.target.value; draw(); };
  document.getElementById('fQ').oninput = e => { filters.q = e.target.value; draw(); };
  document.getElementById('rulesBtn').onclick = showRules;

  if (pendingOpen) { const id = pendingOpen; pendingOpen = null; openCase(id); }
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
    <h3>Call-back requests</h3>
    <ul>
      <li>Triaged with the same rules: “I stopped or reduced my medicine” counts as a medicine change, and “danger signs now” counts as danger.</li>
      <li>Critical and High call-backs are made within 1 h / 4 h, <strong>even outside the preferred time</strong>. Others are called in the time slot the person chose.</li>
    </ul>
    <h3>Patient Support Fund applications</h3>
    <ul>
      <li>Without current danger signs: sent to the <strong>Patient Support Fund team</strong> and Medical Affairs; case manager contacts the applicant within <strong>${FUND_SLA_H} h (2 working days)</strong>.</li>
      <li>With danger signs now: treated as <strong>Critical</strong> and escalated like any other critical case.</li>
      <li>Fund stages: Submitted → Medical review → Approved / Not eligible → Paid. Bank details are never collected online.</li>
    </ul>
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
  const sla = slaFor(c);
  const list = (keys, dict) => keys && keys.length ? keys.map(k => `<li>${esc(dict[k] || k)}</li>`).join('') : '<li class="muted">None reported</li>';
  const mohLine = !c.mohRequired ? '<span class="muted">Not required</span>' :
    c.mohReportedAt ? `Reported ${fmt(c.mohReportedAt)} (${durH(c.mohReportedAt - c.createdAt)} after report)` :
      `<span class="${mohOverdue(c) ? 'text-danger' : ''}">Not yet reported · due ${fmt(c.createdAt + RULES.critical.mohH * HOUR)}</span>`;
  const takedown = !c.contentReported ? '<span class="muted">No content reported</span>' :
    c.contentRemovedAt ? `Removed ${fmt(c.contentRemovedAt)} (${durH(c.contentRemovedAt - c.createdAt)})` :
      `<span class="${takedownOverdue(c) ? 'text-danger' : ''}">Pending · due ${fmt(c.createdAt + TAKEDOWN_H * HOUR)}</span>`;
  const firstResp = c.anonymous ? '<span class="muted">Anonymous – no contact possible</span>' :
    c.firstResponseAt ? `${fmt(c.firstResponseAt)} (${durH(c.firstResponseAt - c.createdAt)})` :
      `<span class="${responseOverdue(c) ? 'text-danger' : ''}">Not yet · target ${sla.responseH} h</span>`;
  const subtitle = c.anonymous ? ['Anonymous report', 'via ' + c.channel] : [REPORTER_TYPES[c.reporterType], c.province, c.phone, 'via ' + c.channel];

  const healthBlock = (c.type === 'health' || c.type === 'fund' || c.type === 'callback') ? `
      <div class="case-block">
        <h3>Health</h3>
        <dl>
          <dt>Medicine</dt><dd>${esc({ no: 'Not changed', reduced: 'Reduced', stopped: 'Stopped', unsure: 'Not sure' }[c.medChange] || '—')}${c.type === 'callback' && medChanged(c) ? ' (stated in call-back reason)' : ''}</dd>
          <dt>Danger signs now</dt><dd>${hasDanger(c) ? '<span class="text-danger">Yes</span>' : 'No'}</dd>
          ${c.type === 'health' ? `<dt>Hospital</dt><dd>${esc({ no: 'No', admitted: 'Admitted', icu: 'Intensive care' }[c.hospital] || '—')}</dd>` : ''}
        </dl>
        ${c.type === 'health' ? `<ul class="tight">${list(c.symptoms, SYMPTOMS)}</ul>` : ''}
      </div>` : '';
  const promoBlock = (c.type === 'health' || c.type === 'content') ? `
      <div class="case-block">
        <h3>Promotion</h3>
        <dl>
          <dt>Host</dt><dd>${esc(c.hostName || '—')} ${c.hostName ? `<small class="muted">(${HOST_TYPES[c.hostType]})</small>` : ''}</dd>
          <dt>Platform</dt><dd>${esc(c.platform || '—')}</dd>
          ${c.link ? `<dt>Link</dt><dd class="break">${esc(c.link)}</dd>` : ''}
          ${c.watchedOn ? `<dt>Watched</dt><dd>${esc(c.watchedOn)}</dd>` : ''}
        </dl>
        <ul class="tight">${list(c.claims, CLAIMS)}</ul>
      </div>` : '';
  const callbackBlock = c.type === 'callback' ? `
      <div class="case-block">
        <h3>Call-back request</h3>
        <dl><dt>Preferred time</dt><dd><strong>${esc(CALL_TIMES[c.callback.time])}</strong></dd></dl>
        <ul class="tight">${list(c.callback.reasons, CALLBACK_REASONS)}</ul>
      </div>` : '';
  let fundBlock = '';
  if (c.type === 'fund') {
    const f = c.fund;
    const btns = {
      submitted: '<button class="btn btn-sm btn-primary" data-fund="review" type="button">Send to medical review</button>',
      review: `<label class="amount-input">Approved amount (VND)<input id="approveAmt" type="number" min="0" step="100000" value="${f.costs || 0}"></label> <button class="btn btn-sm btn-primary" data-fund="approved" type="button">Approve</button> <button class="btn btn-sm" data-fund="not_eligible" type="button">Not eligible</button>`,
      approved: '<button class="btn btn-sm btn-primary" data-fund="paid" type="button">Mark as paid</button>',
    }[f.status] || '';
    fundBlock = `
      <div class="case-block fund-block">
        <h3>Patient Support Fund</h3>
        <div class="fund-status">${Object.entries(FUND_STATUSES).filter(([k]) => f.status === 'not_eligible' ? k !== 'approved' && k !== 'paid' : k !== 'not_eligible').map(([k, v]) => `<span class="fs ${k === f.status ? 'on' : ''}">${v}</span>`).join('<span class="fs-arrow">→</span>')}</div>
        <div class="case-grid tight-grid">
          <dl>
            <dt>Hospital</dt><dd>${esc(f.hospitalName || '—')}</dd>
            <dt>Treatment date</dt><dd>${esc(f.treatmentDate || '—')}</dd>
            <dt>Costs so far</dt><dd>${vnd(f.costs)}</dd>
            ${f.approvedAmount != null ? `<dt>Approved</dt><dd><strong>${vnd(f.approvedAmount)}</strong></dd>` : ''}
          </dl>
          <div>
            <span class="group-label">Treatment</span><ul class="tight">${list(f.treatments, TREATMENTS)}</ul>
          </div>
        </div>
        <div class="case-grid tight-grid">
          <div><span class="group-label">Support needed</span><ul class="tight">${list(f.supportNeeded, SUPPORT_ITEMS)}</ul></div>
          <div><span class="group-label">Documents</span><ul class="tight">${list(f.documents, DOCUMENTS)}</ul>
            ${(f.files || []).length ? `<small class="muted">Files: ${f.files.map(esc).join(', ')}</small>` : ''}</div>
        </div>
        ${btns ? `<div class="action-btns">${btns}</div>` : ''}
      </div>`;
  }

  openModal(`
    <div class="case-head">
      <div>
        <p class="eyebrow mono">${esc(c.id)}</p>
        <h2 id="modalTitle">${esc(displayName(c))} ${c.age ? `<small class="muted">· ${c.age} y</small>` : ''}</h2>
        <p class="muted">${subtitle.filter(Boolean).map(esc).join(' · ')}</p>
      </div>
      <div class="case-badges">${typeBadge(c.type)} ${sevBadge(c.severity)} ${statusBadge(c.status)}</div>
    </div>

    ${callbackBlock}
    ${fundBlock}
    <div class="case-grid">${healthBlock}${promoBlock}</div>

    ${c.description ? `<blockquote>${esc(c.description)}</blockquote>` : ''}

    <div class="case-block">
      <h3>Escalation chain</h3>
      <p class="muted small">Auto-triaged as <strong>${RULES[c.severity].label}</strong>: ${esc(sla.meaning)}.</p>
      <table class="esc-table">
        <thead><tr><th>Team</th><th>Notified</th><th>Acknowledged</th><th></th></tr></thead>
        <tbody>
        ${c.escalations.map((e, i) => `<tr class="${!e.ackAt && Date.now() - e.at > sla.ackH * HOUR ? 'row-danger' : ''}">
          <td>${esc(e.team)}</td>
          <td>${fmt(e.at)}</td>
          <td>${e.ackAt ? `${fmt(e.ackAt)}<br><small class="muted">${esc(e.ackBy)} · ${durH(e.ackAt - e.at)}</small>` : `<span class="${Date.now() - e.at > sla.ackH * HOUR ? 'text-danger' : 'muted'}">Waiting (target ${sla.ackH} h)</span>`}</td>
          <td>${e.ackAt ? '' : `<button class="btn btn-sm btn-primary" data-ack="${i}" type="button">Acknowledge</button>`}</td>
        </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <div class="case-grid">
      <div class="case-block">
        <h3>Follow-up</h3>
        <dl>
          <dt>First response</dt><dd>${firstResp}</dd>
          <dt>Content takedown</dt><dd>${takedown}</dd>
          <dt>Ministry of Health</dt><dd>${mohLine}</dd>
        </dl>
      </div>
      <div class="case-block">
        <h3>Actions</h3>
        <div class="action-btns">
          ${c.firstResponseAt || c.anonymous ? '' : '<button class="btn btn-sm" data-act="respond" type="button">Log first response</button>'}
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
  const refresh = () => {
    persist();
    const scroll = document.getElementById('modal').scrollTop;
    renderStaffBehindModal();
    openCase(id);
    document.getElementById('modal').scrollTop = scroll;
  };

  body.querySelectorAll('[data-ack]').forEach(b => b.onclick = () => {
    const e = c.escalations[Number(b.dataset.ack)];
    e.ackAt = Date.now(); e.ackBy = `${e.team} lead`;
    c.log.push({ at: e.ackAt, text: `Escalation acknowledged by ${e.ackBy}` });
    if (c.status === 'new') c.status = 'in_progress';
    refresh();
  });
  body.querySelectorAll('[data-fund]').forEach(b => b.onclick = () => {
    const now = Date.now(), to = b.dataset.fund, f = c.fund;
    f.status = to;
    if (to === 'review') { f.reviewAt = now; c.log.push({ at: now, text: 'Fund: sent to independent medical review' }); }
    if (to === 'approved') {
      const amt = Number(document.getElementById('approveAmt')?.value);
      f.approvedAmount = amt >= 0 && !Number.isNaN(amt) ? amt : f.costs;
      f.decidedAt = now; c.log.push({ at: now, text: `Fund: application approved (${vnd(f.approvedAmount)})` });
    }
    if (to === 'not_eligible') { f.decidedAt = now; c.log.push({ at: now, text: 'Fund: not eligible – applicant to be called with other support options' }); }
    if (to === 'paid') { f.paidAt = now; c.log.push({ at: now, text: `Fund: payment made (${vnd(f.approvedAmount ?? f.costs)})` }); }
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
    c.closedAt = c.status === 'resolved' ? Date.now() : null;
    c.log.push({ at: Date.now(), text: c.status === 'resolved' ? 'Case closed' : `Status changed to ${STATUSES[c.status]}` });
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

function renderStaffBehindModal() {
  if (!location.hash.startsWith('#/staff')) return;
  const scroll = window.scrollY;
  renderStaff();
  window.scrollTo(0, scroll);
}

/* ======================================================================
   MANAGEMENT DASHBOARD
   ====================================================================== */
function renderDashboard() {
  const cs = state.cases;
  const now = Date.now();
  const since30 = now - 30 * DAY;
  const last30 = cs.filter(c => c.createdAt >= since30);

  const responded = cs.filter(c => c.firstResponseAt);
  const withinResp = responded.filter(c => c.firstResponseAt - c.createdAt <= slaFor(c).responseH * HOUR).length;
  const critResp = responded.filter(c => c.severity === 'critical').map(c => c.firstResponseAt - c.createdAt);

  const critEsc = cs.filter(c => c.severity === 'critical').flatMap(c => c.escalations);
  const critAckOnTime = critEsc.filter(e => e.ackAt && e.ackAt - e.at <= RULES.critical.ackH * HOUR).length;
  const openEsc = cs.filter(c => c.status !== 'resolved').flatMap(c => overdueEscalations(c).map(e => ({ c, e })));

  const contentCases = cs.filter(c => c.contentReported && now - c.createdAt > TAKEDOWN_H * HOUR);
  const removedOnTime = contentCases.filter(c => c.contentRemovedAt && c.contentRemovedAt - c.createdAt <= TAKEDOWN_H * HOUR).length;

  const mohCases = cs.filter(c => c.mohRequired);
  const mohOnTime = mohCases.filter(c => c.mohReportedAt && c.mohReportedAt - c.createdAt <= RULES.critical.mohH * HOUR).length;
  const mohLate = mohCases.filter(mohOverdue);

  // support & call-backs
  const cbWaiting = cs.filter(c => c.type === 'callback' && !c.firstResponseAt && c.status !== 'resolved');
  const funds = cs.filter(c => c.type === 'fund');
  const fWaiting = funds.filter(c => ['submitted', 'review'].includes(c.fund.status));
  const fApproved = funds.filter(c => c.fund.status === 'approved');
  const fPaid = funds.filter(c => c.fund.status === 'paid');
  const paidTotal = fPaid.reduce((s, c) => s + (c.fund.approvedAmount ?? c.fund.costs ?? 0), 0);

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

  const weeks = [];
  for (let w = 7; w >= 0; w--) {
    const end = now - w * 7 * DAY, start = end - 7 * DAY;
    const inW = cs.filter(c => c.createdAt >= start && c.createdAt < end);
    weeks.push({ start, total: inW.length, critical: inW.filter(c => c.severity === 'critical').length });
  }
  const maxW = Math.max(1, ...weeks.map(w => w.total));

  const hostMap = {};
  cs.forEach(c => { if (c.hostName) { const h = hostMap[c.hostName] = hostMap[c.hostName] || { n: 0, type: c.hostType }; h.n++; } });
  const hostsTop = Object.entries(hostMap).sort((a, b) => b[1].n - a[1].n).slice(0, 6);
  const maxH = Math.max(1, ...hostsTop.map(h => h[1].n));
  const withHost = cs.filter(c => c.hostName);
  const affShare = pct(withHost.filter(c => c.hostType === 'affiliate').length, withHost.length);

  const claimCount = {};
  cs.forEach(c => (c.claims || []).forEach(k => claimCount[k] = (claimCount[k] || 0) + 1));
  const claimsTop = Object.entries(claimCount).sort((a, b) => b[1] - a[1]);
  const maxC = Math.max(1, ...claimsTop.map(c => c[1]));

  const sevCounts = Object.keys(RULES).map(k => [k, last30.filter(c => c.severity === k).length]);
  const clusters = clusterAlerts();

  const stat = (n, label, warn, href) => `<a class="stat ${warn ? 'stat-warn' : ''}" href="${href || '#/staff'}"><strong>${n}</strong><span>${label}</span></a>`;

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
      ${openEsc.slice(0, 6).map(({ c, e }) => `<a class="alert-item lvl-${c.severity}" href="#/staff" data-pending="${c.id}"><strong>${c.id} · ${esc(e.team)} has not acknowledged</strong><span>${RULES[c.severity].label} · ${esc(CASE_TYPES[c.type])} · sent ${ago(e.at)}</span></a>`).join('')}
      ${mohLate.map(c => `<a class="alert-item lvl-critical" href="#/staff" data-pending="${c.id}"><strong>${c.id} · MoH report overdue</strong><span>Serious case reported ${ago(c.createdAt)}</span></a>`).join('')}
    </div>
  </section>` : ''}

  <section class="kpis">
    ${kpi('Hotline response time', `${respPct}%`, 'call-back within SLA', respPct >= 90, `Median critical call-back: ${medCrit != null ? durH(medCrit) : '—'} · ${responded.length} responded`)}
    ${kpi('Critical cases escalated on time', `${ackPct}%`, `acknowledged ≤ ${RULES.critical.ackH} h`, ackPct >= 95, `${openEsc.length} escalation(s) still waiting`)}
    ${kpi('Misleading content removed ≤ 72 h', `${tdPct}%`, '≥ 90% within 72 h', tdPct >= 90, `${contentCases.length} promotions reported (older than 72 h)`)}
    ${kpi('MoH reports on time', `${mohPct}%`, `100% within ${RULES.critical.mohH} h`, mohPct === 100, `${mohCases.length} serious cases · ${mohLate.length} overdue`)}
  </section>

  <section class="panel support-panel">
    <h2>Patient support &amp; call-backs</h2>
    <div class="stats">
      ${stat(cbWaiting.length, 'Call-backs waiting', cbWaiting.length > 0)}
      ${stat(funds.length, 'Fund applications')}
      ${stat(fWaiting.length, 'Waiting for review / decision', fWaiting.length > 0)}
      ${stat(fApproved.length, 'Approved, not yet paid', fApproved.length > 0)}
      ${stat(fPaid.length, `Paid · est. ${vnd(paidTotal)}`)}
    </div>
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
  const funds = state.cases.filter(c => c.type === 'fund');
  const fCount = s => funds.filter(c => c.fund.status === s).length;
  const paidTotal = funds.filter(c => c.fund.status === 'paid').reduce((s, c) => s + (c.fund.approvedAmount ?? c.fund.costs ?? 0), 0);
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

4. Patient Support Fund (since opening)
   - Applications: ${funds.length}
   - Submitted / under medical review: ${fCount('submitted')} / ${fCount('review')}
   - Approved (awaiting payment): ${fCount('approved')}
   - Not eligible: ${fCount('not_eligible')}
   - Paid: ${fCount('paid')} (estimated total ${vnd(paidTotal)})

5. Actions taken
   - 24/7 Patient Safety Line, call-back service and online reporting
   - Automatic escalation of serious cases to Medical Affairs, Country Manager, Legal
   - Safety message on all channels: do not stop diabetes medicine
   - Patient Support Fund open for medical costs

(Generated by the hotline system – figures are fictional demo data.)`;
  openModal(`
    <h2 id="modalTitle">Ministry of Health summary</h2>
    <p class="muted">Draft generated from hotline data for the last 30 days. Review before sending.</p>
    <pre class="report">${esc(text)}</pre>
    <button class="btn btn-primary" id="copyMoh" type="button">Copy text</button>`);
  document.getElementById('copyMoh').onclick = async e => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied ✓'; }
    catch { e.target.textContent = 'Select the text and copy manually'; }
  };
}

/* ---------- modal ---------- */
function openModal(html) {
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modal').hidden = false;
  document.body.classList.add('no-scroll');
}
function closeModal() {
  const m = document.getElementById('modal');
  if (m.hidden) return;
  m.hidden = true;
  document.body.classList.remove('no-scroll');
}

/* ---------- large text ---------- */
const textBtn = document.getElementById('textSize');
function applyTextSize(on) {
  document.documentElement.classList.toggle('large-text', on);
  textBtn.setAttribute('aria-pressed', String(on));
  try { localStorage.setItem('aurelle-large-text', on ? '1' : '0'); } catch (e) { /* ignore */ }
}
textBtn.onclick = () => applyTextSize(!document.documentElement.classList.contains('large-text'));
applyTextSize(localStorage.getItem('aurelle-large-text') === '1');

document.getElementById('resetDemo').addEventListener('click', () => {
  if (confirm('Reset all demo data? Reports you added will be removed.')) {
    state = resetState();
    route();
  }
});

route();
