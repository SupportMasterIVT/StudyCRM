"""
StudyATW Tracker API
Run: uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
"""
import os
from datetime import date, datetime
import httpx
from fastapi import FastAPI, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db, init_db, database_label
from app.auth import require_api_key
from app.models import (
    ProgrammeIntake, Scholarship, AlertQueue, StudentWatchlist,
    AuditLog, VisaCriticalItem,
)
from app.schemas import (
    ProgrammeOut, ProgrammeCreate, ProgrammeUpdate,
    ScholarshipOut, ScholarshipCreate, ScholarshipUpdate,
    VisaCriticalCreate, AlertOut,
    MatchRequest, MatchResponse, RebuildResult, HealthOut,
)
from app.alerts import rebuild_alerts, digest_rows
from app.matcher import match_programmes, match_scholarships

app = FastAPI(
    title="StudyATW Intake + Scholarship Tracker",
    description="Intelligent deadlines, alerts, counsellor matcher, scholarship registry",
    version="2.0.0",
)


@app.on_event("startup")
def on_startup():
    init_db()


# ---------- Health ----------
# Deliberately no auth here -- matches the CRM's own convention (GET /api/health is
# unauthenticated so Render's own uptime monitor can hit it) and is what Render's Health
# Check Path for this service should point at.
@app.get("/health", response_model=HealthOut)
def health(db: Session = Depends(get_db)):
    return HealthOut(
        status="ok",
        database=database_label(),
        programme_count=db.query(ProgrammeIntake).count(),
        scholarship_count=db.query(Scholarship).count(),
        active_alerts=db.query(AlertQueue).filter(AlertQueue.is_active == True).count(),  # noqa: E712
    )


# ---------- Alerts ----------
@app.post("/alerts/rebuild", response_model=RebuildResult, dependencies=[Depends(require_api_key)])
def api_rebuild_alerts(db: Session = Depends(get_db)):
    result = rebuild_alerts(db)
    return RebuildResult(**result)


@app.get("/alerts", response_model=list[AlertOut], dependencies=[Depends(require_api_key)])
def list_alerts(
    urgency: str | None = Query(None, description="CRITICAL|SOON|PLAN|OK"),
    alert_type: str | None = Query(None, description="Intake|Scholarship"),
    active_only: bool = True,
    db: Session = Depends(get_db),
):
    q = db.query(AlertQueue)
    if active_only:
        q = q.filter(AlertQueue.is_active == True)  # noqa: E712
    if urgency:
        q = q.filter(AlertQueue.urgency == urgency.upper())
    if alert_type:
        q = q.filter(AlertQueue.alert_type == alert_type)
    rows = q.order_by(AlertQueue.days_left.asc()).all()
    return rows


@app.get("/alerts/digest", dependencies=[Depends(require_api_key)])
def alerts_digest(db: Session = Depends(get_db)):
    """Payload suitable for daily email/Teams job."""
    rows = digest_rows(db)
    return {
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "count_critical": sum(1 for r in rows if r["urgency"] == "CRITICAL"),
        "count_soon": sum(1 for r in rows if r["urgency"] == "SOON"),
        "rows": rows,
    }


@app.post("/alerts/{alert_id}/acknowledge", dependencies=[Depends(require_api_key)])
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    row = db.query(AlertQueue).filter(AlertQueue.id == alert_id).first()
    if not row:
        raise HTTPException(404, "Alert not found")
    row.acknowledged_at = datetime.utcnow()
    db.commit()

    pushed_to = push_next_action_for_alert(db, row)

    return {
        "id": alert_id,
        "acknowledged_at": row.acknowledged_at.isoformat() + "Z",
        "crm_leads_updated": pushed_to,
    }


