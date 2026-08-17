import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, PhoneMissed, AlertTriangle, Paperclip, Trash2, Download, Plus, X } from 'lucide-react';
import { getLead, getLeadChecklist, updateLead, listFollowUps, createFollowUp } from '../api/leads';
import { listApplications, createApplication } from '../api/applications';
import { listTransactions } from '../api/transactions';
import { listReferrals } from '../api/referrals';
import { listTestScores } from '../api/testScores';
import { listActivity } from '../api/activity';
import { listCounselors } from '../api/counselors';
import { listLeadDocuments, uploadLeadDocument, updateLeadDocument, deleteLeadDocument } from '../api/leadDocuments';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/CountsContext';
import { formatActivityMeta } from '../utils/formatActivityMeta';
import { downloadUrl } from '../utils/documentActions';
import { confirmDeleteToast, confirmActionToast } from '../utils/confirmDeleteToast';
import { usePipelineStages } from '../hooks/usePipelineStages';
import { useCountryProcesses } from '../hooks/useCountryProcesses';
import { COUNTRY_SUGGESTIONS, COURSE_LEVELS, TARGET_INTAKES, QUALIFICATIONS, SPECIALIZATION_LABELS } from '../constants/leadFieldOptions';
import { EDUCATION_LEVELS, BOARD_LABEL_BY_LEVEL, QUALIFICATIONS_WITH_BACHELORS, getCascadeLevels } from '../constants/educationLevels';
import StatusBadge, { LEAD_STATUS_LABELS } from '../components/StatusBadge';
import ApplicationStatusBadge from '../components/ApplicationStatusBadge';
import TransactionStatusBadge from '../components/TransactionStatusBadge';
import TransactionFormModal from '../components/TransactionFormModal';
import ScoreExplanation from '../components/ScoreExplanation';
import TrackerMatchesSection from '../components/TrackerMatchesSection';
import TestScoreStatusBadge from '../components/TestScoreStatusBadge';
import TestScoreFormModal from '../components/TestScoreFormModal';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { ACQUISITION_SOURCE_LABELS } from '../constants/acquisitionSources';
import { TransactionTypeLabels } from '../constants/transactionTypes';

const ATTACHMENT_STATUSES = ['Not Required', 'Pending', 'Completed'];
const ATTACHMENT_STATUS_CLASS = { 'Not Required': 'badge-lost', Pending: 'badge-contacted', Completed: 'badge-enrolled' };

// Maps each PipelineStage.requiredFieldsToExit key (13_BLUEPRINT_PIPELINE_GATES.md /
// server/seed/pipelineStages.js) to how it's actually edited here — mirrors
// server/services/stageGate.js's FIELD_CHECKS field-by-field, so a gate failure's
// `item` always resolves to something the counselor can act on directly, not a dead end.
const REQUIRED_FIELD_META = {
  assignedTo: { kind: 'link', label: 'Assigned Counselor', hint: 'set it above in Contact Information (admin only)', sectionId: 'section-contact' },
  nextAction: { kind: 'text', leadField: 'nextAction', label: 'Next Action', placeholder: 'e.g. Call to discuss shortlisted universities' },
  // These six are edited in the always-visible Academic & Target Profile section
  // below, not re-rendered per-stage here — a lead's target country doesn't stop
  // existing once it advances past Contacted, so it shouldn't disappear from view
  // either. This is just a pointer + the glow target for a gate failure.
  targetCountry1: { kind: 'link', label: 'Target Country', hint: 'fill it in below in Academic & Target Profile', sectionId: 'section-profile' },
  targetCourseLevel: { kind: 'link', label: 'Target Course Level', hint: 'fill it in below in Academic & Target Profile', sectionId: 'section-profile' },
  highestQualification: { kind: 'link', label: 'Highest Qualification', hint: 'fill it in below in Academic & Target Profile', sectionId: 'section-profile' },
  passingYear: { kind: 'link', label: 'Passing Year', hint: 'fill it in below in Academic & Target Profile', sectionId: 'section-profile' },
  budgetRange: { kind: 'link', label: 'Budget Range', hint: 'fill it in below in Academic & Target Profile', sectionId: 'section-profile' },
  targetIntake: { kind: 'link', label: 'Target Intake', hint: 'fill it in below in Academic & Target Profile', sectionId: 'section-profile' },
  shortlist: { kind: 'checkbox', leadField: 'shortlistSaved', label: 'Shortlist saved' },
  submittedApplication: { kind: 'link', label: 'Submitted application', hint: 'start or advance an application below', sectionId: 'section-applications' },
  offerOnFile: { kind: 'link', label: 'Offer on file', hint: 'mark an application Offer Received below', sectionId: 'section-applications' },
  depositProof: { kind: 'date', leadField: 'depositDate', label: 'Deposit Date' },
  visaForm: { kind: 'checkbox', leadField: 'visaFormSubmitted', label: 'Visa form submitted' },
  financials: { kind: 'checkbox', leadField: 'financialsSubmitted', label: 'Financials submitted' },
  visaReceipt: { kind: 'date', leadField: 'visaDate', label: 'Visa Filed Date' },
  visaResult: { kind: 'text', leadField: 'visaStatus', label: 'Visa Result' },
  travelPlan: { kind: 'checkbox', leadField: 'travelPlanConfirmed', label: 'Travel plan confirmed' },
  housingPlan: { kind: 'checkbox', leadField: 'housingPlanConfirmed', label: 'Housing plan confirmed' },
  forexPlan: { kind: 'checkbox', leadField: 'forexPlanConfirmed', label: 'Forex plan confirmed' },
  enrollmentConfirmation: { kind: 'text', leadField: 'enrolledUniversity', label: 'Enrolled University' },
  // lostReason has its own dedicated input in the Status section, not repeated here.
  duplicateOfLeadId: { kind: 'note', label: 'Duplicate of lead', hint: 'set automatically by the merge workflow, not editable' },
};

// PipelineStage.requiredDocsToExit keys (server/seed/pipelineStages.js), humanized —
// wording matches the business's own Required_Docs_To_Exit reference sheet. No
// per-document instance tracking exists yet (that's Chunk 16/18's DocumentRequirement
// system), so this names the requirement, not a checkbox tied to a specific upload.
const REQUIRED_DOC_LABELS = {
  country_core: 'Country checklist — core documents for the destination country',
  sop_if_required: 'Statement of Purpose (SOP) — if required',
  application_documents: 'Application documents',
  offer_letter: 'Offer letter',
  deposit_receipt: 'Deposit receipt',
  visa_checklist: 'Visa checklist',
  submission_proof: 'Visa submission proof',
  visa_result: 'Visa decision document',
  ticket_or_housing: 'Flight ticket or housing proof',
  enrollment_letter: 'Enrollment letter',
};

