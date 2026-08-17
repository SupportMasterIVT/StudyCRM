"""Alert engine — rebuild urgency queue from master data."""
from datetime import date, datetime
from sqlalchemy.orm import Session
from app.models import ProgrammeIntake, Scholarship, AlertQueue


def urgency_bucket(days_left: int) -> str:
    if days_left <= 7:
        return "CRITICAL"
    if days_left <= 14:
        return "SOON"
    if days_left <= 30:
        return "PLAN"
    return "OK"


def rebuild_alerts(db: Session, today: date | None = None) -> dict:
    """Deactivate old alerts and rebuild from Open programmes + Open/Watch scholarships."""
    today = today or date.today()

    # Deactivate all existing active alerts (full rebuild)
    db.query(AlertQueue).filter(AlertQueue.is_active == True).update(  # noqa: E712
        {"is_active": False}
    )

    created = 0

    # Intake alerts from priority_deadline
    programmes = (
        db.query(ProgrammeIntake)
        .filter(ProgrammeIntake.status.in_(["Open", "Limited"]))
        .filter(ProgrammeIntake.priority_deadline.isnot(None))
        .all()
    )
    for p in programmes:
        d: date = p.priority_deadline
        days = (d - today).days
        if days < 0:
            continue
        alert = AlertQueue(
            alert_type="Intake",
            ref_table="programmes_intakes",
            ref_id=p.id,
            country=p.country,
            title=p.university,
            detail=f"{p.course_field} {p.degree_level} — {p.intake_label}",
            deadline=d,
            days_left=days,
            urgency=urgency_bucket(days),
            action_hint="Check applications in progress; update CRM next action",
            is_active=True,
        )
        db.add(alert)
        created += 1

    # Scholarship alerts
    schols = (
        db.query(Scholarship)
        .filter(Scholarship.status.in_(["Open", "Watch"]))
        .filter(Scholarship.deadline.isnot(None))
        .all()
    )
    for s in schols:
        d = s.deadline
        days = (d - today).days
        if days < 0:
            continue
        alert = AlertQueue(
            alert_type="Scholarship",
            ref_table="scholarships",
            ref_id=s.id,
            country=s.country,
            title=s.name,
            detail=f"{s.amount_detail or s.amount_type} — {s.university_or_body}",
            deadline=d,
            days_left=days,
            urgency=urgency_bucket(days),
            action_hint="Verify Source_URL before advising student",
            is_active=True,
        )
        db.add(alert)
        created += 1

    db.commit()
    return {
        "rebuilt_at": datetime.utcnow().isoformat() + "Z",
        "as_of": today.isoformat(),
        "alerts_created": created,
    }


def digest_rows(db: Session, urgencies: list[str] | None = None) -> list[dict]:
    urgencies = urgencies or ["CRITICAL", "SOON"]
    rows = (
        db.query(AlertQueue)
        .filter(AlertQueue.is_active == True)  # noqa: E712
        .filter(AlertQueue.urgency.in_(urgencies))
        .order_by(AlertQueue.days_left.asc())
        .all()
    )
    return [
        {
            "urgency": r.urgency,
            "days_left": r.days_left,
            "type": r.alert_type,
            "country": r.country,
            "title": r.title,
            "detail": r.detail,
            "deadline": r.deadline.isoformat() if r.deadline else None,
            "action_hint": r.action_hint,
        }
        for r in rows
    ]
