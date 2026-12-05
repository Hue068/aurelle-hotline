# Aurelle Patient Safety Line – academic prototype

A web prototype of a patient safety hotline and escalation system, built for the **Aurelle Nutrition / GlucoCare** university case study.
Aurelle Nutrition and all data in this prototype are **fictional**. This is not a real service.

## The problem it addresses

In the case, the hotline received complaints about health claims but they were **not passed on to management**.
The company had a channel to receive information, but the alerts did not reach the people who could make decisions.
The prototype shows how to close that gap:

1. **Public site**: hotline number, safety message ("GlucoCare is a food, not a medicine – do not stop your diabetes medicine"), online report form, Patient Support Fund information.
2. **Staff console**: every report is **triaged automatically** (Critical / High / Medium / Low) and **escalated automatically** to named teams. An escalation stays on the "Needs action now" list until someone acknowledges it.
3. **Management dashboard**: KPIs (response time, critical escalations on time, misleading content removed within 72 h, Ministry of Health reports on time), pattern alerts (same host reported repeatedly, cluster of critical cases), and a draft Ministry of Health summary.

## Demo script (about 2 minutes)

1. **Public site** → *Report online* → choose medicine **Stopped**, tick **Confusion**, host `@vy.healthy.live`, fill name/phone, tick consent → *Send report*.
2. On the confirmation page click **See this case in the staff console** → the case is already **Critical** and sent to Medical Affairs, Country Manager and Legal.
3. Click **Acknowledge** → the alert disappears from "Needs action now".
4. Open the **Management dashboard** → KPIs and alerts update; click **Ministry of Health summary**.
5. Use **Reset demo data** (footer) to start again.

## Assumptions (proposed by the student, not from the case)

| Item | Value used |
|---|---|
| Hotline number | 1800 0000 (placeholder) |
| Critical: acknowledge / call back / report to MoH | 1 h / 1 h / 24 h |
| High: acknowledge / call back | 4 h / 4 h |
| Misleading content removal | within 72 h |
| Pattern alert: same host | 3+ reports in 7 days |
| Safety signal to Country Manager & HQ | 5+ critical cases in 7 days |
| Patient Support Fund timelines and coverage | see public site |
| Demo cases, names, hosts | randomly generated, fictional |

## Technical notes

- Plain HTML, CSS and JavaScript. No build step, no dependencies.
- Data is stored in the browser (`localStorage`), so each visitor sees their own copy of the demo data.
- Deploy on Vercel: *Add New → Project → Import this repository → Deploy* (framework preset: **Other**, no build command).
- Run locally: open `index.html` in a browser.