// Always-visible academic/target profile fields — the one place these are actually
// edited (Pipeline Requirements only links here now). Not stage-gated: a lead's
// target country doesn't stop mattering once it advances past Contacted, so it has
// to stay visible and editable for the life of the lead, not just while that
// particular field happens to be the current stage's own exit requirement.
const PROFILE_FIELD_META = {
  highestQualification: { kind: 'select', leadField: 'highestQualification', label: 'Highest Qualification', options: QUALIFICATIONS },
  // No static Passing Year entry here — ProfileSection renders one per education
  // level (10th, 12th, ...) based on highestQualification instead, falling back to a
  // single generic one only when highestQualification has no defined cascade (empty
  // or 'Other').
  // targetCountry1 stays the one field that drives HRDA/Apostille/document-checklist
  // logic server-side — deliberately not folded into the open-ended list below.
  targetCountry1: { kind: 'text-datalist', leadField: 'targetCountry1', label: 'Target Country 1', options: COUNTRY_SUGGESTIONS },
  // additionalTargetCountries (2026-08-07, replaces the old single targetCountry2)
  // is an array — rendered by the dedicated AdditionalCountriesField component
  // below, not through this generic single-value metadata map.
  targetCourseLevel: { kind: 'select', leadField: 'targetCourseLevel', label: 'Target Course Level', options: COURSE_LEVELS },
  targetField: { kind: 'text', leadField: 'targetField', label: 'Target Field of Study' },
  targetIntake: { kind: 'select', leadField: 'targetIntake', label: 'Target Intake', options: TARGET_INTAKES },
  budgetRange: { kind: 'text', leadField: 'budgetRange', label: 'Budget Range' },
};

// Same red border + glow as the intake form's missing-required-field indicator
// (`.form-group.has-error`, LeadNew.jsx) — one visual language for "this needs filling
// in" across the app, not a separate ad-hoc highlight style here.
function RequirementField({ meta, value, highlighted, onSave }) {
  const [local, setLocal] = useState(value ?? '');
  useEffect(() => setLocal(value ?? ''), [value]);
  const groupClass = `form-group${highlighted ? ' has-error' : ''}`;

  if (meta.kind === 'checkbox') {
    return (
      <label
        className="flex items-center gap-2 text-sm"
        style={highlighted ? { border: '1px solid var(--destructive)', borderRadius: 4, padding: '4px 6px', boxShadow: '0 0 0 2px var(--destructive-light)' } : { padding: '4px 6px' }}
      >
        <input type="checkbox" checked={!!value} onChange={(e) => onSave(e.target.checked)} />
        {meta.label}
      </label>
    );
  }
  if (meta.kind === 'select') {
    return (
      <div className={groupClass}>
        <label>{meta.label}</label>
        <select className="form-select" value={value || ''} onChange={(e) => onSave(e.target.value)}>
          {meta.options.map((o) => <option key={o} value={o}>{o || 'Select…'}</option>)}
        </select>
      </div>
    );
  }
  if (meta.kind === 'date') {
    return (
      <div className={groupClass}>
        <label>{meta.label}</label>
        <input className="form-input" type="date" value={value ? String(value).slice(0, 10) : ''} onChange={(e) => onSave(e.target.value || null)} />
      </div>
    );
  }
  if (meta.kind === 'text-datalist') {
    return (
      <div className={groupClass}>
        <label>{meta.label}</label>
        <input className="form-input" list="pf-country-suggestions" value={local} onChange={(e) => setLocal(e.target.value)} onBlur={() => onSave(local)} />
      </div>
    );
  }
  return (
    <div className={groupClass}>
      <label>{meta.label}</label>
      <input
        className="form-input"
        type={meta.kind === 'number' ? 'number' : 'text'}
        placeholder={meta.placeholder}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => onSave(local)}
      />
    </div>
  );
}