# Chunk 36c -- AlertQueue has no direct link to a CRM lead (it only points at a
# programme/scholarship via ref_table/ref_id). StudentWatchlist is the one table that
# links a lead to a programme/scholarship, so acknowledging one alert can affect zero,
# one, or several leads -- however many students are watching that programme/scholarship.
# Zero matches is a normal, valid case, not an error. A CRM call failing (unreachable,
# unknown leadCode, etc.) is logged and skipped, never raised -- one bad CRM call must
# never fail the acknowledge action itself, the same "side effect can't block the
# primary action" principle the CRM's own provisionStudentForLead already follows.
def push_next_action_for_alert(db: Session, alert: AlertQueue) -> list[str]:
    crm_base_url = os.environ.get("CRM_BASE_URL")
    tracker_api_key = os.environ.get("TRACKER_API_KEY")
    if not crm_base_url or not tracker_api_key:
        return []

    filter_column = (
        StudentWatchlist.programme_id if alert.alert_type == "Intake" else StudentWatchlist.scholarship_id
    )
    watchers = (
        db.query(StudentWatchlist)
        .filter(filter_column == alert.ref_id)
        .filter(StudentWatchlist.crm_lead_id.isnot(None))
        .all()
    )

    action_hint = f"{alert.title} — {alert.detail or ''} (deadline {alert.deadline.isoformat()})".strip()
    updated: list[str] = []
    for watcher in watchers:
        try:
            res = httpx.patch(
                f"{crm_base_url}/api/webhooks/tracker/leads/{watcher.crm_lead_id}/next-action",
                headers={"X-Api-Key": tracker_api_key},
                json={"nextAction": action_hint},
                timeout=10.0,
            )
            res.raise_for_status()
            updated.append(watcher.crm_lead_id)
        except httpx.HTTPError as err:
            print(f"[tracker] failed to push next action for lead {watcher.crm_lead_id}: {err}")
    return updated


# ---------- Programmes ----------
@app.get("/programmes", response_model=list[ProgrammeOut], dependencies=[Depends(require_api_key)])
def list_programmes(
    country: str | None = None,
    degree_level: str | None = None,
    status: str = "Open",
    db: Session = Depends(get_db),
):
    q = db.query(ProgrammeIntake)
    if status:
        q = q.filter(ProgrammeIntake.status == status)
    if country:
        q = q.filter(ProgrammeIntake.country == country)
    if degree_level:
        q = q.filter(ProgrammeIntake.degree_level == degree_level)
    return q.order_by(ProgrammeIntake.priority_deadline.asc().nullslast()).all()


@app.get("/programmes/{programme_id}", response_model=ProgrammeOut, dependencies=[Depends(require_api_key)])
def get_programme(programme_id: int, db: Session = Depends(get_db)):
    row = db.query(ProgrammeIntake).filter(ProgrammeIntake.id == programme_id).first()
    if not row:
        raise HTTPException(404, "Programme not found")
    return row


# Chunk 36c follow-up -- the delivered code had no way to add a real programme/intake
# through the API at all, only GET. Mirrors create_scholarship's exact pattern: the
# README's own "Production notes" say to require source_url verification rather than
# unrestricted scraping, so Open/Limited (the two "actively relevant" statuses, same
# role Scholarship's Open/Watch play) require one.
@app.post("/programmes", response_model=ProgrammeOut, dependencies=[Depends(require_api_key)])
def create_programme(payload: ProgrammeCreate, db: Session = Depends(get_db)):
    if payload.status in ("Open", "Limited") and not payload.source_url:
        raise HTTPException(400, "source_url is required for Open/Limited programmes")
    if db.query(ProgrammeIntake).filter(ProgrammeIntake.record_code == payload.record_code).first():
        raise HTTPException(400, "record_code already exists")
    row = ProgrammeIntake(
        **payload.model_dump(exclude={"last_verified"}),
        last_verified=payload.last_verified or date.today(),
    )
    db.add(row)
    db.add(
        AuditLog(
            user_name="api",
            entity_type="programmes_intakes",
            entity_id=0,
            field_changed="create",
            old_value=None,
            new_value=payload.record_code,
        )
    )
    db.commit()
    db.refresh(row)
    audit = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
    if audit:
        audit.entity_id = row.id
        db.commit()
    rebuild_alerts(db)
    return row


# Chunk 36c follow-up -- no update route existed for programmes at all, only
# create+read. Without this there was no way to roll a deadline forward to the next
# intake cycle short of editing the database by hand. exclude_unset=True means a PATCH
# only touches fields actually present in the request body -- omitted fields keep
# their current value, same partial-update contract as the CRM's own updateLead.
# Re-runs rebuild_alerts() since a changed deadline/status must be reflected in the
# alert queue immediately, same as create_programme already does.
@app.patch("/programmes/{programme_id}", response_model=ProgrammeOut, dependencies=[Depends(require_api_key)])
def update_programme(programme_id: int, payload: ProgrammeUpdate, db: Session = Depends(get_db)):
    row = db.query(ProgrammeIntake).filter(ProgrammeIntake.id == programme_id).first()
    if not row:
        raise HTTPException(404, "Programme not found")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(row, field, value)
    db.add(
        AuditLog(
            user_name="api",
            entity_type="programmes_intakes",
            entity_id=row.id,
            field_changed=", ".join(changes.keys()) or "(no fields sent)",
            old_value=None,
            new_value=str(changes),
        )
    )
    db.commit()
    db.refresh(row)
    rebuild_alerts(db)
    return row


