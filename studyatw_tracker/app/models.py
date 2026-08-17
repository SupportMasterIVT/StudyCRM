"""SQLAlchemy models — StudyATW Intake + Scholarship Tracker."""
from datetime import date, datetime
from sqlalchemy import (
    String, Text, Integer, Float, Boolean, Date, DateTime, Enum as SAEnum, ForeignKey
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
import enum


class DegreeLevel(str, enum.Enum):
    UG = "UG"
    PG = "PG"
    MBA = "MBA"
    PhD = "PhD"
    Diploma = "Diploma"
    Foundation = "Foundation"


class IntakeStatus(str, enum.Enum):
    Open = "Open"
    Limited = "Limited"
    Closed = "Closed"
    Rolling = "Rolling"
    Cancelled = "Cancelled"


class ScholStatus(str, enum.Enum):
    Open = "Open"
    Watch = "Watch"
    Closed = "Closed"
    Suspended = "Suspended"


class Confidence(str, enum.Enum):
    Confirmed = "Confirmed"
    Estimate = "Estimate"
    Unverified = "Unverified"


class Urgency(str, enum.Enum):
    CRITICAL = "CRITICAL"
    SOON = "SOON"
    PLAN = "PLAN"
    OK = "OK"


class AlertType(str, enum.Enum):
    Intake = "Intake"
    Scholarship = "Scholarship"
    Visa = "Visa"


class ProgrammeIntake(Base):
    __tablename__ = "programmes_intakes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    record_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    country: Mapped[str] = mapped_column(String(64), index=True)
    university: Mapped[str] = mapped_column(String(128), index=True)
    campus: Mapped[str | None] = mapped_column(String(128), nullable=True)
    degree_level: Mapped[str] = mapped_column(String(32), index=True)
    course_field: Mapped[str] = mapped_column(String(128))
    intake_label: Mapped[str] = mapped_column(String(64))
    intake_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    app_open: Mapped[date | None] = mapped_column(Date, nullable=True)
    priority_deadline: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    final_deadline: Mapped[date | None] = mapped_column(Date, nullable=True)
    tuition_inr_approx: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_ielts: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_toefl: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_pte: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_duolingo: Mapped[float | None] = mapped_column(Float, nullable=True)
    gre_gmat: Mapped[str | None] = mapped_column(String(64), nullable=True)
    scholarship_likely: Mapped[str | None] = mapped_column(String(32), nullable=True)
    post_study_work: Mapped[str | None] = mapped_column(String(256), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="Open", index=True)
    counsellor_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    last_verified: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Scholarship(Base):
    __tablename__ = "scholarships"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    schol_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(256))
    country: Mapped[str] = mapped_column(String(64), index=True)
    university_or_body: Mapped[str] = mapped_column(String(256))
    scope: Mapped[str | None] = mapped_column(String(64), nullable=True)
    amount_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    amount_detail: Mapped[str | None] = mapped_column(String(256), nullable=True)
    currency: Mapped[str | None] = mapped_column(String(16), nullable=True)
    degree_levels: Mapped[str | None] = mapped_column(String(64), nullable=True)
    fields_or_open: Mapped[str | None] = mapped_column(String(128), nullable=True)
    min_ielts: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_gpa_or_merit: Mapped[str | None] = mapped_column(String(128), nullable=True)
    nationality_rules: Mapped[str | None] = mapped_column(String(256), nullable=True)
    work_exp_required: Mapped[str | None] = mapped_column(String(64), nullable=True)
    deadline: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    renewable: Mapped[str | None] = mapped_column(String(32), nullable=True)
    stackable: Mapped[str | None] = mapped_column(String(32), nullable=True)
    application_method: Mapped[str | None] = mapped_column(String(128), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="Open", index=True)
    confidence: Mapped[str] = mapped_column(String(32), default="Estimate")
    source_url: Mapped[str] = mapped_column(String(512))
    last_verified: Mapped[date | None] = mapped_column(Date, nullable=True)
    internal_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class AlertQueue(Base):
    __tablename__ = "alerts_queue"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    alert_type: Mapped[str] = mapped_column(String(32), index=True)
    ref_table: Mapped[str] = mapped_column(String(64))
    ref_id: Mapped[int] = mapped_column(Integer)
    country: Mapped[str | None] = mapped_column(String(64), nullable=True)
    title: Mapped[str] = mapped_column(String(256))
    detail: Mapped[str | None] = mapped_column(String(256), nullable=True)
    deadline: Mapped[date] = mapped_column(Date, index=True)
    days_left: Mapped[int] = mapped_column(Integer, index=True)
    urgency: Mapped[str] = mapped_column(String(16), index=True)
    action_hint: Mapped[str | None] = mapped_column(String(256), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class StudentWatchlist(Base):
    __tablename__ = "student_watchlist"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    crm_lead_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    student_name: Mapped[str] = mapped_column(String(128))
    counsellor_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    programme_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("programmes_intakes.id"), nullable=True)
    scholarship_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("scholarships.id"), nullable=True)
    notify_student: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_name: Mapped[str] = mapped_column(String(128))
    entity_type: Mapped[str] = mapped_column(String(64))
    entity_id: Mapped[int] = mapped_column(Integer)
    field_changed: Mapped[str] = mapped_column(String(64))
    old_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    changed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class VisaCriticalItem(Base):
    __tablename__ = "visa_critical_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    country: Mapped[str] = mapped_column(String(64), index=True)
    item_name: Mapped[str] = mapped_column(String(128))
    why_matters: Mapped[str | None] = mapped_column(String(256), nullable=True)
    trigger_event: Mapped[str | None] = mapped_column(String(128), nullable=True)
    lead_time_text: Mapped[str | None] = mapped_column(String(64), nullable=True)
    owner_role: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes_2026: Mapped[str | None] = mapped_column(String(256), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
