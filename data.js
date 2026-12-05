/* Data layer: rules, triage, storage and fictional seed data. */

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const STORE_KEY = 'aurelle-hotline-v3';

/* Escalation rules (proposed for the case study, not taken from the case). */
const RULES = {
  critical: {
    label: 'Critical',
    teams: ['Medical Affairs', 'Country Manager', 'Legal & Regulatory'],
    responseH: 1,
    ackH: 1,
    mohH: 24,
    meaning: 'Hospitalised, in ICU, or changed diabetes medicine AND has danger signs',
  },
  high: {
    label: 'High',
    teams: ['Medical Affairs', 'Customer Care'],
    responseH: 4,
    ackH: 4,
    mohH: null,
    meaning: 'Stopped or reduced diabetes medicine, OR has danger signs (without both together)',
  },
  medium: {
    label: 'Medium',
    teams: ['Marketing Compliance', 'Lotus Reach (agency)'],
    responseH: 24,
    ackH: 24,
    mohH: null,
    meaning: 'Misleading livestream or advert reported, no health impact',
  },
  low: {
    label: 'Low',
    teams: ['Customer Care'],
    responseH: 24,
    ackH: 24,
    mohH: null,
    meaning: 'General question, call-back without risk, or other feedback',
  },
};

const FUND_SLA_H = 48; // Support Fund: case manager contacts applicant within 2 working days
const TAKEDOWN_H = 72; // misleading content must be removed within 72 hours

const CLUSTER = {
  hostReports: 3,   // same host reported 3+ times in the window → alert
  windowDays: 7,
  criticalSignal: 5 // 5+ critical cases in the window → safety signal to Country Manager & HQ
};

const CASE_TYPES = {
  health: 'Health problem',
  content: 'Misleading promotion',
  callback: 'Call-back request',
  fund: 'Support Fund application',
};

const DANGER_SYMPTOMS = ['very_high_glucose', 'extreme_thirst', 'vomiting', 'confusion', 'fainting'];

const SYMPTOMS = {
  very_high_glucose: 'Very high blood sugar reading',
  extreme_thirst: 'Extreme thirst / passing urine often',
  vomiting: 'Nausea or vomiting',
  confusion: 'Confusion or unusual drowsiness',
  fainting: 'Fainting',
  tiredness: 'Tiredness or blurred vision',
};

const CLAIMS = {
  controls_sugar: '"Controls blood sugar"',
  repairs_pancreas: '"Repairs the pancreas"',
  reduces_medicine: '"Reduces the need for medicine"',
  replaces_pills: '"Replaces the pills"',
  trusted_doctors: '"Trusted by doctors"',
  dressed_doctor: 'Host dressed as doctor / pharmacist',
  pressure: 'Countdown / "almost sold out" pressure',
  testimonial: 'Story of someone who stopped their pills',
};

const PLATFORMS = ['TikTok Shop', 'Shopee Live', 'Facebook Live', 'Pharmacy / in store', 'Other'];

const HOST_TYPES = {
  lead: 'Lead host (contracted)',
  affiliate: 'Affiliate (no contract)',
  unknown: 'Unknown',
};

const REPORTER_TYPES = {
  patient: 'Patient',
  family: 'Family member / carer',
  professional: 'Doctor / pharmacist',
  other: 'Other',
};

const STATUSES = {
  new: 'New',
  in_progress: 'In progress',
  escalated: 'Escalated',
  resolved: 'Resolved',
};

const CALLBACK_REASONS = {
  stopped_med: 'I stopped or reduced my medicine',
  feel_unwell: 'I feel unwell',
  product_question: 'Question about GlucoCare',
  fund_help: 'Help with the Support Fund',
  report_seller: 'Report a seller',
  other: 'Something else',
};