# ---------- Scholarships ----------
@app.get("/scholarships", response_model=list[ScholarshipOut], dependencies=[Depends(require_api_key)])
def list_scholarships(
    country: str | None = None,
    status: str | None = "Open",
    confidence: str | None = None,
    student_view: bool = Query(False, description="If true, hide Unverified"),
    db: Session = Depends(get_db),
):
    q = db.query(Scholarship)
    if status:
        q = q.filter(Scholarship.status == status)
    if country:
        q = q.filter(Scholarship.country.in_([country, "Multi"]))
    if confidence:
        q = q.filter(Scholarship.confidence == confidence)
    if student_view:
        q = q.filter(Scholarship.confidence == "Confirmed")
    return q.order_by(Scholarship.deadline.asc().nullslast()).all()


@app.post("/scholarships", response_model=ScholarshipOut, dependencies=[Depends(require_api_key)])
def create_scholarship(payload: ScholarshipCreate, db: Session = Depends(get_db)):
    if payload.status in ("Open", "Watch") and not payload.source_url:
        raise HTTPException(400, "source_url is required for Open/Watch scholarships")
    if db.query(Scholarship).filter(Scholarship.schol_code == payload.schol_code).first():
        raise HTTPException(400, "schol_code already exists")
    row = Scholarship(
        **payload.model_dump(exclude={"last_verified"}),
        last_verified=payload.last_verified or date.today(),
    )
    db.add(row)
    db.add(
        AuditLog(
            user_name="api",
            entity_type="scholarships",
            entity_id=0,
            field_changed="create",
            old_value=None,
            new_value=payload.schol_code,
        )
    )
    db.commit()
    db.refresh(row)
    # fix audit entity_id
    audit = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
    if audit:
        audit.entity_id = row.id
        db.commit()
    rebuild_alerts(db)
    return row


# Chunk 36c follow-up -- same gap as programmes: no way to roll a scholarship deadline
# forward to next year without recreating the whole row.
@app.patch("/scholarships/{scholarship_id}", response_model=ScholarshipOut, dependencies=[Depends(require_api_key)])
def update_scholarship(scholarship_id: int, payload: ScholarshipUpdate, db: Session = Depends(get_db)):
    row = db.query(Scholarship).filter(Scholarship.id == scholarship_id).first()
    if not row:
        raise HTTPException(404, "Scholarship not found")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(row, field, value)
    db.add(
        AuditLog(
            user_name="api",
            entity_type="scholarships",
            entity_id=row.id,
            field_changed=", ".join(changes.keys()) or "(no fields sent)",
            old_value=None,
            new_value=str(changes),
        )
    )
    db.commit()
    db.refresh(row)
    rebuild_alerts(db)
    return row


# ---------- Matcher ----------
@app.post("/match", response_model=MatchResponse, dependencies=[Depends(require_api_key)])
def match_student(req: MatchRequest, db: Session = Depends(get_db)):
    programmes = match_programmes(
        db,
        country=req.country,
        degree_level=req.degree_level,
        field_contains=req.field_contains,
        intake_year=req.intake_year,
        ielts=req.ielts,
        budget_inr=req.budget_inr,
    )
    scholarships: list[Scholarship] = []
    warnings: list[str] = []
    if req.need_scholarship:
        scholarships = match_scholarships(
            db,
            country=req.country,
            degree_level=req.degree_level,
            nationality_hint=req.nationality_hint,
            allow_estimate=req.allow_estimate_scholarships,
        )
    if req.country == "Germany":
        warnings.append(
            "Germany public tuition may be ~0 but plan blocked account ~EUR 11,904 + living + insurance."
        )
    if req.ielts is not None and req.ielts < 6.0:
        warnings.append("IELTS below 6.0 will exclude many programmes — confirm alternatives.")
    return MatchResponse(
        programmes=[ProgrammeOut.model_validate(p) for p in programmes],
        scholarships=[ScholarshipOut.model_validate(s) for s in scholarships],
        warnings=warnings,
    )


