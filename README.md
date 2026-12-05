# Aurelle Patient Safety Line – academic prototype

A web prototype of a patient safety hotline and escalation system, built for the **Aurelle Nutrition / GlucoCare** university case study.
Aurelle Nutrition and all data in this prototype are **fictional**. This is not a real service.

## The problem it addresses

In the case, the hotline received complaints about health claims but they were **not passed on to management**.
The company had a channel to receive information, but the alerts did not reach the people who could make decisions.
The prototype shows how to close that gap:

1. **Public site**: hotline number, safety message ("GlucoCare is a food, not a medicine – do not stop your diabetes medicine"), 6 quick-action tiles with step-by-step flows (health problem, misleading livestream, call back, cost support), Track my case, Patient Support Fund and About sections.
2. **Staff console**: every report is **triaged automatically** (Critical / High / Medium / Low) and **escalated automatically** to named teams. An escalation stays on the "Needs action now" list until someone acknowledges it.
3. **Management dashboard**: KPIs (response time, critical escalations on time, misleading content removed within 72 h, Ministry of Health reports on time), pattern alerts (same host reported repeatedly, cluster of critical cases), and a draft Ministry of Health summary.

## Demo script (about 2 minutes)

1. **Public site** → tile *I stopped or reduced my medicine* → Family member → Stopped → tick **Confusion** → the red **Call 115** screen appears → continue → fill the remaining steps → *Send*.
2. On the confirmation page click **open this case in the staff console** → the case is already **Critical** and sent to Medical Affairs, Country Manager and Legal.
3. Click **Acknowledge** → the alert disappears from "Needs action now".
4. Open the **Management dashboard** → KPIs and alerts update; click **Ministry of Health summary**.
5. Try **Track my case** with the reference number and the last 4 digits of the phone number.
   Support Fund applicants use **Track my application** (Fund section): 5-step progress with expected dates, amounts, document checklist and upload of missing documents.
6. Use **Reset demo data** (footer) to start again.

## Public flows

| Tile | Steps |
|---|---|
| I stopped or reduced my medicine | who → medicine change → symptoms → (Call 115) → hospital → promotion (optional) → contact |
| Report a misleading livestream | platform → what the seller said → seller details → contact (optional, can be anonymous) |
| Request a call back | reasons → danger signs? → (Call 115) → name, phone, preferred time |
| Apply for cost support | medicine change → treatment → danger signs? → costs & support → documents (file names only, no bank details) → contact |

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
| Support Fund: first contact | within 2 working days (48 h) |
| Demo cases, names, hosts | randomly generated, fictional (46 cases) |

## Technical notes

- Plain HTML, CSS and JavaScript. No build step, no dependencies.
- Data is stored in the browser (`localStorage`), so each visitor sees their own copy of the demo data.
- Deploy on Vercel: *Add New → Project → Import this repository → Deploy* (framework preset: **Other**, no build command).
- Run locally: open `index.html` in a browser.
