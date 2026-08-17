# StudyATW Intake + Scholarship Tracker (Executable MVP)

Python FastAPI + SQLite implementation of the Developer Handoff Spec.

## What it does

- Stores programmes/intakes and scholarships with `source_url` + `last_verified`
- Rebuilds **Alert Center** urgency (CRITICAL ≤7d, SOON ≤14d, PLAN ≤30d)
- Counsellor **matcher** (country, degree, IELTS, budget + scholarships)
- Daily **digest** JSON for email/Teams jobs
- Student-safe scholarship filter (`student_view=true` → Confirmed only)
- Data health (stale verification >30 days)
- Visa critical reference list

## Quick start

```bash
cd studyatw_tracker
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Seed database
python scripts/seed_db.py

# Run API
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open interactive docs: http://127.0.0.1:8000/docs

## Key API calls

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | DB counts |
| POST | `/alerts/rebuild` | Rebuild urgency queue |
| GET | `/alerts?urgency=CRITICAL` | Alert Center |
| GET | `/alerts/digest` | Daily email payload |
| POST | `/match` | Counsellor shortlist |
| GET | `/programmes` | List intakes |
| GET | `/scholarships?student_view=true` | Student-safe list |
| POST | `/scholarships` | Add scholarship (requires source_url) |
| GET | `/visa-critical?country=Germany` | Visa windows |
| GET | `/admin/data-health` | Stale data KPI |

### Example match request

```bash
curl -s -X POST http://127.0.0.1:8000/match \
  -H "Content-Type: application/json" \
  -d '{
    "country": "United Kingdom",
    "degree_level": "PG",
    "field_contains": "Data",
    "intake_year": "2026",
    "ielts": 6.5,
    "budget_inr": 3500000,
    "need_scholarship": true
  }'
```

### Example digest (for cron / Task Scheduler)

```bash
curl -s http://127.0.0.1:8000/alerts/digest
```

Schedule Mon–Fri 09:00 IST:
1. `POST /alerts/rebuild`
2. `GET /alerts/digest`
3. Send result to counsellor email/Teams webhook

## Project layout

```
studyatw_tracker/
  app/
    main.py          # FastAPI routes
    models.py        # SQLAlchemy tables
    database.py      # SQLite engine
    alerts.py        # Urgency engine
    matcher.py       # Eligibility shortlist
    schemas.py       # Pydantic I/O
  scripts/
    seed_db.py       # Sample data + first alert rebuild
  data/
    studyatw_tracker.db   # created on seed
  requirements.txt
  README.md
```

## Production notes

- Replace SQLite with PostgreSQL: change `DATABASE_URL` in `database.py`
- Add auth (JWT / Microsoft Entra) before public deploy
- Wire `POST /alerts/{id}/acknowledge` + digest to existing CRM Next Action API
- Do **not** add unrestricted web scrapers; use admin form + source_url verification (see Handoff Spec sheet 07)

## Companion documents

- `StudyATW_Tracker_Developer_Handoff_Spec.xlsx` — full functional spec
- `StudyATW_Intake_Scholarship_Command_Center_v2.xlsx` — operational Excel prototype / richer seed reference