// 2026-08-07 — additionalTargetCountries is an open-ended array (replaces the old
// single targetCountry2 field), so it doesn't fit RequirementField's single-value
// metadata-driven rendering. Local array state edited freely, saved (via onSave,
// same onSaveField('additionalTargetCountries', ...) callback the rest of this
// section uses) immediately on add/remove and on blur for in-place edits — same
// blur-to-save convention as RequirementField's own text-datalist kind.
function AdditionalCountriesField({ value, onSave }) {
  const [local, setLocal] = useState(value || []);
  useEffect(() => setLocal(value || []), [value]);

  function update(i, v) {
    setLocal((arr) => arr.map((c, idx) => (idx === i ? v : c)));
  }
  function add() {
    const next = [...local, ''];
    setLocal(next);
  }
  function remove(i) {
    const next = local.filter((_, idx) => idx !== i);
    setLocal(next);
    onSave(next);
  }

  return (
    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
      <label>Additional Target Countries</label>
      <div className="flex flex-col gap-2">
        {local.map((country, i) => (
          <div key={i} className="flex gap-2">
            <input
              className="form-input"
              list="pf-country-suggestions"
              value={country}
              onChange={(e) => update(i, e.target.value)}
              onBlur={() => onSave(local)}
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => remove(i)} title="Remove this country">
              <X size={14} />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={add}>
          <span className="flex items-center gap-1.5"><Plus size={14} /> Add another country</span>
        </button>
      </div>
    </div>
  );
}

function scrollToSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function SectionCard({ id, title, action, children }) {
  return (
    <div className="section-card" id={id}>
      <div className="section-header">
        <h3>{title}</h3>
        {action}
      </div>
      <div style={{ padding: 20 }}>{children}</div>
    </div>
  );
}

// Data-driven off the same PipelineStage config the backend gates on (Chunk 11's own
// acceptance criterion) — whatever the current stage actually requires to exit is
// exactly what renders here, nothing hardcoded per-stage on the frontend.
function PipelineRequirementsSection({ lead, stage, highlightedFields, onSaveField, documentCount }) {
  if (!stage) {
    return (
      <SectionCard title="Pipeline Requirements">
        <p className="text-sm text-(--fg-muted)">Loading stage configuration…</p>
      </SectionCard>
    );
  }
  if (stage.terminal) {
    return (
      <SectionCard title="Pipeline Requirements">
        <p className="text-sm text-(--fg-muted)">This is a terminal stage — nothing further to exit into.</p>
      </SectionCard>
    );
  }

  const fieldKeys = stage.requiredFieldsToExit.filter((k) => k !== 'lostReason');
  const hasDocs = stage.requiredDocsToExit?.length > 0;

  return (
    <SectionCard title={`Pipeline Requirements — ${stage.name}`}>
      {fieldKeys.length === 0 && !hasDocs && (
        <p className="text-sm text-(--fg-muted)">No additional data required to advance from this stage.</p>
      )}
      <div className="detail-grid">
        {fieldKeys.map((key) => {
          const meta = REQUIRED_FIELD_META[key];
          if (!meta) return null;
          if (meta.kind === 'link' || meta.kind === 'note') {
            // No pf-${key} id here — link entries aren't a scroll/glow target
            // themselves, they point at the section that has the real one.
            return (
              <div key={key} className="text-sm">
                <div className="detail-field-label">{meta.label}</div>
                {meta.kind === 'link' ? (
                  <button type="button" onClick={() => scrollToSection(meta.sectionId)} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>
                    {meta.hint}
                  </button>
                ) : (
                  <span className="text-(--fg-muted)">{meta.hint}</span>
                )}
              </div>
            );
          }
          return (
            <div key={key} id={`pf-${key}`}>
              <RequirementField meta={meta} value={lead[meta.leadField]} highlighted={highlightedFields.has(key)} onSave={(v) => onSaveField(meta.leadField, v)} />
            </div>
          );
        })}
      </div>
      {hasDocs && (
        <div className="mt-3">
          <div className="detail-field-label">Documents needed for this stage</div>
          <ul style={{ margin: '4px 0 8px 18px', fontSize: '0.8125rem' }}>
            {stage.requiredDocsToExit.map((key) => (
              <li key={key}>{REQUIRED_DOC_LABELS[key] || key}</li>
            ))}
          </ul>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => scrollToSection('section-attachments')}>
            {documentCount} of {stage.requiredDocsToExit.length} uploaded — go to Attachments
          </button>
        </div>
      )}
    </SectionCard>
  );
}

// Always visible, regardless of current stage — the counterpart to
// PipelineRequirementsSection's per-stage view. This is the one place these fields
// are actually edited; a lead's target country/budget/qualification don't stop
// mattering once the lead moves past whichever stage first required them.
function ProfileSection({ lead, highlightedFields, onSaveField }) {
  const specializationLabel = SPECIALIZATION_LABELS[lead.highestQualification];
  const isDiploma = lead.highestQualification === 'Diploma';
  const hasBachelors = QUALIFICATIONS_WITH_BACHELORS.includes(lead.highestQualification);
  // Diploma's own fork (10th vs 12th) still matters when a Bachelor's (or Master's/
  // PhD) was reached via lateral entry after a Diploma, not just when Diploma itself
  // is the highest qualification.
  const showDiplomaFork = isDiploma || (hasBachelors && lead.bachelorsAfterLevel === 'diploma');
  // Falls back to 10th + 12th when highestQualification isn't set yet (e.g. a
  // WordPress-sourced lead, which captures tenthMarks/twelfthMarks directly but has
  // no highestQualification field on the form) so that already-captured data isn't
  // hidden behind an unset dropdown — nearly every lead has done at least these two.
  const cascadeLevels = getCascadeLevels(lead.highestQualification, {
    diplomaAfterLevel: lead.diplomaAfterLevel,
    bachelorsAfterLevel: lead.bachelorsAfterLevel,
  }) || ['tenth', 'twelfth'];

  return (
    <SectionCard id="section-profile" title="Academic & Target Profile">
      <div className="detail-grid">
        {Object.entries(PROFILE_FIELD_META).map(([key, meta]) => (
          <div key={key} id={`pf-${key}`}>
            <RequirementField meta={meta} value={lead[meta.leadField]} highlighted={highlightedFields.has(key)} onSave={(v) => onSaveField(meta.leadField, v)} />
          </div>
        ))}
        <AdditionalCountriesField
          value={lead.additionalTargetCountries}
          onSave={(v) => onSaveField('additionalTargetCountries', v)}
        />
        {specializationLabel && (
          <div id="pf-qualificationSpecialization">
            <RequirementField
              meta={{ kind: 'text', leadField: 'qualificationSpecialization', label: specializationLabel }}
              value={lead.qualificationSpecialization}
              highlighted={highlightedFields.has('qualificationSpecialization')}
              onSave={(v) => onSaveField('qualificationSpecialization', v)}
            />
          </div>
        )}
      </div>

      {/* Education history — cascades off Highest Qualification: a Bachelor's lead is
          asked for 10th, 12th, and Bachelor's marks/board/year, not just Bachelor's
          alone, since that's the full academic history admissions actually needs. */}
      <div className="mt-4">
        <div className="detail-section-title">Education History</div>
          {hasBachelors && (
            <div className="form-group mb-3" style={{ maxWidth: 260 }}>
              <label>Bachelor's taken after</label>
              <select
                className="form-select"
                value={lead.bachelorsAfterLevel || 'twelfth'}
                onChange={(e) => onSaveField('bachelorsAfterLevel', e.target.value)}
              >
                <option value="twelfth">12th (direct)</option>
                <option value="diploma">Diploma (lateral entry)</option>
              </select>
            </div>
          )}
          {showDiplomaFork && (
            <div className="form-group mb-3" style={{ maxWidth: 260 }}>
              <label>Diploma taken after</label>
              <select
                className="form-select"
                value={lead.diplomaAfterLevel || 'twelfth'}
                onChange={(e) => onSaveField('diplomaAfterLevel', e.target.value)}
              >
                <option value="tenth">10th (polytechnic diploma)</option>
                <option value="twelfth">12th</option>
              </select>
            </div>
          )}
          <div className="flex flex-col gap-3">
            {cascadeLevels.map((level) => (
              <div key={level}>
                <div className="text-sm font-medium mb-1.5">{EDUCATION_LEVELS.find((l) => l.key === level).label}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  <div id={`pf-${level}Marks`}>
                    <RequirementField
                      meta={{ kind: 'text', leadField: `${level}Marks`, label: 'Marks / Percentage' }}
                      value={lead[`${level}Marks`]}
                      highlighted={highlightedFields.has(`${level}Marks`)}
                      onSave={(v) => onSaveField(`${level}Marks`, v)}
                    />
                  </div>
                  <div id={`pf-${level}Board`}>
                    <RequirementField
                      meta={{ kind: 'text', leadField: `${level}Board`, label: BOARD_LABEL_BY_LEVEL[level] }}
                      value={lead[`${level}Board`]}
                      highlighted={highlightedFields.has(`${level}Board`)}
                      onSave={(v) => onSaveField(`${level}Board`, v)}
                    />
                  </div>
                  <div id={`pf-${level}PassingYear`}>
                    <RequirementField
                      meta={{ kind: 'number', leadField: `${level}PassingYear`, label: 'Passing Year' }}
                      value={lead[`${level}PassingYear`]}
                      highlighted={highlightedFields.has(`${level}PassingYear`)}
                      onSave={(v) => onSaveField(`${level}PassingYear`, v)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      <datalist id="pf-country-suggestions">
        {COUNTRY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
      </datalist>
    </SectionCard>
  );
}

const STEP_STATUS_META = {
  Complete: { label: 'Complete', color: '#059669' },
  'In Progress': { label: 'In Progress', color: '#2563EB' },
  'Not Started': { label: 'Not Started', color: '#94A3B8' },
};

function StepStatusBadge({ status }) {
  const meta = STEP_STATUS_META[status] || STEP_STATUS_META['Not Started'];
  return (
    <span className="badge" style={{ background: `${meta.color}22`, color: meta.color, flexShrink: 0 }}>
      {meta.label}
    </span>
  );
}

// Chunk 15/17 — resolved country process (ordered steps, HRDA/Apostille flags) plus,
// as of Chunk 17, the derived admission checklist: per-step progress, pending-document
// count, HRDA/Apostille progress, and Can-Advance. `checklist.canAdvance` is always the
// same value the actual stage gate would compute (server/services/admissionChecklist.js
// calls getExitReadiness directly, never a parallel formula) — this can never disagree
// with what clicking a stage-advance button in Status actually does. The manual HRDA/
// Apostille toggle (Q6/Q9) reuses RequirementField's existing checkbox pattern.
function CountryProcessSection({ lead, countryProcesses, checklist, highlightedFields, onSaveField }) {
  if (!lead.targetCountry1) {
    return (
      <SectionCard title="Admission Checklist">
        <p className="text-sm text-(--fg-muted)">
          Set a Target Country above in Academic &amp; Target Profile to see its process steps and
          HRDA/Apostille requirements.
        </p>
      </SectionCard>
    );
  }

  if (countryProcesses === null || !checklist) {
    return (
      <SectionCard title="Admission Checklist">
        <p className="text-sm text-(--fg-muted)">Loading checklist…</p>
      </SectionCard>
    );
  }

  const process = countryProcesses[lead.targetCountry1];

  return (
    <SectionCard title="Admission Checklist">
      {!process ? (
        <p className="text-sm text-(--fg-muted)">
          No country-specific process configured for <strong>{lead.targetCountry1}</strong> — general
          documents only. This lead still moves through the pipeline normally.
        </p>
      ) : (
        <div className="mb-4">
          <div className="detail-field-label mb-2">{process.country} — {process.visaType || 'Process steps'}</div>
          <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', fontSize: '0.8125rem' }}>
            {checklist.steps.map((step) => (
              <li key={step.order} className="flex items-center justify-between gap-2" style={{ padding: '3px 0' }}>
                <span style={{ fontWeight: step.status === 'In Progress' ? 700 : 400, color: step.status === 'In Progress' ? 'var(--primary)' : 'inherit' }}>
                  {step.name}
                  {step.notes && <span className="text-(--fg-muted)"> — {step.notes}</span>}
                </span>
                <StepStatusBadge status={step.status} />
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex flex-wrap gap-4 mb-3 text-sm">
        <span>Docs pending: <strong>{checklist.docsPending}</strong></span>
        <span>HRDA: <strong>{checklist.hrdaPending ? 'Pending' : 'Clear'}</strong></span>
        <span>Apostille: <strong>{checklist.apostillePending ? 'Pending' : 'Clear'}</strong></span>
        {/* Chunk 27 — informational only, no per-university score data exists to gate
            on, so this never affects canAdvance below. */}
        <span>Test score: <strong>{checklist.testScoreReady ? 'On file' : 'None on file'}</strong></span>
      </div>
      <div
        className="mb-3 rounded px-3 py-2 text-sm"
        style={{
          background: checklist.canAdvance ? 'var(--accent-light)' : 'var(--destructive-light)',
          color: checklist.canAdvance ? 'var(--accent)' : 'var(--destructive)',
        }}
      >
        {checklist.canAdvance ? (
          'Ready to advance to the next stage.'
        ) : (
          <>
            Not yet ready to advance:{' '}
            {checklist.blockingReasons.map((f) => f.item).join(', ') || 'see Pipeline Requirements above'}.
          </>
        )}
      </div>

      <div className="detail-grid">
        <RequirementField
          meta={{ kind: 'checkbox', leadField: 'hrdaRequired', label: 'HRDA Required' }}
          value={lead.hrdaRequired}
          highlighted={highlightedFields.has('hrdaRequired')}
          onSave={(v) => onSaveField('hrdaRequired', v)}
        />
        <RequirementField
          meta={{ kind: 'checkbox', leadField: 'apostilleRequired', label: 'Apostille Required' }}
          value={lead.apostilleRequired}
          highlighted={highlightedFields.has('apostilleRequired')}
          onSave={(v) => onSaveField('apostilleRequired', v)}
        />
      </div>
      <p className="text-xs text-(--fg-muted) mt-2">
        Auto-set from the target country; toggle manually if this specific lead's situation differs
        (e.g. a USA university that does require an Apostille).
      </p>
    </SectionCard>
  );
}

function AttachmentStatusSelect({ value, onChange }) {
  return (
    <select
      className={`badge ${ATTACHMENT_STATUS_CLASS[value] || 'badge-lost'}`}
      style={{ border: 'none', cursor: 'pointer' }}
      value={value}
      onChange={onChange}
    >
      {ATTACHMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}

// Chunk 16 — the document's own lifecycle (separate from the Apostille/HRDA attestation
// badges above, which are unrelated per-attestation progress).
const DOC_STATUS_META = {
  Pending: { label: 'Pending', color: '#94A3B8' },
  Received: { label: 'Received', color: '#2563EB' },
  Verified: { label: 'Verified', color: '#059669' },
  Rejected: { label: 'Rejected', color: '#DC2626' },
  Waived: { label: 'Waived', color: '#7C3AED' },
  NotRequired: { label: 'Not Required', color: '#94A3B8' },
};

function DocStatusBadge({ status }) {
  const meta = DOC_STATUS_META[status] || DOC_STATUS_META.Pending;
  return (
    <span className="badge" style={{ background: `${meta.color}22`, color: meta.color }}>
      {meta.label}
    </span>
  );
}

function defaultNextFollowUpDate() {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d.toISOString().slice(0, 10);
}

export default function LeadDetail() {
  const { id: leadId } = useParams();
  const { auth } = useAuth();
  const { refresh: refreshCounts } = useCounts();
  // Matches the backend's reassignment guard in leadController.updateLead exactly.
  const canReassign = !!auth?.user?.canSeeAll && !!auth?.user?.canOwnLeads;
  const [lead, setLead] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [checklist, setChecklist] = useState(null);
  const [applications, setApplications] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [testScores, setTestScores] = useState([]);
  const [showTestScoreModal, setShowTestScoreModal] = useState(false);
  const [editingTestScore, setEditingTestScore] = useState(null);
  // Chunk 25 — whether this lead was itself referred by someone, surfaced read-only.
  const [referredBy, setReferredBy] = useState(null);
  const [activity, setActivity] = useState([]);
  const [counselors, setCounselors] = useState(null);
  const [lostReason, setLostReason] = useState('');
  const [form, setForm] = useState({ type: 'call', notes: '', nextFollowUpDate: defaultNextFollowUpDate() });
  const [saving, setSaving] = useState(false);
  const [startingApplication, setStartingApplication] = useState(false);
  const [error, setError] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [docForm, setDocForm] = useState({ name: '', file: null, apostilleStatus: 'Not Required', hrdaStatus: 'Not Required' });
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState(null);
  const [rejectingDocId, setRejectingDocId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [gateFailures, setGateFailures] = useState(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const stagesByCode = usePipelineStages();
  const countryProcesses = useCountryProcesses();

  // Every currently-missing field glows at once as soon as a transition is rejected —
  // no need to click each failure individually to find out what it points at. Clears
  // itself the moment gateFailures does (a fresh attempt or a field save resets both).
  const highlightedFields = new Set((gateFailures || []).filter((f) => f.type === 'field').map((f) => f.item));
  // The gate's own "passingYear" key doesn't correspond to a single field anymore —
  // it resolves (server-side, stageGate.js) to whichever education level matches this
  // lead's highestQualification, so glow that specific field, not a dead generic one.
  if (highlightedFields.has('passingYear') && lead?.highestQualification) {
    const levels = getCascadeLevels(lead.highestQualification, {
      diplomaAfterLevel: lead.diplomaAfterLevel,
      bachelorsAfterLevel: lead.bachelorsAfterLevel,
    });
    const topLevel = levels?.[levels.length - 1];
    if (topLevel) highlightedFields.add(`${topLevel}PassingYear`);
  }

  function loadDocuments() {
    if (!leadId) return;
    listLeadDocuments(leadId).then((data) => setDocuments(data.documents));
  }

  function loadChecklist() {
    if (!leadId) return;
    getLeadChecklist(leadId).then((data) => setChecklist(data.checklist));
  }

  // Transactions are canSeeAll-gated server-side (Chunk 23, same convention as
  // Reports/Alerts) — skip the doomed request entirely for a role that would just 403.
  function loadTransactions() {
    if (!leadId || !auth?.user?.canSeeAll) return;
    listTransactions({ lead: leadId }).then((data) => setTransactions(data.transactions));
  }

  function load() {
    if (!leadId) return;
    getLead(leadId).then((data) => {
      setLead(data.lead);
      setLostReason(data.lead.lostReason || '');
    });
    listFollowUps(leadId).then((data) => setFollowUps(data.followUps));
    listApplications({ lead: leadId }).then((data) => setApplications(data.applications));
    listActivity({ entityType: 'Lead', entityId: leadId, limit: 10 }).then((data) => setActivity(data.activity));
    loadDocuments();
    loadChecklist();
    loadTransactions();
    listReferrals({ newLead: leadId, limit: 1 }).then((data) => setReferredBy(data.referrals[0] || null));
    listTestScores({ lead: leadId }).then((data) => setTestScores(data.testScores));
  }

  useEffect(load, [leadId]);

  useEffect(() => {
    if (canReassign) listCounselors().then((data) => setCounselors(data.counselors));
  }, [canReassign]);

  async function handleAssignedToChange(e) {
    const assignedTo = e.target.value || null;
    const data = await updateLead(leadId, { assignedTo });
    setLead(data.lead);
    loadChecklist();
    refreshCounts();
  }

  // The gate (13_BLUEPRINT_PIPELINE_GATES.md) can reject a transition with a
  // structured failure list — this is the one place that list gets surfaced as a
  // checklist rather than a generic error string, per the blueprint's own UX guidance.
  async function attemptStatusChange(status) {
    setStatusSaving(true);
    setGateFailures(null);
    try {
      const payload = { status };
      if (status === 'LOST') payload.lostReason = lostReason;
      const data = await updateLead(leadId, payload);
      setLead(data.lead);
      loadChecklist();
      refreshCounts();
    } catch (err) {
      const failures = err.response?.data?.data?.failures;
      if (failures) setGateFailures(failures);
      else toast.error(err.response?.data?.error || 'Could not change status');
    } finally {
      setStatusSaving(false);
    }
  }

  async function handleRequirementFieldSave(leadField, value) {
    const data = await updateLead(leadId, { [leadField]: value });
    setLead(data.lead);
    setGateFailures(null);
    loadChecklist();
    refreshCounts();
  }

  // Clicking a gate failure jumps straight to what fixes it, instead of leaving the
  // counselor to hunt for the field themselves (Chunk 11's own acceptance bar: "links
  // from failures to missing fields or documents").
  function handleFailureClick(failure) {
    if (failure.type === 'document' || failure.type === 'attestation') {
      scrollToSection('section-attachments');
      return;
    }
    const meta = REQUIRED_FIELD_META[failure.item];
    if (!meta) return;
    if (meta.kind === 'link') {
      scrollToSection(meta.sectionId);
      return;
    }
    // The field is already glowing (highlightedFields, derived from gateFailures) —
    // clicking just brings it into view, no separate timed highlight needed.
    document.getElementById(`pf-${failure.item}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Raw config keys ("targetCountry1") read as noise to a counselor — show the same
  // label the Pipeline Requirements field below uses instead.
  function failureLabel(failure) {
    return REQUIRED_FIELD_META[failure.item]?.label || failure.item;
  }

  function isFailureLinkable(failure) {
    return failure.type === 'document' || failure.type === 'attestation' || !!REQUIRED_FIELD_META[failure.item];
  }

  async function handleLostReasonBlur() {
    if (lead?.status !== 'LOST') return;
    const data = await updateLead(leadId, { lostReason });
    setLead(data.lead);
  }

  async function handleStartApplication() {
    setStartingApplication(true);
    try {
      await createApplication({ lead: leadId });
      listApplications({ lead: leadId }).then((data) => setApplications(data.applications));
      refreshCounts();
    } finally {
      setStartingApplication(false);
    }
  }

  async function handleFollowUpSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createFollowUp(leadId, {
        type: form.type,
        notes: form.notes,
        nextFollowUpDate: form.nextFollowUpDate || null,
      });
      setForm({ type: 'call', notes: '', nextFollowUpDate: defaultNextFollowUpDate() });
      load();
      refreshCounts();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not log follow-up');
    } finally {
      setSaving(false);
    }
  }

  async function handleDocUpload(e) {
    e.preventDefault();
    if (!docForm.file || !docForm.name.trim()) return;
    setUploadingDoc(true);
    setDocError(null);
    try {
      const fd = new FormData();
      fd.append('file', docForm.file);
      fd.append('name', docForm.name.trim());
      fd.append('apostilleStatus', docForm.apostilleStatus);
      fd.append('hrdaStatus', docForm.hrdaStatus);
      await uploadLeadDocument(leadId, fd);
      setDocForm({ name: '', file: null, apostilleStatus: 'Not Required', hrdaStatus: 'Not Required' });
      loadDocuments();
      loadChecklist();
      listActivity({ entityType: 'Lead', entityId: leadId, limit: 10 }).then((data) => setActivity(data.activity));
    } catch (err) {
      setDocError(err.response?.data?.error || 'Could not upload document');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function handleDocStatusChange(docId, field, value) {
    const data = await updateLeadDocument(leadId, docId, { [field]: value });
    setDocuments((docs) => docs.map((d) => (d._id === docId ? data.document : d)));
    loadChecklist();
  }

  // Chunk 16 — the document lifecycle (Verify/Reject/Waive), distinct from the
  // apostille/HRDA attestation dropdowns above. Refetches activity too since all three
  // transitions write a distinguishing ActivityLog entry worth seeing immediately.
  async function handleDocFieldChange(docId, updates) {
    try {
      const data = await updateLeadDocument(leadId, docId, updates);
      setDocuments((docs) => docs.map((d) => (d._id === docId ? data.document : d)));
      loadChecklist();
      listActivity({ entityType: 'Lead', entityId: leadId, limit: 10 }).then((d) => setActivity(d.activity));
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update document');
    }
  }

  // Filling an existing Pending requirement instance (generated by
  // leadDocumentEngine.js) rather than creating a new ad hoc row — same upload
  // endpoint, just with leadDocumentId set so the backend fills that row in instead.
  async function handleFillRequirement(leadDocumentId, file) {
    setDocError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('leadDocumentId', leadDocumentId);
      await uploadLeadDocument(leadId, fd);
      loadDocuments();
      loadChecklist();
      listActivity({ entityType: 'Lead', entityId: leadId, limit: 10 }).then((d) => setActivity(d.activity));
    } catch (err) {
      setDocError(err.response?.data?.error || 'Could not upload document');
    }
  }

  function handleDocDelete(doc) {
    confirmDeleteToast(`Remove "${doc.name}"? This can't be undone.`, async () => {
      await deleteLeadDocument(leadId, doc._id);
      setDocuments((docs) => docs.filter((d) => d._id !== doc._id));
      toast.success('Attachment removed');
    });
  }

  if (!lead) return <p className="text-sm text-(--fg-muted)">Loading…</p>;

  // The blueprint's "chosen application" (Chunk 22) — falls back to the first
  // application for ones created before this chunk, where nothing is marked chosen yet.
  const primaryApplication = applications.find((a) => a.isChosen) || applications[0];

  return (
    <div>
      <Link to="/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm text-(--fg-secondary)">
        <ArrowLeft size={14} /> Back to Leads
      </Link>

      <div className="flex items-center gap-3 mb-5">
        <div className="user-avatar" style={{ width: 48, height: 48, fontSize: '1rem', background: 'var(--primary)' }}>
          {lead.name[0]}
        </div>
        <div>
          <div className="text-[1.375rem] font-semibold">{lead.name}</div>
          <div className="flex items-center gap-1.5 mt-1">
            <StatusBadge status={lead.status} />
            <span className="text-xs text-(--fg-secondary)">{lead.source.replace(/_/g, ' ')}</span>
            <select
              className="form-select"
              style={{ width: 'auto', padding: '2px 22px 2px 6px', fontSize: '0.6875rem', height: 'auto' }}
              value={lead.acquisitionSource || ''}
              onChange={(e) => handleRequirementFieldSave('acquisitionSource', e.target.value)}
              title="Acquisition source — the marketing channel this lead came from"
            >
              <option value="">Acquisition source: not set</option>
              {Object.entries(ACQUISITION_SOURCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {lead.leadCode && <span className="text-xs text-(--fg-muted)">· {lead.leadCode}</span>}
          </div>
          {referredBy && (
            <div className="text-xs text-(--fg-muted) mt-1">
              Referred by {referredBy.referrerLead?.name || referredBy.referrerName || referredBy.referrerMobile}
            </div>
          )}
        </div>
      </div>

      {lead.status === 'MERGED' && lead.duplicateOfLeadId && (
        <div
          className="mb-5 flex items-start gap-2 rounded px-3 py-2 text-sm"
          style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}
        >
          <span>
            This lead was merged into{' '}
            <Link to={`/leads/${lead.duplicateOfLeadId._id}`} style={{ textDecoration: 'underline' }}>
              {lead.duplicateOfLeadId.name} ({lead.duplicateOfLeadId.leadCode})
            </Link>
            . All activity, follow-ups, applications, and documents have moved there — this
            record is kept for history only.
          </span>
        </div>
      )}

      {lead.isChurned && (
        <div
          className="mb-5 flex items-start gap-2 rounded px-3 py-2 text-sm"
          style={{ background: 'var(--warning-light)', color: 'var(--warning)' }}
        >
          <PhoneMissed size={16} className="shrink-0 mt-0.5" />
          <span>
            Churned — {lead.callCountSinceLastProgress} calls with no progress. Logging a
            call that moves this lead forward will return it to the main pipeline.
          </span>
        </div>
      )}

      <div className="lead-detail-layout">
        <div className="lead-detail-main">
          <SectionCard id="section-status" title="Status">
            {(() => {
              const currentStage = stagesByCode?.[lead.status];
              const nextStages = currentStage?.allowedNextStages || [];
              const canGoLost = nextStages.includes('LOST') || lead.status === 'LOST';
              return (
                <>
                  <div className="flex gap-2 flex-wrap items-center">
                    {!stagesByCode && <span className="text-sm text-(--fg-muted)">Loading stage options…</span>}
                    {stagesByCode && currentStage?.terminal && (
                      <span className="text-sm text-(--fg-muted)">Terminal stage — no further transitions.</span>
                    )}
                    {nextStages.map((code) => {
                      const isLost = code === 'LOST';
                      const isReopen = lead.status === 'LOST' && code === 'NEW';
                      const label = isReopen ? 'Reopen (Admin only)' : `Move to ${LEAD_STATUS_LABELS[code]}`;
                      // A stage move is a one-click action with no undo path in the
                      // gate (only forward + Lost transitions exist) — confirm first
                      // so a misclick can't silently commit it.
                      const confirmMessage = isReopen
                        ? 'Reopen this lead from Lost? It will go back to New.'
                        : isLost
                          ? 'Mark this lead as Lost?'
                          : `Move this lead to ${LEAD_STATUS_LABELS[code]}?`;
                      return (
                        <button
                          key={code}
                          type="button"
                          className={`btn btn-sm ${isLost ? 'btn-danger' : 'btn-primary'}`}
                          onClick={() =>
                            confirmActionToast(confirmMessage, { confirmLabel: label, danger: isLost }, () => attemptStatusChange(code))
                          }
                          disabled={statusSaving}
                        >
                          {isLost && <AlertTriangle size={14} />}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {canGoLost && (
                    <div className="mt-3">
                      <label className="text-xs text-(--fg-muted) mb-1 block">
                        Lost reason{lead.status !== 'LOST' ? ' (required before moving to Lost)' : ''}
                      </label>
                      <input
                        className="form-input"
                        value={lostReason}
                        onChange={(e) => setLostReason(e.target.value)}
                        onBlur={handleLostReasonBlur}
                      />
                    </div>
                  )}
                </>
              );
            })()}
            {/* Structured gate-failure checklist (13_BLUEPRINT_PIPELINE_GATES.md's own
                UX spec: render a checklist, never a concatenated string). Each linkable
                item jumps to what actually fixes it (Chunk 11). */}
            {gateFailures && (
              <div className="mt-3 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
                <strong>Cannot advance — missing:</strong>
                <ul style={{ margin: '4px 0 0 18px' }}>
                  {gateFailures.map((f, i) => (
                    <li key={i}>
                      {isFailureLinkable(f) ? (
                        <button
                          type="button"
                          onClick={() => handleFailureClick(f)}
                          style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
                        >
                          {failureLabel(f)} — {f.status}
                        </button>
                      ) : (
                        <>{failureLabel(f)} — {f.status}</>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </SectionCard>

          <PipelineRequirementsSection
            lead={lead}
            stage={stagesByCode?.[lead.status]}
            highlightedFields={highlightedFields}
            onSaveField={handleRequirementFieldSave}
            documentCount={documents.length}
          />

          <ProfileSection lead={lead} highlightedFields={highlightedFields} onSaveField={handleRequirementFieldSave} />

          <CountryProcessSection
            lead={lead}
            countryProcesses={countryProcesses}
            checklist={checklist}
            highlightedFields={highlightedFields}
            onSaveField={handleRequirementFieldSave}
          />

          <SectionCard id="section-score" title="Score">
            <ScoreExplanation lead={lead} onPriorityApplied={load} />
          </SectionCard>

          <SectionCard title="Matching Programmes & Scholarships">
            <TrackerMatchesSection lead={lead} />
          </SectionCard>

          <SectionCard
            id="section-applications"
            title="Applications"
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleStartApplication} disabled={startingApplication}>
                {startingApplication ? 'Starting…' : '+ Start Application'}
              </button>
            }
          >
            {applications.length === 0 && <p className="text-sm text-(--fg-muted)">No applications started yet.</p>}
            <div className="flex flex-col gap-2">
              {applications.map((app) => (
                <Link
                  key={app._id}
                  to={`/applications/${app._id}`}
                  className="flex items-center justify-between text-sm hover:underline"
                >
                  <span>{app.targetUniversity || app.destinationCountry || 'Untitled application'}</span>
                  <ApplicationStatusBadge status={app.status} />
                </Link>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            id="section-test-scores"
            title="Test Scores"
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setEditingTestScore(null); setShowTestScoreModal(true); }}>
                + Add Test Score
              </button>
            }
          >
            {testScores.length === 0 && <p className="text-sm text-(--fg-muted)">No test scores logged yet.</p>}
            <div className="flex flex-col gap-2">
              {testScores.map((t) => (
                <button
                  type="button"
                  key={t._id}
                  className="flex items-center justify-between text-sm text-left"
                  onClick={() => { setEditingTestScore(t); setShowTestScoreModal(true); }}
                >
                  <span>{t.testType}{t.overall != null ? ` · ${t.overall}` : ''}</span>
                  <TestScoreStatusBadge status={t.status} />
                </button>
              ))}
            </div>
          </SectionCard>

          {auth?.user?.canSeeAll && (
            <SectionCard
              id="section-financial"
              title="Financial"
              action={
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTransactionModal(true)}>
                  + Add Transaction
                </button>
              }
            >
              {transactions.length === 0 && <p className="text-sm text-(--fg-muted)">No transactions logged yet.</p>}
              <div className="flex flex-col gap-2">
                {transactions.map((t) => (
                  <div key={t._id} className="flex items-center justify-between text-sm">
                    <span>{TransactionTypeLabels[t.txnType] || t.txnType} · ₹{Number(t.amountINR).toLocaleString('en-IN')}</span>
                    <TransactionStatusBadge status={t.status} />
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <SectionCard id="section-attachments" title="Attachments">
            {docError && <p className="mb-3 rounded bg-[var(--destructive-light)] px-3 py-2 text-sm" style={{ color: 'var(--destructive)' }}>{docError}</p>}
            {documents.length === 0 && <p className="text-sm text-(--fg-muted) mb-3">No documents attached yet.</p>}
            <div className="flex flex-col gap-2 mb-3">
              {documents.map((doc) => {
                const hasFile = !!doc.fileUrl;
                const isStale = doc.status === 'NotRequired';
                const isRejectingThis = rejectingDocId === doc._id;
                return (
                  <div key={doc._id} className="border-b border-(--border) pb-2 last:border-0" style={isStale ? { opacity: 0.55 } : undefined}>
                    <div className="flex items-center justify-between gap-2">
                      {hasFile ? (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="flex items-center gap-1.5 text-sm font-medium hover:underline"
                          style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
                          title="Preview"
                        >
                          <Paperclip size={13} className="shrink-0" /> {doc.name}
                        </button>
                      ) : (
                        <span className="flex items-center gap-1.5 text-sm font-medium" style={{ minWidth: 0 }}>
                          <Paperclip size={13} className="shrink-0" style={{ opacity: 0.4 }} /> {doc.name}
                        </span>
                      )}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {doc.documentRequirement && (
                          <span className="text-xs text-(--fg-muted)" title="Generated from the country's document checklist">Checklist</span>
                        )}
                        <DocStatusBadge status={doc.status} />
                        {hasFile && (
                          <>
                            <a href={downloadUrl(doc)} target="_blank" rel="noreferrer" className="detail-close" style={{ width: 26, height: 26 }} title="Download">
                              <Download size={13} />
                            </a>
                            <button type="button" className="detail-close" style={{ width: 26, height: 26 }} title="Remove" onClick={() => handleDocDelete(doc)}>
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {!isStale && !hasFile && (
                      <div className="mt-1.5">
                        <input
                          type="file"
                          style={{ fontSize: '0.75rem' }}
                          onChange={(e) => e.target.files?.[0] && handleFillRequirement(doc._id, e.target.files[0])}
                        />
                      </div>
                    )}

                    {!isStale && hasFile && (
                      <>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-xs text-(--fg-muted)">Apostille</span>
                          <AttachmentStatusSelect
                            value={doc.apostilleStatus}
                            onChange={(e) => handleDocStatusChange(doc._id, 'apostilleStatus', e.target.value)}
                          />
                          <span className="text-xs text-(--fg-muted)">HRDA</span>
                          <AttachmentStatusSelect
                            value={doc.hrdaStatus}
                            onChange={(e) => handleDocStatusChange(doc._id, 'hrdaStatus', e.target.value)}
                          />
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          {doc.status !== 'Verified' && (
                            <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleDocFieldChange(doc._id, { status: 'Verified' })}>
                              Mark Verified
                            </button>
                          )}
                          {doc.status !== 'Rejected' && !isRejectingThis && (
                            <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setRejectingDocId(doc._id); setRejectReason(''); }}>
                              Reject
                            </button>
                          )}
                          {!!auth?.user?.canEditConfig && doc.status !== 'Waived' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              title="Bypasses this document requirement — restricted to Owner/Head of Sales"
                              onClick={() => handleDocFieldChange(doc._id, { status: 'Waived' })}
                            >
                              Waive
                            </button>
                          )}
                        </div>
                        {doc.status === 'Verified' && doc.verifiedAt && (
                          <div className="text-xs text-(--fg-muted) mt-1">Verified {new Date(doc.verifiedAt).toLocaleDateString()}</div>
                        )}
                        {doc.status === 'Rejected' && doc.rejectionReason && (
                          <div className="text-xs mt-1" style={{ color: 'var(--destructive)' }}>Rejected: {doc.rejectionReason}</div>
                        )}
                        {doc.status === 'Waived' && doc.waivedAt && (
                          <div className="text-xs text-(--fg-muted) mt-1">Waived {new Date(doc.waivedAt).toLocaleDateString()}</div>
                        )}
                        {isRejectingThis && (
                          <div className="flex items-center gap-2 mt-1.5">
                            <input
                              className="form-input"
                              style={{ fontSize: '0.75rem' }}
                              placeholder="Rejection reason"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              disabled={!rejectReason.trim()}
                              onClick={async () => {
                                await handleDocFieldChange(doc._id, { status: 'Rejected', rejectionReason: rejectReason.trim() });
                                setRejectingDocId(null);
                                setRejectReason('');
                              }}
                            >
                              Confirm
                            </button>
                            <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setRejectingDocId(null); setRejectReason(''); }}>
                              Cancel
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleDocUpload} className="flex flex-col gap-2">
              <input
                className="form-input"
                placeholder="Document name (e.g. 10th Marksheet)"
                value={docForm.name}
                onChange={(e) => setDocForm((f) => ({ ...f, name: e.target.value }))}
              />
              <div className="detail-grid">
                <select
                  className="form-select"
                  value={docForm.apostilleStatus}
                  onChange={(e) => setDocForm((f) => ({ ...f, apostilleStatus: e.target.value }))}
                >
                  {ATTACHMENT_STATUSES.map((s) => <option key={s} value={s}>Apostille: {s}</option>)}
                </select>
                <select
                  className="form-select"
                  value={docForm.hrdaStatus}
                  onChange={(e) => setDocForm((f) => ({ ...f, hrdaStatus: e.target.value }))}
                >
                  {ATTACHMENT_STATUSES.map((s) => <option key={s} value={s}>HRDA: {s}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  onChange={(e) => setDocForm((f) => ({ ...f, file: e.target.files?.[0] || null }))}
                  style={{ fontSize: '0.8125rem', flex: 1 }}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={uploadingDoc || !docForm.file || !docForm.name.trim()}>
                  {uploadingDoc ? 'Uploading…' : 'Attach'}
                </button>
              </div>
            </form>
          </SectionCard>

          <SectionCard title="Log Follow-up">
            {error && <p className="mb-3 rounded bg-[var(--destructive-light)] px-3 py-2 text-sm" style={{ color: 'var(--destructive)' }}>{error}</p>}
            <form onSubmit={handleFollowUpSubmit}>
              <div className="form-group">
                <label>Notes</label>
                <textarea
                  className="form-input"
                  rows={3}
                  style={{ resize: 'vertical' }}
                  placeholder="Add notes about this interaction..."
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
              <div className="detail-grid">
                <div className="form-group">
                  <label>Next Follow-up</label>
                  <input
                    className="form-input"
                    type="date"
                    value={form.nextFollowUpDate}
                    onChange={(e) => setForm((f) => ({ ...f, nextFollowUpDate: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label>Type</label>
                  <select
                    className="form-select"
                    value={form.type}
                    onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                  >
                    <option value="call">Call</option>
                    <option value="email">Email</option>
                    <option value="meeting">Meeting</option>
                    <option value="note">Note</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save Follow-up'}
              </button>
            </form>
          </SectionCard>
        </div>

        <div className="lead-detail-side">
          <SectionCard id="section-contact" title="Contact Information">
            <div className="detail-grid">
              <div>
                <div className="detail-field-label">Phone</div>
                <div className="detail-field-value">{lead.phone || '—'}</div>
              </div>
              <div>
                <div className="detail-field-label">Email</div>
                <div className="detail-field-value">{lead.email}</div>
              </div>
              <div>
                <div className="detail-field-label">Assigned To</div>
                {canReassign ? (
                  <select
                    className="form-select"
                    style={{ padding: '4px 8px', fontSize: '0.8125rem' }}
                    value={lead.assignedTo?._id || ''}
                    onChange={handleAssignedToChange}
                  >
                    <option value="">Unassigned</option>
                    {counselors?.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                ) : (
                  <div className="detail-field-value">{lead.assignedTo?.name || 'Unassigned'}</div>
                )}
              </div>
              <div>
                <div className="detail-field-label">Next Follow-up</div>
                <div className="detail-field-value">
                  {lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toLocaleDateString() : '—'}
                </div>
              </div>
              <div id="pf-altPhone">
                <RequirementField
                  meta={{ kind: 'text', leadField: 'altPhone', label: 'Alternate Phone' }}
                  value={lead.altPhone}
                  highlighted={highlightedFields.has('altPhone')}
                  onSave={(v) => handleRequirementFieldSave('altPhone', v)}
                />
              </div>
              <div id="pf-dob">
                <RequirementField
                  meta={{ kind: 'date', leadField: 'dob', label: 'Date of Birth' }}
                  value={lead.dob}
                  highlighted={highlightedFields.has('dob')}
                  onSave={(v) => handleRequirementFieldSave('dob', v)}
                />
              </div>
              <div id="pf-gender">
                <RequirementField
                  meta={{ kind: 'select', leadField: 'gender', label: 'Gender', options: ['', 'Male', 'Female', 'Other'] }}
                  value={lead.gender}
                  highlighted={highlightedFields.has('gender')}
                  onSave={(v) => handleRequirementFieldSave('gender', v)}
                />
              </div>
            </div>
          </SectionCard>

          {primaryApplication && (
            <SectionCard title="Interest">
              <div className="detail-grid">
                <div>
                  <div className="detail-field-label">Country</div>
                  <div className="detail-field-value">{primaryApplication.destinationCountry || '—'}</div>
                </div>
                <div>
                  <div className="detail-field-label">Course</div>
                  <div className="detail-field-value">{primaryApplication.targetCourse || '—'}</div>
                </div>
                <div>
                  <div className="detail-field-label">Intake</div>
                  <div className="detail-field-value">{primaryApplication.intake || '—'}</div>
                </div>
                <div>
                  <div className="detail-field-label">University</div>
                  <div className="detail-field-value">{primaryApplication.targetUniversity || '—'}</div>
                </div>
              </div>
            </SectionCard>
          )}

          <SectionCard title="Activity Timeline">
            {activity.length === 0 && <p className="text-sm text-(--fg-muted)">No activity yet.</p>}
            <div className="timeline">
              {activity.map((a) => (
                <div key={a._id} className="timeline-item">
                  <div className="timeline-dot" />
                  <div className="timeline-time">
                    {new Date(a.createdAt).toLocaleString()} {a.performedBy?.name ? `by ${a.performedBy.name}` : ''}
                  </div>
                  <div className="timeline-title">{a.action.replace(/_/g, ' ')}</div>
                  {a.meta && Object.keys(a.meta).length > 0 && (
                    <div className="timeline-desc">{formatActivityMeta(a.meta)}</div>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>

          {followUps.length > 0 && (
            <SectionCard title="Follow-up History">
              <div className="flex flex-col gap-3">
                {followUps.map((f) => (
                  <div key={f._id} className="border-b border-(--border) pb-3 last:border-0">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium capitalize">{f.type}</span>
                      <span className="text-(--fg-muted) text-xs">{new Date(f.createdAt).toLocaleString()}</span>
                    </div>
                    {f.notes && <p className="text-sm text-(--fg-secondary) mt-1">{f.notes}</p>}
                    <p className="text-xs text-(--fg-muted) mt-1">by {f.counselor?.name}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      {previewDoc && (
        <DocumentPreviewModal
          title={previewDoc.name}
          fileUrl={previewDoc.fileUrl}
          fileFormat={previewDoc.fileFormat}
          downloadHref={downloadUrl(previewDoc)}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {showTransactionModal && (
        <TransactionFormModal
          lead={{ _id: leadId, name: lead.name, leadCode: lead.leadCode }}
          onClose={() => setShowTransactionModal(false)}
          onSaved={loadTransactions}
        />
      )}

      {showTestScoreModal && (
        <TestScoreFormModal
          lead={{ _id: leadId }}
          testScore={editingTestScore}
          onClose={() => setShowTestScoreModal(false)}
          onSaved={() => listTestScores({ lead: leadId }).then((data) => setTestScores(data.testScores))}
        />
      )}
    </div>
  );
}
