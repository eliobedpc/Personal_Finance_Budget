# Stefan – Frontend & Visualization Handoff

Frontend for Eli's five backend features, plus visual polish of both pages.
No backend files were changed (`app.py`, `finance_logic.py`, `insights.py` are as Eli sent them).

## Files changed
- `templates/dashboard.html` – start screen (intro), Financial Intelligence section, Replay intro button
- `templates/analysis.html` – redesigned as six steps: Acquire, Clean, Preprocess, Explore, Model, Evaluate
- `static/dashboard.js` – calls `/api/intelligence` and draws the five features
- `static/motion.js` – **new**, shared animation helpers (no libraries)
- `static/styles.css` – new sections appended at the end

## What's on the dashboard
| Proposal feature | Where |
|---|---|
| A. Financial Health Score | Gauge + status + component bars + strongest/weakest area |
| B. Personalized insights | Insight cards |
| C. Monthly trends | Bar chart (income / expenses / remaining) + average, highest, lowest month |
| D. Month-over-month | Three comparison cards with ▲/▼ indicators |
| E. Savings projection | Simulator with contribution input and expense-cut slider |

Months with no activity show as $0 on the trend chart, and the comparison says which months it skipped.

## Start screen
Plays on every page load: the month's totals count up, the health score sweeps,
then the Balance logo appears and the page settles in (about 3.5 s).
Skip button, Esc, or a click ends it. Users with "reduce motion" turned on never see it.

## Run it
```bash
pip install -r requirements.txt
python data_analysis.py   # only if static/analysis is missing
python app.py
```
On a Mac, port 5000 is often taken by AirPlay; use `flask --app app run --port 5050`.

Click **Load sample data** on the dashboard for a 3-month demo.

## Checked
All items in the proposal's section 8 testing list, except Render deployment, were run against the app:
empty data, income only, negative balance, no budget, over budget, custom category,
zero/complete savings goal, missing months, Excel import errors, currency API down, analysis page.
Checked at desktop and phone (375 px) widths with no console errors.
