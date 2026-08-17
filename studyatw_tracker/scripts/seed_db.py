"""Seed SQLite DB with sample programmes, scholarships, visa items."""
import sys
import os
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import init_db, SessionLocal
from app.models import ProgrammeIntake, Scholarship, VisaCriticalItem
from app.alerts import rebuild_alerts


def seed():
    init_db()
    db = SessionLocal()
    today = date.today()

    # Clear existing seed (dev only)
    db.query(VisaCriticalItem).delete()
    db.query(Scholarship).delete()
    db.query(ProgrammeIntake).delete()
    db.commit()

    # Deadlines relative to TODAY so Alert Center always demos correctly
    def d(days: int) -> date:
        from datetime import timedelta
        return today + timedelta(days=days)

    programmes = [
        ProgrammeIntake(
            record_code="INT-001", country="United Kingdom", university="University of Birmingham",
            degree_level="UG", course_field="Business", intake_label="Sep 2026",
            intake_start=d(45), priority_deadline=d(25),
            final_deadline=d(40), tuition_inr_approx=2800000, min_ielts=6.0,
            scholarship_likely="Yes", post_study_work="GR 2yr if apply by Dec 2026",
            status="Open", source_url="https://www.birmingham.ac.uk", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-002", country="United Kingdom", university="University of Manchester",
            degree_level="PG", course_field="Data Science", intake_label="Sep 2026",
            intake_start=d(50), priority_deadline=d(12),
            final_deadline=d(35), tuition_inr_approx=3200000, min_ielts=6.5,
            scholarship_likely="Yes", post_study_work="Graduate Route",
            status="Open", source_url="https://www.manchester.ac.uk", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-003", country="United Kingdom", university="King's College London",
            degree_level="PG", course_field="International Relations", intake_label="Sep 2026",
            intake_start=d(55), priority_deadline=d(5),
            final_deadline=d(30), tuition_inr_approx=3500000, min_ielts=7.0,
            scholarship_likely="Limited", post_study_work="Graduate Route",
            status="Open", source_url="https://www.kcl.ac.uk", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-004", country="Germany", university="TU Munich",
            degree_level="PG", course_field="Engineering", intake_label="Oct 2026",
            intake_start=d(60), priority_deadline=d(20),
            final_deadline=d(20), tuition_inr_approx=0, min_ielts=6.5,
            scholarship_likely="Yes", post_study_work="18 months job seeker",
            status="Open", counsellor_notes="Blocked account EUR 11904; APS may apply",
            source_url="https://www.tum.de", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-005", country="Canada", university="University of Toronto",
            degree_level="PG", course_field="Computer Science", intake_label="Sep 2026",
            intake_start=d(40), priority_deadline=d(3),
            final_deadline=d(3), tuition_inr_approx=4500000, min_ielts=7.0,
            scholarship_likely="Limited", post_study_work="PGWP degree-level",
            status="Open", source_url="https://www.utoronto.ca", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-006", country="Canada", university="UBC",
            degree_level="PG", course_field="Business Analytics", intake_label="Sep 2026",
            intake_start=d(40), priority_deadline=d(8),
            final_deadline=d(8), tuition_inr_approx=4200000, min_ielts=6.5,
            scholarship_likely="Yes", post_study_work="PGWP",
            status="Open", source_url="https://www.ubc.ca", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-007", country="Canada", university="University of Waterloo",
            degree_level="PG", course_field="Data Science", intake_label="Sep 2026",
            intake_start=d(42), priority_deadline=d(15),
            final_deadline=d(15), tuition_inr_approx=2800000, min_ielts=7.0,
            scholarship_likely="Limited", post_study_work="PGWP",
            status="Open", source_url="https://uwaterloo.ca", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-008", country="Australia", university="University of Melbourne",
            degree_level="PG", course_field="IT", intake_label="Jul 2026",
            intake_start=d(35), priority_deadline=d(18),
            final_deadline=d(28), tuition_inr_approx=3800000, min_ielts=6.5,
            scholarship_likely="Yes", post_study_work="PSW",
            status="Open", counsellor_notes="GS four answers; funds ~AUD 29710",
            source_url="https://www.unimelb.edu.au", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-009", country="Ireland", university="UCD",
            degree_level="PG", course_field="Business", intake_label="Sep 2026",
            intake_start=d(48), priority_deadline=d(28),
            final_deadline=d(40), tuition_inr_approx=2500000, min_ielts=6.5,
            scholarship_likely="Yes", post_study_work="Stamp 1G 24m for L9",
            status="Open", source_url="https://www.ucd.ie", last_verified=today,
        ),
        ProgrammeIntake(
            record_code="INT-010", country="United States", university="Arizona State University",
            degree_level="PG", course_field="Computer Science", intake_label="Aug 2026",
            intake_start=d(30), priority_deadline=d(10),
            final_deadline=d(22), tuition_inr_approx=3200000, min_ielts=6.5,
            scholarship_likely="Yes", post_study_work="OPT + STEM OPT",
            status="Open", source_url="https://www.asu.edu", last_verified=today,
        ),
    ]
    db.add_all(programmes)

    scholarships = [
        Scholarship(
            schol_code="SCH-001", name="Chevening Scholarship", country="United Kingdom",
            university_or_body="UK FCDO", scope="National", amount_type="Full",
            amount_detail="Tuition + living + flights", currency="GBP", degree_levels="PG",
            nationality_rules="Eligible countries incl. India", work_exp_required="Usually 2+ years",
            deadline=date(2026, 11, 3), status="Watch", confidence="Confirmed",
            source_url="https://www.chevening.org", last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-002", name="GREAT Scholarships", country="United Kingdom",
            university_or_body="British Council + universities", scope="University-group",
            amount_type="Partial", amount_detail="Often ~10,000 GBP toward tuition", currency="GBP",
            degree_levels="PG", nationality_rules="India eligible in many listings",
            deadline=date(2026, 5, 31), status="Open", confidence="Estimate",
            source_url="https://study-uk.britishcouncil.org", last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-003", name="Manchester Global Futures", country="United Kingdom",
            university_or_body="University of Manchester", scope="University-specific",
            amount_type="Partial", amount_detail="Banded international awards", currency="GBP",
            degree_levels="PG", min_ielts=6.5, nationality_rules="International",
            deadline=date(2026, 5, 31), status="Open", confidence="Estimate",
            source_url="https://www.manchester.ac.uk", last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-004", name="DAAD Study Scholarships", country="Germany",
            university_or_body="DAAD", scope="National", amount_type="Partial",
            amount_detail="Monthly stipend components", currency="EUR", degree_levels="PG",
            nationality_rules="Country list based", deadline=date(2026, 10, 15),
            status="Open", confidence="Confirmed", source_url="https://www.daad.de",
            last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-005", name="U of T International Scholarships", country="Canada",
            university_or_body="University of Toronto", scope="University-specific",
            amount_type="Partial", amount_detail="Merit international awards", currency="CAD",
            degree_levels="UG,PG", min_ielts=7.0, nationality_rules="International",
            deadline=date(2026, 1, 15), status="Open", confidence="Estimate",
            source_url="https://www.utoronto.ca", last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-006", name="Australia Awards", country="Australia",
            university_or_body="DFAT", scope="National", amount_type="Full",
            amount_detail="Tuition + living + more", currency="AUD", degree_levels="PG",
            nationality_rules="Eligible countries list — verify", deadline=date(2026, 4, 30),
            status="Watch", confidence="Confirmed", source_url="https://www.dfat.gov.au",
            last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-007", name="UCD Global Excellence", country="Ireland",
            university_or_body="UCD", scope="University-specific", amount_type="Partial",
            amount_detail="Tuition scholarship bands", currency="EUR", degree_levels="UG,PG",
            min_ielts=6.5, nationality_rules="International", deadline=date(2026, 6, 30),
            status="Open", confidence="Estimate", source_url="https://www.ucd.ie/global",
            last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-008", name="ASU New American University", country="United States",
            university_or_body="Arizona State University", scope="University-specific",
            amount_type="Partial", amount_detail="Merit scholarship tiers", currency="USD",
            degree_levels="UG,PG", min_ielts=6.5, nationality_rules="International",
            deadline=date(2026, 4, 1), status="Open", confidence="Estimate",
            source_url="https://www.asu.edu", last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-009", name="JN Tata Endowment", country="Multi",
            university_or_body="JN Tata Endowment", scope="External", amount_type="Partial",
            amount_detail="Loan-scholarship style support", currency="INR", degree_levels="PG",
            nationality_rules="Indian nationals", deadline=date(2026, 3, 15),
            status="Watch", confidence="Estimate",
            source_url="https://www.jntataendowment.org", last_verified=date(2026, 8, 1),
        ),
        Scholarship(
            schol_code="SCH-010", name="Melbourne International Scholarships", country="Australia",
            university_or_body="University of Melbourne", scope="University-specific",
            amount_type="Partial", amount_detail="Tuition fee remission bands", currency="AUD",
            degree_levels="PG", min_ielts=6.5, nationality_rules="International",
            deadline=date(2026, 4, 30), status="Open", confidence="Estimate",
            source_url="https://scholarships.unimelb.edu.au", last_verified=date(2026, 8, 1),
        ),
    ]
    db.add_all(scholarships)

    visas = [
        VisaCriticalItem(country="United Kingdom", item_name="CAS + TB test",
                         why_matters="Required before visa filing", lead_time_text="4-8 weeks",
                         owner_role="Both", notes_2026="GR 2yr if apply by 31 Dec 2026", active=True),
        VisaCriticalItem(country="Germany", item_name="Blocked account EUR 11904",
                         why_matters="Visa financial evidence", lead_time_text="3-6 weeks",
                         owner_role="Student+Counsellor", notes_2026="Accuracy critical", active=True),
        VisaCriticalItem(country="Germany", item_name="APS / HRDA / Apostille",
                         why_matters="Academic screening + legalisation", lead_time_text="6-12 weeks",
                         owner_role="Student", notes_2026="Order: APS/HRDA then Apostille where required", active=True),
        VisaCriticalItem(country="Canada", item_name="PAL + funds + CLB planning",
                         why_matters="Application completeness / PGWP", lead_time_text="Per case",
                         owner_role="Both", notes_2026="PGWP field list frozen 2026", active=True),
        VisaCriticalItem(country="Australia", item_name="Genuine Student answers + funds",
                         why_matters="Scored visa narrative + living costs", lead_time_text="2-4 weeks prep",
                         owner_role="Both", notes_2026="Four ~150-word answers", active=True),
        VisaCriticalItem(country="United States", item_name="I-20 SEVIS + OPT fee planning",
                         why_matters="Visa interview + later work auth cost", lead_time_text="2-4 weeks + OPT window",
                         owner_role="Student", notes_2026="Fixed F-1 admission awareness", active=True),
    ]
    db.add_all(visas)
    db.commit()

    result = rebuild_alerts(db)
    print("Seed complete.")
    print("Programmes:", db.query(ProgrammeIntake).count())
    print("Scholarships:", db.query(Scholarship).count())
    print("Visa items:", db.query(VisaCriticalItem).count())
    print("Alerts:", result)
    db.close()


if __name__ == "__main__":
    seed()
