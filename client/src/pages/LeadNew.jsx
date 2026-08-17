import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { createLead, checkLeadDuplicate } from '../api/leads';
import LeadPicker from '../components/LeadPicker';
import { listCounselors } from '../api/counselors';
import { listCustomCities, addCustomCity } from '../api/locations';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/CountsContext';
import { INDIA_STATES, CITIES_BY_STATE } from '../constants/indiaLocations';
import { describeDuplicateRules } from '../constants/duplicateRules';
import { COUNTRY_SUGGESTIONS, COURSE_LEVELS, TARGET_INTAKES, QUALIFICATIONS, SPECIALIZATION_LABELS } from '../constants/leadFieldOptions';
import { EDUCATION_LEVELS, BOARD_LABEL_BY_LEVEL, QUALIFICATIONS_WITH_BACHELORS, getCascadeLevels } from '../constants/educationLevels';

const ADD_NEW_CITY = '__add_new__';

// 17_BLUEPRINT_REFERENCE_DATA.md "Sources (11)" — how/where the person was acquired.
// Stored exactly as these codes (BTL_ prefix included) since a future KPI query matches
// on it; the labels below are display-only.
const ACQUISITION_SOURCES = [
  '',
  'BTL_Society',
  'BTL_School',
  'BTL_Corporate',
  'Digital_Meta',
  'Digital_Google',
  'Digital_SEO',
  'Referral',
  'WalkIn',
  'PhoneIn',
  'IEPL_Transfer',
  'Other',
];
const ACQUISITION_SOURCE_LABELS = {
  BTL_Society: 'BTL — Society',
  BTL_School: 'BTL — School',
  BTL_Corporate: 'BTL — Corporate',
  Digital_Meta: 'Digital — Meta (FB/Instagram)',
  Digital_Google: 'Digital — Google',
  Digital_SEO: 'Digital — SEO',
  Referral: 'Referral',
  WalkIn: 'Walk-in',
  PhoneIn: 'Phone-in',
  IEPL_Transfer: 'IEPL / Partner Transfer',
  Other: 'Other',
};
const PRIORITIES = ['High', 'Medium', 'Low'];
const GENDERS = ['', 'Male', 'Female', 'Other', 'Prefer not to say'];

const INITIAL_FORM = {
  acquisitionSource: '',
  sourceDetail: '',
  campaignEvent: '',
  referrerMobile: '',
  name: '',
  dob: '',
  gender: '',
  email: '',
  phone: '',
  altPhone: '',
  altEmail: '',
  city: '',
  areaSociety: '',
  state: '',
  highestQualification: '',
  qualificationSpecialization: '',
  passingYear: '',
  tenthMarks: '',
  tenthBoard: '',
  tenthPassingYear: '',
  twelfthMarks: '',
  twelfthBoard: '',
  twelfthPassingYear: '',
  diplomaAfterLevel: '',
  diplomaMarks: '',
  diplomaBoard: '',
  diplomaPassingYear: '',
  bachelorsAfterLevel: '',
  bachelorsMarks: '',
  bachelorsBoard: '',
  bachelorsPassingYear: '',
  mastersMarks: '',
  mastersBoard: '',
  mastersPassingYear: '',
  phdMarks: '',
  phdBoard: '',
  phdPassingYear: '',
  targetCountry1: '',
  additionalTargetCountries: [],
  targetIntake: '',
  targetCourseLevel: '',
  targetField: '',
  budgetRange: '',
  parentName: '',
  parentMobile: '',
  parentEmail: '',
  assignedTo: '',
  priority: 'Medium',
  nextAction: '',
  nextFollowUpDate: '',
  consentDataProcessing: false,
  consentMarketing: false,
  consentShareUniversity: false,
  notes: '',
};

// Matches the blueprint's Step 1 Capture mandatory set (Full_Name*/Mobile*/City*),
// plus Email and consent — email stays required here even though the blueprint
// doesn't star it, because it's also the student portal's login identity and every
// other intake channel in this app already requires it; relaxing that would be a
// separate, larger schema decision, not a form-label change.
// 2026-08-07 — parent/guardian fields added as mandatory (user decision), same
// enforcement style as the rest of this list: client-side only, on this manual Add
// Lead form specifically — CSV import and the WordPress webhook are untouched.
const REQUIRED_FIELDS = [
  { field: 'acquisitionSource', label: 'Source' },
  { field: 'name', label: 'Full Name' },
  { field: 'email', label: 'Email' },
  { field: 'phone', label: 'Mobile' },
  { field: 'city', label: 'City' },
  { field: 'consentDataProcessing', label: 'Data-processing consent' },
  { field: 'parentName', label: 'Parent/Guardian Name' },
  { field: 'parentMobile', label: 'Parent/Guardian Mobile' },
  { field: 'parentEmail', label: 'Parent/Guardian Email' },
];

