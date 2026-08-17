"""Pydantic schemas for API request/response."""
from datetime import date, datetime
from pydantic import BaseModel, Field, HttpUrl


class ProgrammeOut(BaseModel):
    id: int
    record_code: str
    country: str
    university: str
    degree_level: str
    course_field: str
    intake_label: str
    intake_start: date | None = None
    priority_deadline: date | None = None
    final_deadline: date | None = None
    tuition_inr_approx: float | None = None
    min_ielts: float | None = None
    scholarship_likely: str | None = None
    post_study_work: str | None = None
    status: str
    source_url: str | None = None
    last_verified: date | None = None

    class Config:
        from_attributes = True


class ScholarshipOut(BaseModel):
    id: int
    schol_code: str
    name: str
    country: str
    university_or_body: str
    amount_type: str | None = None
    amount_detail: str | None = None
    degree_levels: str | None = None
    deadline: date | None = None
    status: str
    confidence: str
    source_url: str
    last_verified: date | None = None

    class Config:
        from_attributes = True


class ScholarshipCreate(BaseModel):
    schol_code: str
    name: str
    country: str
    university_or_body: str
    scope: str | None = None
    amount_type: str | None = None
    amount_detail: str | None = None
    currency: str | None = None
    degree_levels: str | None = None
    fields_or_open: str | None = None
    min_ielts: float | None = None
    nationality_rules: str | None = None
    work_exp_required: str | None = None
    deadline: date | None = None
    renewable: str | None = None
    stackable: str | None = None
    application_method: str | None = None
    status: str = "Open"
    confidence: str = "Estimate"
    source_url: str = Field(..., min_length=8)
    last_verified: date | None = None
    internal_notes: str | None = None


class ProgrammeCreate(BaseModel):
    record_code: str
    country: str
    university: str
    campus: str | None = None
    degree_level: str
    course_field: str
    intake_label: str
    intake_start: date | None = None
    app_open: date | None = None
    priority_deadline: date | None = None
    final_deadline: date | None = None
    tuition_inr_approx: float | None = None
    min_ielts: float | None = None
    min_toefl: float | None = None
    min_pte: float | None = None
    min_duolingo: float | None = None
    gre_gmat: str | None = None
    scholarship_likely: str | None = None
    post_study_work: str | None = None
    status: str = "Open"
    counsellor_notes: str | None = None
    source_url: str | None = None
    last_verified: date | None = None


class ScholarshipUpdate(BaseModel):
    """All fields optional -- a PATCH only touches whatever's actually sent
    (model_dump(exclude_unset=True) in the route), everything else stays as-is.
    Used to roll a deadline forward to the next intake cycle without recreating the row."""
    name: str | None = None
    country: str | None = None
    university_or_body: str | None = None
    scope: str | None = None
    amount_type: str | None = None
    amount_detail: str | None = None
    currency: str | None = None
    degree_levels: str | None = None
    fields_or_open: str | None = None
    min_ielts: float | None = None
    nationality_rules: str | None = None
    work_exp_required: str | None = None
    deadline: date | None = None
    renewable: str | None = None
    stackable: str | None = None
    application_method: str | None = None
    status: str | None = None
    confidence: str | None = None
    source_url: str | None = None
    last_verified: date | None = None
    internal_notes: str | None = None


class ProgrammeUpdate(BaseModel):
    """All fields optional, same reasoning as ScholarshipUpdate above."""
    country: str | None = None
    university: str | None = None
    campus: str | None = None
    degree_level: str | None = None
    course_field: str | None = None
    intake_label: str | None = None
    intake_start: date | None = None
    app_open: date | None = None
    priority_deadline: date | None = None
    final_deadline: date | None = None
    tuition_inr_approx: float | None = None
    min_ielts: float | None = None
    min_toefl: float | None = None
    min_pte: float | None = None
    min_duolingo: float | None = None
    gre_gmat: str | None = None
    scholarship_likely: str | None = None
    post_study_work: str | None = None
    status: str | None = None
    counsellor_notes: str | None = None
    source_url: str | None = None
    last_verified: date | None = None


class VisaCriticalCreate(BaseModel):
    country: str
    item_name: str
    why_matters: str | None = None
    trigger_event: str | None = None
    lead_time_text: str | None = None
    owner_role: str | None = None
    notes_2026: str | None = None
    active: bool = True


class AlertOut(BaseModel):
    id: int
    alert_type: str
    country: str | None
    title: str
    detail: str | None
    deadline: date
    days_left: int
    urgency: str
    action_hint: str | None
    is_active: bool

    class Config:
        from_attributes = True


class MatchRequest(BaseModel):
    country: str | None = None
    degree_level: str | None = None
    field_contains: str | None = None
    intake_year: str | None = "2026"
    ielts: float | None = None
    budget_inr: float | None = None
    need_scholarship: bool = True
    nationality_hint: str = "Indian"
    allow_estimate_scholarships: bool = True


class MatchResponse(BaseModel):
    programmes: list[ProgrammeOut]
    scholarships: list[ScholarshipOut]
    warnings: list[str] = []


class RebuildResult(BaseModel):
    rebuilt_at: str
    as_of: str
    alerts_created: int


class HealthOut(BaseModel):
    status: str
    database: str
    programme_count: int
    scholarship_count: int
    active_alerts: int