# ---------- Visa ----------
@app.get("/visa-critical", dependencies=[Depends(require_api_key)])
def visa_critical(country: str | None = None, db: Session = Depends(get_db)):
    q = db.query(VisaCriticalItem).filter(VisaCriticalItem.active == True)  # noqa: E712
    if country:
        q = q.filter(VisaCriticalItem.country == country)
    return [
        {
            "country": v.country,
            "item_name": v.item_name,
            "why_matters": v.why_matters,
            "lead_time_text": v.lead_time_text,
            "owner_role": v.owner_role,
            "notes_2026": v.notes_2026,
        }
        for v in q.all()
    ]


# Chunk 36c follow-up -- same gap as programmes: no create route existed, GET only.
@app.post("/visa-critical", dependencies=[Depends(require_api_key)])
def create_visa_critical(payload: VisaCriticalCreate, db: Session = Depends(get_db)):
    row = VisaCriticalItem(**payload.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "country": row.country,
        "item_name": row.item_name,
        "why_matters": row.why_matters,
        "lead_time_text": row.lead_time_text,
        "owner_role": row.owner_role,
        "notes_2026": row.notes_2026,
    }


# ---------- Watchlist ----------
@app.post("/watchlist", dependencies=[Depends(require_api_key)])
def add_watchlist(
    student_name: str,
    crm_lead_id: str | None = None,
    counsellor_name: str | None = None,
    programme_id: int | None = None,
    scholarship_id: int | None = None,
    notes: str | None = None,
    db: Session = Depends(get_db),
):
    row = StudentWatchlist(
        student_name=student_name,
        crm_lead_id=crm_lead_id,
        counsellor_name=counsellor_name,
        programme_id=programme_id,
        scholarship_id=scholarship_id,
        notes=notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "student_name": row.student_name}


@app.get("/watchlist/{crm_lead_id}", dependencies=[Depends(require_api_key)])
def get_watchlist(crm_lead_id: str, db: Session = Depends(get_db)):
    rows = db.query(StudentWatchlist).filter(StudentWatchlist.crm_lead_id == crm_lead_id).all()
    return [
        {
            "id": r.id,
            "student_name": r.student_name,
            "programme_id": r.programme_id,
            "scholarship_id": r.scholarship_id,
            "notes": r.notes,
        }
        for r in rows
    ]


# ---------- Data health ----------
@app.get("/admin/data-health", dependencies=[Depends(require_api_key)])
def data_health(db: Session = Depends(get_db)):
    today = date.today()
    stale_schol = (
        db.query(Scholarship)
        .filter(Scholarship.status.in_(["Open", "Watch"]))
        .filter(
            (Scholarship.last_verified.is_(None))
            | (Scholarship.last_verified < date.fromordinal(today.toordinal() - 30))
        )
        .count()
    )
    stale_prog = (
        db.query(ProgrammeIntake)
        .filter(ProgrammeIntake.status.in_(["Open", "Limited"]))
        .filter(
            (ProgrammeIntake.last_verified.is_(None))
            | (ProgrammeIntake.last_verified < date.fromordinal(today.toordinal() - 30))
        )
        .count()
    )
    return {
        "stale_scholarships_gt_30d": stale_schol,
        "stale_programmes_gt_30d": stale_prog,
        "active_alerts": db.query(AlertQueue).filter(AlertQueue.is_active == True).count(),  # noqa: E712
        "critical_alerts": db.query(AlertQueue)
        .filter(AlertQueue.is_active == True, AlertQueue.urgency == "CRITICAL")  # noqa: E712
        .count(),
    }


@app.get("/")
def root():
    return {
        "service": "StudyATW Intake + Scholarship Tracker",
        "docs": "/docs",
        "health": "/health",
        "key_endpoints": [
            "GET /alerts",
            "POST /alerts/rebuild",
            "GET /alerts/digest",
            "POST /match",
            "GET /programmes",
            "GET /scholarships",
            "POST /scholarships",
            "GET /visa-critical",
            "GET /admin/data-health",
        ],
    }