const CALL_TIMES = {
  asap: 'As soon as possible',
  morning: 'Morning (8:00–12:00)',
  afternoon: 'Afternoon (12:00–17:00)',
  evening: 'Evening (17:00–21:00)',
};
const CALL_TIMES_SHORT = { asap: 'ASAP', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

const TREATMENTS = {
  emergency: 'Emergency room visit',
  admitted: 'Admitted to hospital',
  icu: 'Intensive care (ICU)',
  clinic: 'Clinic / doctor visit',
  tests: 'Blood tests',
};

const SUPPORT_ITEMS = {
  hospital_costs: 'Hospital / emergency costs',
  followup: 'Follow-up doctor visits & tests',
  supplies: 'Glucose testing supplies (3 months)',
  transport: 'Transport to follow-up visits',
};

const DOCUMENTS = {
  discharge: 'Hospital discharge paper',
  receipts: 'Medical receipts / invoices',
  prescription: 'Prescription from your doctor',
  livestream: 'Livestream screenshot or link',
  purchase: 'Proof of purchase (optional)',
};

const FUND_STATUSES = {
  submitted: 'Submitted',
  review: 'Medical review',
  approved: 'Approved',
  not_eligible: 'Not eligible',
  paid: 'Paid',
};

/* ---------- triage ---------- */
function hasDanger(c) {
  return c.dangerNow === true || (c.symptoms || []).some(s => DANGER_SYMPTOMS.includes(s));
}
function medChanged(c) {
  return c.medChange === 'stopped' || c.medChange === 'reduced' ||
    ((c.callback && c.callback.reasons) || []).includes('stopped_med');
}

function triage(c) {
  const danger = hasDanger(c);
  const changed = medChanged(c);
  if (c.type === 'fund') return danger ? 'critical' : 'low';
  if (c.hospital === 'admitted' || c.hospital === 'icu' || (changed && danger)) return 'critical';
  if (changed || danger) return 'high'; // danger signs alone are at least High
  if ((c.claims || []).length || c.type === 'content') return 'medium';
  return 'low';
}

/* SLA for a case: severity rule, with an override for routine fund applications */
function slaFor(c) {
  const r = RULES[c.severity];
  if (c.type === 'fund' && c.severity !== 'critical') {
    return {
      ...r,
      teams: ['Patient Support Fund team', 'Medical Affairs'],
      responseH: FUND_SLA_H,
      ackH: 24,
      mohH: null,
      meaning: 'Support Fund application, no current danger signs',
    };
  }
  return r;
}

function buildCase(input, createdAt, seq) {
  const severity = triage(input);
  const base = { ...input, severity };
  const sla = slaFor(base);
  const year = new Date(createdAt).getFullYear();
  const c = {
    reporterType: 'other',
    name: '', phone: '', province: '',
    anonymous: false,
    medChange: 'no', symptoms: [], dangerNow: false, hospital: 'no',
    platform: '', hostName: '', hostType: 'unknown', link: '', claims: [], description: '',
    channel: 'web form',
    ...base,
    id: `AUR-${year}-${String(seq).padStart(4, '0')}`,
    createdAt,
    status: severity === 'critical' ? 'escalated' : 'new',
    escalations: sla.teams.map(team => ({ team, at: createdAt, ackAt: null, ackBy: null })),
    firstResponseAt: null,
    contentReported: !!(input.hostName || (input.claims || []).length),
    contentRemovedAt: null,
    mohRequired: !!sla.mohH,
    mohReportedAt: null,
    closedAt: null,
    log: [
      { at: createdAt, text: `${CASE_TYPES[input.type] || 'Report'} received via ${input.channel || 'web form'}` },
      { at: createdAt, text: `Auto-triaged as ${RULES[severity].label.toUpperCase()} → notified: ${sla.teams.join(', ')}` },
    ],
  };
  if (c.type === 'fund') {
    c.fund = { status: 'submitted', reviewAt: null, decidedAt: null, paidAt: null, ...(input.fund || {}) };
  }
  return c;
}

/* ---------- storage ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  const s = seedState();
  saveState(s);
  return s;
}
function saveState(s) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
}
function resetState() {
  localStorage.removeItem(STORE_KEY);
  return loadState();
}

/* ---------- fictional seed data ---------- */
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedState() {
  const r = rng(20261205);
  const pick = arr => arr[Math.floor(r() * arr.length)];
  const some = (arr, min, max) => {
    const n = min + Math.floor(r() * (max - min + 1));
    return [...arr].sort(() => r() - 0.5).slice(0, n);
  };
  const now = Date.now();

  const names = ['Nguyen Thi Hoa', 'Tran Van Binh', 'Le Thi Mai', 'Pham Van Duc', 'Vo Thi Lan', 'Hoang Van Nam',
    'Dang Thi Thu', 'Bui Van Long', 'Do Thi Hanh', 'Ngo Van Tuan', 'Duong Thi Kim', 'Ly Van Phuc',
    'Truong Thi Nga', 'Phan Van Hieu', 'Huynh Thi Yen', 'Vu Van Khoa'];
  const provinces = ['Ho Chi Minh City', 'Ho Chi Minh City', 'Ho Chi Minh City', 'Hanoi', 'Binh Duong', 'Dong Nai', 'Can Tho', 'Da Nang', 'Hai Phong'];
  const hosts = [
    { name: '@vy.healthy.live', type: 'lead' },
    { name: '@chi.lan.khoe', type: 'affiliate' },
    { name: '@duocsi.minh.review', type: 'affiliate' },
    { name: '@bac.si.tam.official', type: 'affiliate' },
    { name: '@me.an.lanh', type: 'affiliate' },
    { name: '@hoang.deal.daily', type: 'affiliate' },
    { name: '@thuthao.live', type: 'lead' },
    { name: '@suckhoe.vang.shop', type: 'affiliate' },
  ];
  const livePlatforms = ['TikTok Shop', 'TikTok Shop', 'Shopee Live', 'Facebook Live'];
  const claimKeys = Object.keys(CLAIMS);
  const phone = () => '09' + Math.floor(10000000 + r() * 89999999);

  const cases = [];

  /* simulate staff follow-up on a case */
  function progress(c, opts = {}) {
    const sla = slaFor(c);
    const age = now - c.createdAt;
    const createdAt = c.createdAt;

    if (!c.anonymous) {
      const slow = r() < 0.18;
      const respH = slow ? sla.responseH * (1.5 + r() * 3) : sla.responseH * (0.15 + r() * 0.8);
      if (age > respH * HOUR && !opts.noResponse) {
        c.firstResponseAt = createdAt + respH * HOUR;
        c.log.push({ at: c.firstResponseAt, text: 'First response: adviser contacted reporter' });
        if (c.status === 'new') c.status = 'in_progress';
      }
    }

    c.escalations.forEach(e => {
      const leaveOpen = age < 4 * DAY && (c.severity === 'critical' || c.severity === 'high') && r() < 0.45;
      if (leaveOpen) return;
      const ackH = sla.ackH * (r() < 0.15 ? 1.5 + r() * 2 : 0.1 + r() * 0.8);
      if (age > ackH * HOUR) {
        e.ackAt = createdAt + ackH * HOUR;
        e.ackBy = `${e.team} lead`;
        c.log.push({ at: e.ackAt, text: `Escalation acknowledged by ${e.ackBy}` });
      }
    });

    if (c.contentReported) {
      const tH = r() < 0.22 ? 80 + r() * 100 : 8 + r() * 60;
      if (age > tH * HOUR && r() < 0.92) {
        c.contentRemovedAt = createdAt + tH * HOUR;
        c.log.push({ at: c.contentRemovedAt, text: `Content removal confirmed (platform/agency) for ${c.hostName || 'reported promotion'}` });
      }
    }

    if (c.mohRequired) {
      const mH = r() < 0.12 ? 30 + r() * 30 : 4 + r() * 18;
      if (age > mH * HOUR && r() < 0.9) {
        c.mohReportedAt = createdAt + mH * HOUR;
        c.log.push({ at: c.mohReportedAt, text: 'Serious case reported to Ministry of Health' });
      }
    }

    if (opts.close || (opts.close !== false && age > 12 * DAY && r() < 0.8)) {
      c.status = 'resolved';
      c.closedAt = Math.min(now - HOUR, createdAt + (6 + r() * 5) * DAY);
      c.log.push({ at: c.closedAt, text: 'Case closed' });
    }
  }

  /* 38 health / content / general cases */
  for (let i = 0; i < 38; i++) {
    const ageDays = Math.pow(r(), 1.4) * 49;
    const createdAt = now - ageDays * DAY - r() * 6 * HOUR;
    const roll = r();
    const scenario = roll < 0.27 ? 'critical' : roll < 0.57 ? 'high' : roll < 0.9 ? 'medium' : 'low';
    const host = r() < 0.55 ? hosts[Math.floor(r() * 3)] : pick(hosts);

    const input = {
      reporterType: pick(['patient', 'family', 'family', 'professional']),
      type: 'health',
      name: pick(names),
      phone: phone(),
      province: pick(provinces),
      age: 48 + Math.floor(r() * 32),
      medChange: 'no',
      symptoms: [],
      hospital: 'no',
      platform: pick(livePlatforms),
      hostName: host.name,
      hostType: host.type,
      claims: some(claimKeys, 1, 4),
      description: '',
      channel: r() < 0.6 ? 'hotline call' : 'web form',
    };

    if (scenario === 'critical') {
      input.medChange = r() < 0.7 ? 'stopped' : 'reduced';
      input.symptoms = some(DANGER_SYMPTOMS, 1, 3);
      input.hospital = r() < 0.2 ? 'icu' : r() < 0.75 ? 'admitted' : 'no';
      input.reporterType = r() < 0.4 ? 'professional' : 'family';
      input.description = pick([
        'Mother stopped her diabetes pills after watching the livestream. Admitted with very high blood sugar.',
        'Patient believed the milk could replace metformin. Brought to emergency confused and dehydrated.',
        'Doctor reporting: patient reduced insulin because host said GlucoCare controls blood sugar.',
        'Father drank GlucoCare instead of taking medicine for 3 weeks. Now in hospital.',
      ]);
    } else if (scenario === 'high') {
      input.medChange = r() < 0.5 ? 'stopped' : 'reduced';
      input.symptoms = r() < 0.5 ? ['tiredness'] : [];
      input.description = pick([
        'Stopped taking pills last week because the host said the milk repairs the pancreas.',
        'Reduced medicine by half. No symptoms yet but family is worried.',
        'Saw the story about the host’s mother and stopped my tablets.',
      ]);
    } else if (scenario === 'medium') {
      input.type = 'content';
      input.reporterType = pick(['patient', 'family', 'professional', 'other']);
      if (r() < 0.3) { input.anonymous = true; input.name = ''; input.phone = ''; input.province = ''; }
      input.description = pick([
        'Host dressed in a white coat saying GlucoCare replaces the pills.',
        'Livestream with countdown timer claiming doctors recommend it instead of medicine.',
        'Pharmacist here – this livestream tells people to cut their medicine.',
      ]);
    } else {
      input.claims = [];
      input.hostName = '';
      input.hostType = 'unknown';
      input.platform = '';
      input.description = pick([
        'Is GlucoCare safe to drink together with my medicine?',
        'Want to know if I can return unopened tins.',
      ]);
    }

    const c = buildCase(input, createdAt, i + 1);
    progress(c);
    cases.push(c);
  }

  /* 4 call-back requests */
  const callbacks = [
    { ageH: 2, reasons: ['stopped_med'], time: 'evening', danger: false, respond: false },
    { ageH: 5, reasons: ['product_question'], time: 'morning', danger: false, respond: false },
    { ageH: 30, reasons: ['feel_unwell', 'stopped_med'], time: 'asap', danger: true, respond: true },
    { ageH: 150, reasons: ['fund_help'], time: 'afternoon', danger: false, respond: true, close: true },
  ];
  callbacks.forEach((cb, k) => {
    const createdAt = now - cb.ageH * HOUR;
    const c = buildCase({
      type: 'callback',
      reporterType: pick(['patient', 'family']),
      name: pick(names), phone: phone(), province: pick(provinces),
      dangerNow: cb.danger,
      callback: { reasons: cb.reasons, time: cb.time },
      channel: 'web form',
    }, createdAt, 100 + k);
    progress(c, { noResponse: !cb.respond, close: cb.close ? true : false });
    cases.push(c);
  });

  /* 4 Support Fund applications at different stages */
  const funds = [
    { ageD: 1.5, status: 'submitted', costs: 6800000, treat: ['emergency', 'tests'] },
    { ageD: 6, status: 'review', costs: 18500000, treat: ['admitted', 'tests'] },
    { ageD: 11, status: 'approved', costs: 42000000, treat: ['admitted', 'icu'] },
    { ageD: 17, status: 'paid', costs: 9600000, treat: ['emergency', 'clinic'] },
  ];
  const hospitals = ['Cho Ray Hospital', 'People’s Hospital 115', 'Thong Nhat Hospital', 'Bach Mai Hospital'];
  funds.forEach((f, k) => {
    const createdAt = now - f.ageD * DAY;
    const c = buildCase({
      type: 'fund',
      reporterType: pick(['patient', 'family']),
      name: pick(names), phone: phone(), province: pick(provinces),
      medChange: r() < 0.6 ? 'stopped' : 'reduced',
      fund: {
        treatments: f.treat,
        hospitalName: hospitals[k],
        treatmentDate: new Date(createdAt - (3 + k * 4) * DAY).toISOString().slice(0, 10),
        costs: f.costs,
        supportNeeded: ['hospital_costs', 'followup', ...(k % 2 ? ['supplies'] : [])],
        documents: k === 0 ? ['discharge'] : ['discharge', 'receipts', ...(k > 1 ? ['prescription', 'livestream'] : [])],
        files: ['discharge_paper.jpg', 'receipt_01.jpg'],
      },
      channel: 'web form',
    }, createdAt, 200 + k);
    progress(c, { close: false });
    const fd = c.fund;
    if (f.status !== 'submitted') {
      // case manager calls before the medical review starts
      c.log = c.log.filter(l => !l.text.startsWith('First response'));
      c.firstResponseAt = createdAt + (6 + k * 5) * HOUR;
      c.log.push({ at: c.firstResponseAt, text: 'First response: case manager called applicant' });
      if (c.status === 'new') c.status = 'in_progress';
    }
    if (['review', 'approved', 'paid'].includes(f.status)) {
      fd.reviewAt = createdAt + 2 * DAY; c.log.push({ at: fd.reviewAt, text: 'Fund: sent to independent medical review' });
    }
    if (['approved', 'paid'].includes(f.status)) {
      fd.approvedAmount = f.status === 'approved' ? Math.round(f.costs * 0.9 / 100000) * 100000 : f.costs;
      fd.decidedAt = createdAt + 8 * DAY; c.log.push({ at: fd.decidedAt, text: `Fund: application approved (${fd.approvedAmount.toLocaleString('en-US')} VND)` });
    }
    if (f.status === 'paid') {
      fd.paidAt = createdAt + 12 * DAY; c.log.push({ at: fd.paidAt, text: 'Fund: payment made' });
      c.status = 'resolved'; c.closedAt = createdAt + 13 * DAY; c.log.push({ at: c.closedAt, text: 'Case closed' });
    }
    fd.status = f.status;
    cases.push(c);
  });

  cases.forEach(c => c.log.sort((a, b) => a.at - b.at));
  cases.sort((a, b) => a.createdAt - b.createdAt);
  const year = new Date(now).getFullYear();
  cases.forEach((c, i) => { c.id = `AUR-${year}-${String(i + 1).padStart(4, '0')}`; });
  return { cases, seq: cases.length, seededAt: now };
}
