"""Counsellor matcher — deterministic programme + scholarship shortlist."""
from datetime import date
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.models import ProgrammeIntake, Scholarship


def match_programmes(
    db: Session,
    *,
    country: str | None = None,
    degree_level: str | None = None,
    field_contains: str | None = None,
    intake_year: str | None = None,
    ielts: float | None = None,
    budget_inr: float | None = None,
    limit: int = 25,
) -> list[ProgrammeIntake]:
    q = db.query(ProgrammeIntake).filter(ProgrammeIntake.status.in_(["Open", "Limited"]))
    if country:
        q = q.filter(ProgrammeIntake.country == country)
    if degree_level:
        q = q.filter(ProgrammeIntake.degree_level == degree_level)
    if field_contains:
        q = q.filter(ProgrammeIntake.course_field.ilike(f"%{field_contains}%"))
    if intake_year:
        q = q.filter(ProgrammeIntake.intake_label.ilike(f"%{intake_year}%"))
    if ielts is not None:
        q = q.filter(
            or_(ProgrammeIntake.min_ielts.is_(None), ProgrammeIntake.min_ielts <= ielts)
        )
    if budget_inr is not None:
        # tuition 0 (e.g. some DE public) always allowed
        q = q.filter(
            or_(
                ProgrammeIntake.tuition_inr_approx.is_(None),
                ProgrammeIntake.tuition_inr_approx == 0,
                ProgrammeIntake.tuition_inr_approx <= budget_inr,
            )
        )
    return (
        q.order_by(ProgrammeIntake.priority_deadline.asc().nullslast())
        .limit(limit)
        .all()
    )


def match_scholarships(
    db: Session,
    *,
    country: str | None = None,
    university_contains: str | None = None,
    degree_level: str | None = None,
    nationality_hint: str = "Indian",
    allow_estimate: bool = True,
    limit: int = 25,
) -> list[Scholarship]:
    today = date.today()
    q = (
        db.query(Scholarship)
        .filter(Scholarship.status.in_(["Open", "Watch"]))
        .filter(or_(Scholarship.deadline.is_(None), Scholarship.deadline >= today))
        .filter(Scholarship.confidence != "Unverified")
    )
    if not allow_estimate:
        q = q.filter(Scholarship.confidence == "Confirmed")
    if country:
        q = q.filter(
            or_(Scholarship.country == country, Scholarship.country == "Multi")
        )
    if university_contains:
        q = q.filter(Scholarship.university_or_body.ilike(f"%{university_contains}%"))
    if degree_level:
        q = q.filter(
            or_(
                Scholarship.degree_levels.is_(None),
                Scholarship.degree_levels.ilike(f"%{degree_level}%"),
            )
        )
    # Soft nationality filter — keep rows that mention nationality or are open-ended
    if nationality_hint:
        q = q.filter(
            or_(
                Scholarship.nationality_rules.is_(None),
                Scholarship.nationality_rules.ilike(f"%{nationality_hint}%"),
                Scholarship.nationality_rules.ilike("%International%"),
                Scholarship.nationality_rules.ilike("%eligible%"),
            )
        )
    return q.order_by(Scholarship.deadline.asc().nullslast()).limit(limit).all()
