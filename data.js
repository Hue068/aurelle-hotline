/* Data layer: rules, triage, storage and fictional seed data. */

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const STORE_KEY = 'aurelle-hotline-v1';

/* Escalation rules (proposed for the case study, not taken from the case). */
const RULES = {
  critical: {
    label: 'Critical',
    teams: ['Medical Affairs', 'Country Manager', 'Legal & Regulatory'],
    responseH: 1,
    ackH: 1,
    mohH: 24,
    meaning: 'Hospitalised, in ICU, or changed diabetes medicine AND has danger symptoms',
  },
  high: {
    label: 'High',
    teams: ['Medical Affairs', 'Customer Care'],
    responseH: 4,
    ackH: 4,
    mohH: null,
    meaning: 'Stopped or reduced diabetes medicine after a GlucoCare promotion, no danger symptoms yet',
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
    meaning: 'General question or other feedback',
  },
};

const TAKEDOWN_H = 72; // misleading content must be removed within 72 hours

const CLUSTER = {
  hostReports: 3,   // same host reported 3+ times in the window → alert
  windowDays: 7,
  criticalSignal: 5 // 5+ critical cases in the window → safety signal to Country Manager & HQ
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

function triage(c) {
  const changed = c.medChange === 'stopped' || c.medChange === 'reduced';
  const danger = (c.symptoms || []).some(s => DANGER_SYMPTOMS.includes(s));
  if (c.hospital === 'admitted' || c.hospital === 'icu' || (changed && danger)) return 'critical';
  if (changed) return 'high';
  if ((c.claims || []).length || c.type === 'content') return 'medium';
  return 'low';
}

function buildCase(input, createdAt, seq) {
  const severity = triage(input);
  const rule = RULES[severity];
  const year = new Date(createdAt).getFullYear();
  const c = {
    ...input,
    id: `AUR-${year}-${String(seq).padStart(4, '0')}`,
    createdAt,
    severity,
    status: severity === 'critical' ? 'escalated' : 'new',
    escalations: rule.teams.map(team => ({ team, at: createdAt, ackAt: null, ackBy: null })),
    firstResponseAt: null,
    contentReported: !!(input.hostName || (input.claims || []).length),
    contentRemovedAt: null,
    mohRequired: !!rule.mohH,
    mohReportedAt: null,
    notes: [],
    log: [
      { at: createdAt, text: `Report received via ${input.channel || 'web form'}` },
      { at: createdAt, text: `Auto-triaged as ${rule.label.toUpperCase()} → notified: ${rule.teams.join(', ')}` },
    ],
  };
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
  const platforms = ['TikTok Shop', 'TikTok Shop', 'Shopee Live', 'Facebook Live'];
  const claimKeys = Object.keys(CLAIMS);

  const cases = [];
  const N = 38;
  for (let i = 0; i < N; i++) {
    // more reports in recent weeks (the crisis grows)
    const ageDays = Math.pow(r(), 1.4) * 49;
    const createdAt = now - ageDays * DAY - r() * 6 * HOUR;
    const roll = r();
    const scenario = roll < 0.27 ? 'critical' : roll < 0.57 ? 'high' : roll < 0.9 ? 'medium' : 'low';
    // concentrate reports on a few hosts
    const host = r() < 0.55 ? hosts[Math.floor(r() * 3)] : pick(hosts);

    let input = {
      reporterType: pick(['patient', 'family', 'family', 'professional']),
      type: 'health',
      name: pick(names),
      phone: '09' + Math.floor(10000000 + r() * 89999999),
      province: pick(provinces),
      age: 48 + Math.floor(r() * 32),
      takesMedicine: 'yes',
      medChange: 'no',
      symptoms: [],
      hospital: 'no',
      platform: pick(platforms),
      hostName: host.name,
      hostType: host.type,
      link: '',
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
      input.takesMedicine = '';
      input.description = pick([
        'Host dressed in a white coat saying GlucoCare replaces the pills.',
        'Livestream with countdown timer claiming doctors recommend it instead of medicine.',
        'Pharmacist here – this livestream tells people to cut their medicine.',
      ]);
    } else {
      input.type = 'health';
      input.medChange = 'no';
      input.claims = [];
      input.hostName = '';
      input.hostType = 'unknown';
      input.description = pick([
        'Is GlucoCare safe to drink together with my medicine?',
        'Want to know if I can return unopened tins.',
      ]);
    }

    const c = buildCase(input, createdAt, i + 1);
    const rule = RULES[c.severity];
    const age = now - createdAt;

    // first response
    const slow = r() < 0.18;
    const respH = slow ? rule.responseH * (1.5 + r() * 3) : rule.responseH * (0.15 + r() * 0.8);
    if (age > respH * HOUR) {
      c.firstResponseAt = createdAt + respH * HOUR;
      c.log.push({ at: c.firstResponseAt, text: 'First response: adviser contacted reporter' });
      if (c.status === 'new') c.status = 'in_progress';
    }

    // acknowledgements (a few recent critical/high ones left unacknowledged on purpose)
    c.escalations.forEach(e => {
      const leaveOpen = age < 4 * DAY && (c.severity === 'critical' || c.severity === 'high') && r() < 0.45;
      if (leaveOpen) return;
      const ackH = rule.ackH * (r() < 0.15 ? 1.5 + r() * 2 : 0.1 + r() * 0.8);
      if (age > ackH * HOUR) {
        e.ackAt = createdAt + ackH * HOUR;
        e.ackBy = `${e.team} lead`;
        c.log.push({ at: e.ackAt, text: `Escalation acknowledged by ${e.ackBy}` });
      }
    });

    // content takedown
    if (c.contentReported) {
      const tH = r() < 0.22 ? 80 + r() * 100 : 8 + r() * 60;
      if (age > tH * HOUR && r() < 0.92) {
        c.contentRemovedAt = createdAt + tH * HOUR;
        c.log.push({ at: c.contentRemovedAt, text: `Content removal confirmed (platform/agency) for ${c.hostName}` });
      }
    }

    // Ministry of Health report
    if (c.mohRequired) {
      const mH = r() < 0.12 ? 30 + r() * 30 : 4 + r() * 18;
      if (age > mH * HOUR && r() < 0.9) {
        c.mohReportedAt = createdAt + mH * HOUR;
        c.log.push({ at: c.mohReportedAt, text: 'Serious case reported to Ministry of Health' });
      }
    }

    if (age > 12 * DAY && r() < 0.8) {
      c.status = 'resolved';
      c.log.push({ at: createdAt + (6 + r() * 5) * DAY, text: 'Case closed' });
    }

    c.log.sort((a, b) => a.at - b.at);
    cases.push(c);
  }

  cases.sort((a, b) => a.createdAt - b.createdAt);
  const year = new Date(now).getFullYear();
  cases.forEach((c, i) => { c.id = `AUR-${year}-${String(i + 1).padStart(4, '0')}`; });
  return { cases, seq: cases.length, seededAt: now };
}