function Field({ label, required, error, children }) {
  return (
    <div className={`form-group${error ? ' has-error' : ''}`}>
      <label>
        {label}
        {required && <span style={{ color: 'var(--destructive)' }}> *</span>}
      </label>
      {children}
    </div>
  );
}

export default function LeadNew() {
  const navigate = useNavigate();
  const { auth } = useAuth();
  // Matches leadController.createLead's resolvedAssignedTo logic exactly — only a role
  // with both canSeeAll and canOwnLeads (Owner_Board/Head_Sales_Center) may pick an
  // arbitrary counselor at intake.
  const canPickAssignee = !!auth?.user?.canSeeAll && !!auth?.user?.canOwnLeads;
  const { refresh: refreshCounts } = useCounts();

  const [form, setForm] = useState(INITIAL_FORM);
  const [counselors, setCounselors] = useState(null);
  const [saving, setSaving] = useState(false);
  const [missing, setMissing] = useState([]);
  const [error, setError] = useState(null);
  const [customCities, setCustomCities] = useState([]);
  const [addingCity, setAddingCity] = useState(false);
  const [newCityName, setNewCityName] = useState('');
  const [savingCity, setSavingCity] = useState(false);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [duplicateResult, setDuplicateResult] = useState(null);
  // Chunk 25 — a Lead object (not a plain form value), so it lives outside `form`.
  const [referrerLead, setReferrerLead] = useState(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(INITIAL_FORM);

  const isDiploma = form.highestQualification === 'Diploma';
  const hasBachelors = QUALIFICATIONS_WITH_BACHELORS.includes(form.highestQualification);
  // Diploma's own fork (10th vs 12th) still matters when a Bachelor's (or Master's/
  // PhD) was reached via lateral entry after a Diploma, not just when Diploma itself
  // is the highest qualification.
  const showDiplomaFork = isDiploma || (hasBachelors && form.bachelorsAfterLevel === 'diploma');
  const cascadeLevels = getCascadeLevels(form.highestQualification, {
    diplomaAfterLevel: form.diplomaAfterLevel,
    bachelorsAfterLevel: form.bachelorsAfterLevel,
  });

  useEffect(() => {
    if (canPickAssignee) listCounselors().then((data) => setCounselors(data.counselors));
  }, [canPickAssignee]);

  useEffect(() => {
    function warnOnUnload(e) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', warnOnUnload);
    return () => window.removeEventListener('beforeunload', warnOnUnload);
  }, [dirty]);

  function set(field) {
    return (e) => {
      const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      setForm((f) => ({ ...f, [field]: value }));
    };
  }

  // 2026-08-07 — targetCountry1 stays a single field (it's the one that drives HRDA/
  // Apostille/document-checklist logic server-side); additional preferences beyond it
  // are now an open-ended list instead of a single hardcoded targetCountry2.
  function addTargetCountry() {
    setForm((f) => ({ ...f, additionalTargetCountries: [...f.additionalTargetCountries, ''] }));
  }
  function updateTargetCountry(index, value) {
    setForm((f) => ({
      ...f,
      additionalTargetCountries: f.additionalTargetCountries.map((c, i) => (i === index ? value : c)),
    }));
  }
  function removeTargetCountry(index) {
    setForm((f) => ({
      ...f,
      additionalTargetCountries: f.additionalTargetCountries.filter((_, i) => i !== index),
    }));
  }

  // Merge the static list (indiaLocations.js) with whatever counselors have already
  // added for this state via "+ Add new city", de-duped case-insensitively.
  const staticCities = CITIES_BY_STATE[form.state] || [];
  const cityOptions = [...staticCities];
  for (const c of customCities) {
    if (!cityOptions.some((existing) => existing.toLowerCase() === c.toLowerCase())) cityOptions.push(c);
  }
  cityOptions.sort((a, b) => a.localeCompare(b));

  useEffect(() => {
    setAddingCity(false);
    setNewCityName('');
    if (!form.state) {
      setCustomCities([]);
      return;
    }
    listCustomCities(form.state).then((data) => setCustomCities(data.cities.map((c) => c.city)));
    // Only re-run when the state itself changes, not on every form edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.state]);

  // Changing state narrows the city dropdown to that state's cities — clear a city
  // that no longer belongs to the newly selected state instead of leaving it stale.
  function handleStateChange(e) {
    const nextState = e.target.value;
    setForm((f) => ({
      ...f,
      state: nextState,
      city: (CITIES_BY_STATE[nextState] || []).includes(f.city) ? f.city : '',
    }));
  }

  // 10th/12th (or blank) don't ask "in what" — clear any previously entered
  // specialization so switching back down doesn't leave stale data hanging around unseen.
  function handleQualificationChange(e) {
    const next = e.target.value;
    setForm((f) => ({
      ...f,
      highestQualification: next,
      qualificationSpecialization: next in SPECIALIZATION_LABELS ? f.qualificationSpecialization : '',
    }));
  }

  function handleCityChange(e) {
    if (e.target.value === ADD_NEW_CITY) {
      setAddingCity(true);
      return;
    }
    setForm((f) => ({ ...f, city: e.target.value }));
  }

  async function handleAddCity() {
    const name = newCityName.trim();
    if (!name) return;
    setSavingCity(true);
    try {
      const data = await addCustomCity(form.state, name);
      const savedName = data.city.city;
      setCustomCities((prev) => (prev.some((c) => c.toLowerCase() === savedName.toLowerCase()) ? prev : [...prev, savedName]));
      setForm((f) => ({ ...f, city: savedName }));
      setAddingCity(false);
      setNewCityName('');
      toast.success(`"${savedName}" added to ${form.state}`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not add city');
    } finally {
      setSavingCity(false);
    }
  }

  function handleCancel() {
    if (dirty && !window.confirm('Discard this unsaved lead?')) return;
    navigate('/leads');
  }

  // Only glows red once a submit attempt has actually revealed it missing — `missing`
  // stays empty until the first failed attempt, so nothing turns red on first render.
  function isMissing(field) {
    return missing.some((m) => m.field === field);
  }

  function findMissing() {
    const missingFields = REQUIRED_FIELDS.filter(({ field }) => {
      const value = form[field];
      return typeof value === 'boolean' ? !value : !String(value || '').trim();
    });
    // Chunk 25 — the blueprint's own intake rule: Source=Referral requires a referrer,
    // either an existing lead or their mobile number.
    if (form.acquisitionSource === 'Referral' && !referrerLead && !form.referrerMobile.trim()) {
      missingFields.push({ field: 'referrerMobile', label: 'Referrer' });
    }
    return missingFields;
  }

  // The actual create call — used both for the clean/no-duplicate path (called
  // automatically) and for "Create as Distinct Person" after a soft/review match was
  // reviewed. The backend re-checks and logs the duplicate at this point regardless of
  // what the preview said (same "don't trust the preview" convention as CSV import) —
  // it's the one authoritative, audited check for this intake attempt.
  async function proceedToCreate() {
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form };
      if (!canPickAssignee) delete payload.assignedTo;
      if (referrerLead) payload.referrerLeadId = referrerLead._id;
      if (!payload.referrerMobile) delete payload.referrerMobile;
      const data = await createLead(payload);
      refreshCounts();
      if (data.created === false) {
        toast.error(`"${data.lead.name}" already exists — matched by email or phone`);
        navigate(`/leads/${data.lead._id}`);
      } else {
        toast.success(`Lead "${data.lead.name}" added`);
        navigate(`/leads/${data.lead._id}`);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not add lead');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const missingFields = findMissing();
    if (missingFields.length > 0) {
      setMissing(missingFields);
      return;
    }
    setMissing([]);
    setError(null);
    setDuplicateResult(null);
    setCheckingDuplicate(true);
    try {
      const result = await checkLeadDuplicate({
        name: form.name,
        email: form.email,
        phone: form.phone,
        city: form.city,
        dob: form.dob,
        parentMobile: form.parentMobile,
        altPhone: form.altPhone,
        altEmail: form.altEmail,
      });
      if (result.tier === 'none') {
        await proceedToCreate();
      } else {
        // Hard/soft/review — stop and let the counsellor decide. Nothing is created yet.
        setDuplicateResult(result);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not check for duplicates');
    } finally {
      setCheckingDuplicate(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleCancel}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-(--fg-secondary)"
        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
      >
        <ArrowLeft size={14} /> Back to Leads
      </button>

      <form onSubmit={handleSubmit}>
        {error && (
          <p className="mb-4 rounded px-3 py-2 text-sm" style={{ background: 'var(--destructive-light)', color: 'var(--destructive)' }}>
            {error}
          </p>
        )}

        {duplicateResult && (
          <div className="section-card" style={{ borderColor: 'var(--destructive)' }}>
            <div className="section-header">
              <h3>{duplicateResult.tier === 'hard' ? 'Duplicate Blocked' : 'Possible Duplicate'}</h3>
            </div>
            <div style={{ padding: 20 }}>
              <p className="text-sm mb-3">
                {duplicateResult.tier === 'hard'
                  ? "This person already exists (exact mobile or email match). This lead can't be created — open the existing record instead."
                  : 'This might be the same person as an existing lead. Review below, then create anyway if they’re a distinct person, or open the existing lead.'}
              </p>
              <div className="flex flex-col gap-3 mb-4">
                {duplicateResult.matches.map((m) => (
                  <div key={m.id} className="border-b border-(--border) pb-3 last:border-0">
                    <div className="flex items-center justify-between gap-3">
                      <div style={{ minWidth: 0 }}>
                        <div className="text-sm font-medium">
                          {m.name} <span className="text-xs text-(--fg-muted)">· {m.leadCode}</span>
                        </div>
                        <div className="text-xs text-(--fg-muted)">
                          {m.email}{m.phone ? ` · ${m.phone}` : ''}
                        </div>
                        <div className="text-xs mt-1" style={{ color: 'var(--destructive)' }}>
                          Matched by: {describeDuplicateRules(m.rules)}
                        </div>
                      </div>
                      <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={() => navigate(`/leads/${m.id}`)}>
                        Open Existing
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setDuplicateResult(null)}>
                  Go Back
                </button>
                {duplicateResult.tier !== 'hard' && (
                  <button type="button" className="btn btn-primary" onClick={proceedToCreate} disabled={saving}>
                    {saving ? 'Saving…' : 'Create as Distinct Person'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="section-card">
          <div className="section-header"><h3>Source & Campaign</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Source" required error={isMissing('acquisitionSource')}>
              <select className="form-select" value={form.acquisitionSource} onChange={set('acquisitionSource')}>
                {ACQUISITION_SOURCES.map((s) => (
                  <option key={s} value={s}>{s ? ACQUISITION_SOURCE_LABELS[s] : 'Select…'}</option>
                ))}
              </select>
            </Field>
            <Field label="Source Detail">
              <input className="form-input" placeholder="e.g. Walk-in, referral by X" value={form.sourceDetail} onChange={set('sourceDetail')} />
            </Field>
            <Field label="Campaign / Event">
              <input className="form-input" placeholder="e.g. Pune education fair" value={form.campaignEvent} onChange={set('campaignEvent')} />
            </Field>
          </div>
          {form.acquisitionSource === 'Referral' && (
            <div style={{ padding: '0 20px 20px' }}>
              <LeadPicker
                label="Referred by (existing lead)"
                value={referrerLead}
                onChange={setReferrerLead}
                placeholder="Search leads by name, email, or phone…"
              />
              {!referrerLead && (
                <Field label="Or referrer's mobile number" required error={isMissing('referrerMobile')}>
                  <input
                    className="form-input"
                    placeholder="For a referrer with no lead record (e.g. an alumnus)"
                    value={form.referrerMobile}
                    onChange={set('referrerMobile')}
                  />
                </Field>
              )}
            </div>
          )}
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Personal Information</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Full Name" required error={isMissing('name')}>
              <input className="form-input" value={form.name} onChange={set('name')} placeholder="e.g. Priya Sharma" />
            </Field>
            <Field label="Date of Birth">
              <input className="form-input" type="date" value={form.dob} onChange={set('dob')} />
            </Field>
            <Field label="Gender">
              <select className="form-select" value={form.gender} onChange={set('gender')}>
                {GENDERS.map((g) => <option key={g} value={g}>{g || 'Select…'}</option>)}
              </select>
            </Field>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Contact Information</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Email" required error={isMissing('email')}>
              <input className="form-input" type="email" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="Phone" required error={isMissing('phone')}>
              <input className="form-input" value={form.phone} onChange={set('phone')} placeholder="+91 98765 43210" />
            </Field>
            <Field label="Alternate Phone">
              <input className="form-input" value={form.altPhone} onChange={set('altPhone')} />
            </Field>
            <Field label="Alternate Email">
              <input className="form-input" type="email" value={form.altEmail} onChange={set('altEmail')} />
            </Field>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Location</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="State">
              <select className="form-select" value={form.state} onChange={handleStateChange}>
                <option value="">Select…</option>
                {INDIA_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="City" required error={isMissing('city')}>
              {addingCity ? (
                <div className="flex gap-2">
                  <input
                    className="form-input"
                    autoFocus
                    placeholder="Type the city name"
                    value={newCityName}
                    onChange={(e) => setNewCityName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCity())}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" disabled={savingCity || !newCityName.trim()} onClick={handleAddCity}>
                    {savingCity ? 'Adding…' : 'Add'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setAddingCity(false); setNewCityName(''); }}>
                    Cancel
                  </button>
                </div>
              ) : (
                <select className="form-select" value={form.city} onChange={handleCityChange} disabled={!form.state}>
                  <option value="">{form.state ? 'Select…' : 'Select a state first'}</option>
                  {cityOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                  {form.state && <option value={ADD_NEW_CITY}>+ Add new city…</option>}
                </select>
              )}
            </Field>
            <Field label="Area / Society">
              <input className="form-input" value={form.areaSociety} onChange={set('areaSociety')} />
            </Field>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Academic Profile</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Highest Qualification">
              <select className="form-select" value={form.highestQualification} onChange={handleQualificationChange}>
                {QUALIFICATIONS.map((q) => <option key={q} value={q}>{q || 'Select…'}</option>)}
              </select>
            </Field>
            {SPECIALIZATION_LABELS[form.highestQualification] && (
              <Field label={SPECIALIZATION_LABELS[form.highestQualification]}>
                <input
                  className="form-input"
                  placeholder="e.g. Computer Science, Commerce, Mechanical Engineering"
                  value={form.qualificationSpecialization}
                  onChange={set('qualificationSpecialization')}
                />
              </Field>
            )}
            {!cascadeLevels && (
              <Field label="Passing Year">
                <input className="form-input" type="number" value={form.passingYear} onChange={set('passingYear')} />
              </Field>
            )}
          </div>
          {/* Education history — cascades off Highest Qualification: a Bachelor's lead
              is asked for 10th, 12th, and Bachelor's marks/board/year, not just
              Bachelor's alone, since that's the full academic history admissions
              actually needs. */}
          {cascadeLevels && (
            <div style={{ padding: '0 20px 20px' }} className="flex flex-col gap-4">
              {hasBachelors && (
                <Field label="Bachelor's taken after">
                  <select className="form-select" value={form.bachelorsAfterLevel || 'twelfth'} onChange={set('bachelorsAfterLevel')}>
                    <option value="twelfth">12th (direct)</option>
                    <option value="diploma">Diploma (lateral entry)</option>
                  </select>
                </Field>
              )}
              {showDiplomaFork && (
                <Field label="Diploma taken after">
                  <select className="form-select" value={form.diplomaAfterLevel || 'twelfth'} onChange={set('diplomaAfterLevel')}>
                    <option value="tenth">10th (polytechnic diploma)</option>
                    <option value="twelfth">12th</option>
                  </select>
                </Field>
              )}
              {cascadeLevels.map((level) => (
                <div key={level}>
                  <div className="text-sm font-medium mb-1.5">{EDUCATION_LEVELS.find((l) => l.key === level).label}</div>
                  <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                    <Field label="Marks / Percentage">
                      <input className="form-input" value={form[`${level}Marks`]} onChange={set(`${level}Marks`)} />
                    </Field>
                    <Field label={BOARD_LABEL_BY_LEVEL[level]}>
                      <input className="form-input" value={form[`${level}Board`]} onChange={set(`${level}Board`)} />
                    </Field>
                    <Field label="Passing Year">
                      <input className="form-input" type="number" value={form[`${level}PassingYear`]} onChange={set(`${level}PassingYear`)} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Country & Intake Interests</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Target Country 1">
              <input className="form-input" list="country-suggestions" value={form.targetCountry1} onChange={set('targetCountry1')} />
            </Field>
            <datalist id="country-suggestions">
              {COUNTRY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
            </datalist>
            <Field label="Target Intake">
              <select className="form-select" value={form.targetIntake} onChange={set('targetIntake')}>
                {TARGET_INTAKES.map((i) => <option key={i} value={i}>{i || 'Select…'}</option>)}
              </select>
            </Field>
            <Field label="Target Course Level">
              <select className="form-select" value={form.targetCourseLevel} onChange={set('targetCourseLevel')}>
                {COURSE_LEVELS.map((level) => (
                  <option key={level} value={level}>{level || 'Select…'}</option>
                ))}
              </select>
            </Field>
            <Field label="Target Field of Study">
              <input className="form-input" value={form.targetField} onChange={set('targetField')} />
            </Field>
            <Field label="Budget Range">
              <input className="form-input" value={form.budgetRange} onChange={set('budgetRange')} />
            </Field>
          </div>
          {/* Additional country preferences beyond the primary one above — open-ended,
              since a student can be interested in more than one destination. */}
          <div style={{ padding: '0 20px 20px' }}>
            <label className="text-sm font-medium mb-1.5" style={{ display: 'block' }}>
              Additional Target Countries
            </label>
            <div className="flex flex-col gap-2">
              {form.additionalTargetCountries.map((country, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className="form-input"
                    list="country-suggestions"
                    placeholder="e.g. Canada"
                    value={country}
                    onChange={(e) => updateTargetCountry(i, e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => removeTargetCountry(i)}
                    title="Remove this country"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={addTargetCountry}>
                <span className="flex items-center gap-1.5"><Plus size={14} /> Add another country</span>
              </button>
            </div>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Parent / Guardian Information</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Parent Name" required error={isMissing('parentName')}>
              <input className="form-input" value={form.parentName} onChange={set('parentName')} />
            </Field>
            <Field label="Parent Mobile" required error={isMissing('parentMobile')}>
              <input className="form-input" value={form.parentMobile} onChange={set('parentMobile')} />
            </Field>
            <Field label="Parent Email" required error={isMissing('parentEmail')}>
              <input className="form-input" type="email" value={form.parentEmail} onChange={set('parentEmail')} />
            </Field>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Ownership & Priority</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            {canPickAssignee ? (
              <Field label="Assign To">
                <select className="form-select" value={form.assignedTo} onChange={set('assignedTo')}>
                  <option value="">Unassigned</option>
                  {counselors?.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label="Assign To">
                <input className="form-input" value="Will be assigned to you" disabled />
              </Field>
            )}
            <Field label="Priority">
              <select className="form-select" value={form.priority} onChange={set('priority')}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Next Action & Follow-up</h3></div>
          <div style={{ padding: 20 }} className="form-grid">
            <Field label="Next Action">
              <input className="form-input" placeholder="e.g. Call to discuss shortlisted universities" value={form.nextAction} onChange={set('nextAction')} />
            </Field>
            <Field label="Next Follow-up Date">
              <input className="form-input" type="date" value={form.nextFollowUpDate} onChange={set('nextFollowUpDate')} />
            </Field>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>DPDP Consent</h3></div>
          <div style={{ padding: 20 }} className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.consentDataProcessing} onChange={set('consentDataProcessing')} />
              I confirm data-processing consent has been obtained from this lead
              <span style={{ color: 'var(--destructive)' }}> *</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.consentMarketing} onChange={set('consentMarketing')} />
              Marketing consent (may be contacted for promotions/newsletters)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.consentShareUniversity} onChange={set('consentShareUniversity')} />
              Consent to share details with universities/partners
            </label>
          </div>
        </div>

        <div className="section-card">
          <div className="section-header"><h3>Initial Notes</h3></div>
          <div style={{ padding: 20 }}>
            <textarea
              className="form-input"
              rows={4}
              style={{ height: 'auto', width: '100%' }}
              value={form.notes}
              onChange={set('notes')}
              placeholder="Anything worth recording from first contact…"
            />
          </div>
        </div>

        <div className="flex gap-2 justify-end mb-8">
          <button type="button" className="btn btn-secondary" onClick={handleCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving || checkingDuplicate || !!duplicateResult}>
            {checkingDuplicate ? 'Checking…' : saving ? 'Saving…' : 'Save Lead'}
          </button>
        </div>
      </form>
    </div>
  );
}
