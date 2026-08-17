import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { UserCircle, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getMyProfile,
  updateMyProfile,
  getMyConsentHistory,
  updateMyConsent,
  changeMyPassword,
} from '../api/students';
import { INDIA_STATES } from '../constants/indiaLocations';
import { COUNTRY_SUGGESTIONS, COURSE_LEVELS, TARGET_INTAKES, QUALIFICATIONS, SPECIALIZATION_LABELS } from '../constants/leadFieldOptions';
import { EDUCATION_LEVELS, BOARD_LABEL_BY_LEVEL, QUALIFICATIONS_WITH_BACHELORS, getCascadeLevels } from '../constants/educationLevels';

const GENDERS = ['', 'Male', 'Female', 'Other', 'Prefer not to say'];

// Chunk 31 — the exact set of fields the profile form edits, matching
// EDITABLE_PROFILE_FIELDS in studentController.js exactly. Kept as one list so the
// submit handler can't accidentally send a key the server allowlist would reject.
const PROFILE_FIELDS = [
  'name', 'dob', 'gender',
  'phone', 'altPhone', 'altEmail',
  'city', 'areaSociety', 'state',
  'highestQualification', 'qualificationSpecialization', 'passingYear',
  'tenthMarks', 'tenthBoard', 'tenthPassingYear',
  'twelfthMarks', 'twelfthBoard', 'twelfthPassingYear',
  'diplomaAfterLevel', 'diplomaMarks', 'diplomaBoard', 'diplomaPassingYear',
  'bachelorsAfterLevel', 'bachelorsMarks', 'bachelorsBoard', 'bachelorsPassingYear',
  'mastersMarks', 'mastersBoard', 'mastersPassingYear',
  'phdMarks', 'phdBoard', 'phdPassingYear',
  'targetCountry1', 'additionalTargetCountries', 'targetIntake', 'targetCourseLevel', 'targetField', 'budgetRange',
  'parentName', 'parentMobile', 'parentEmail',
];

function toFormValue(v) {
  return v === null || v === undefined ? '' : v;
}

function toDateInputValue(v) {
  if (!v) return '';
  return new Date(v).toISOString().slice(0, 10);
}

function profileToForm(profile) {
  const form = {};
  for (const field of PROFILE_FIELDS) {
    const raw = profile[field];
    if (field === 'dob') form[field] = toDateInputValue(raw);
    else if (field === 'additionalTargetCountries') form[field] = raw || [];
    else form[field] = toFormValue(raw);
  }
  return form;
}

function Field({ label, children }) {
  return (
    <div className="form-group">
      <label>{label}</label>
      {children}
    </div>
  );
}

export default function StudentProfile() {
  const { auth } = useAuth();

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [consent, setConsent] = useState(null);
  const [consentForm, setConsentForm] = useState(null);
  const [history, setHistory] = useState(null);
  const [saving, setSaving] = useState(false);
  const [consentSaving, setConsentSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState(null);

  useEffect(() => {
    getMyProfile().then((data) => {
      setProfile(data.profile);
      setForm(profileToForm(data.profile));
      setConsent(data.consent);
      setConsentForm({ consentMarketing: data.consent.consentMarketing, consentShareUniversity: data.consent.consentShareUniversity });
    });
    getMyConsentHistory().then((data) => setHistory(data.history));
  }, []);

  const dirty = form && profile && JSON.stringify(form) !== JSON.stringify(profileToForm(profile));
  const consentDirty = consentForm && consent &&
    (consentForm.consentMarketing !== consent.consentMarketing || consentForm.consentShareUniversity !== consent.consentShareUniversity);

  useEffect(() => {
    function warnOnUnload(e) {
      if (!dirty && !consentDirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', warnOnUnload);
    return () => window.removeEventListener('beforeunload', warnOnUnload);
  }, [dirty, consentDirty]);

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  // 2026-08-07 — targetCountry1 stays a single field; additional preferences beyond
  // it are an open-ended list instead of a single hardcoded targetCountry2.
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

  function handleQualificationChange(e) {
    const next = e.target.value;
    setForm((f) => ({
      ...f,
      highestQualification: next,
      qualificationSpecialization: next in SPECIALIZATION_LABELS ? f.qualificationSpecialization : '',
    }));
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await updateMyProfile(form);
      setProfile(data.profile);
      setForm(profileToForm(data.profile));
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveConsent(e) {
    e.preventDefault();
    setConsentSaving(true);
    try {
      const data = await updateMyConsent(consentForm);
      setConsent(data.consent);
      setConsentForm({ consentMarketing: data.consent.consentMarketing, consentShareUniversity: data.consent.consentShareUniversity });
      getMyConsentHistory().then((h) => setHistory(h.history));
      toast.success('Contact preferences updated');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    } finally {
      setConsentSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwError(null);
    if (pw.newPassword !== pw.confirmNewPassword) {
      setPwError('New passwords do not match');
      return;
    }
    setPwSaving(true);
    try {
      await changeMyPassword(pw.currentPassword, pw.newPassword);
      setPw({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
      toast.success('Password changed');
    } catch (err) {
      setPwError(err.response?.data?.error || 'Password change failed');
    } finally {
      setPwSaving(false);
    }
  }

  if (!form || !consentForm) {
    return <p className="text-sm" style={{ color: 'var(--sp-fg-muted)' }}>Loading…</p>;
  }

  const isDiploma = form.highestQualification === 'Diploma';
  const hasBachelors = QUALIFICATIONS_WITH_BACHELORS.includes(form.highestQualification);
  const showDiplomaFork = isDiploma || (hasBachelors && form.bachelorsAfterLevel === 'diploma');
  const cascadeLevels = getCascadeLevels(form.highestQualification, {
    diplomaAfterLevel: form.diplomaAfterLevel,
    bachelorsAfterLevel: form.bachelorsAfterLevel,
  });

  return (
    <>
      <h1 className="sp-page-title"><UserCircle size={20} color="var(--sp-primary)" /> My Profile</h1>

      <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
          <div className="section-card">
            <div className="section-header"><h3>Personal Information</h3></div>
            <div style={{ padding: 20 }} className="form-grid">
              <Field label="Full Name">
                <input className="form-input" value={form.name} onChange={set('name')} />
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
              <Field label="Email (login identity — contact support to change)">
                <input className="form-input" value={auth?.user?.email || ''} disabled />
              </Field>
              <Field label="Phone">
                <input className="form-input" value={form.phone} onChange={set('phone')} />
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
                <select className="form-select" value={form.state} onChange={set('state')}>
                  <option value="">Select…</option>
                  {INDIA_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="City">
                <input className="form-input" value={form.city} onChange={set('city')} />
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
                  <input className="form-input" value={form.qualificationSpecialization} onChange={set('qualificationSpecialization')} />
                </Field>
              )}
              {!cascadeLevels && (
                <Field label="Passing Year">
                  <input className="form-input" type="number" value={form.passingYear} onChange={set('passingYear')} />
                </Field>
              )}
            </div>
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
                  {COURSE_LEVELS.map((level) => <option key={level} value={level}>{level || 'Select…'}</option>)}
                </select>
              </Field>
              <Field label="Target Field of Study">
                <input className="form-input" value={form.targetField} onChange={set('targetField')} />
              </Field>
              <Field label="Budget Range">
                <input className="form-input" value={form.budgetRange} onChange={set('budgetRange')} />
              </Field>
            </div>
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
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => removeTargetCountry(i)} title="Remove this country">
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
            <div className="section-header"><h3>Parent / Guardian</h3></div>
            <div style={{ padding: 20 }} className="form-grid">
              <Field label="Name">
                <input className="form-input" value={form.parentName} onChange={set('parentName')} />
              </Field>
              <Field label="Mobile">
                <input className="form-input" value={form.parentMobile} onChange={set('parentMobile')} />
              </Field>
              <Field label="Email">
                <input className="form-input" type="email" value={form.parentEmail} onChange={set('parentEmail')} />
              </Field>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>

        <h2 className="text-[1.25rem] font-semibold mb-4 mt-8">Contact Preferences</h2>
        <form onSubmit={handleSaveConsent} className="section-card">
          <div style={{ padding: 20 }} className="flex flex-col gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!consent?.consentDataProcessing} disabled />
              Data-processing consent (required for your account — contact support to withdraw)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={consentForm.consentMarketing}
                onChange={(e) => setConsentForm((c) => ({ ...c, consentMarketing: e.target.checked }))}
              />
              I'd like to receive updates and offers
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={consentForm.consentShareUniversity}
                onChange={(e) => setConsentForm((c) => ({ ...c, consentShareUniversity: e.target.checked }))}
              />
              I consent to my details being shared with universities I apply to
            </label>
            <div className="flex justify-end">
              <button type="submit" className="btn btn-primary btn-sm" disabled={consentSaving || !consentDirty}>
                {consentSaving ? 'Saving…' : 'Save Preferences'}
              </button>
            </div>
          </div>
        </form>

        <h2 className="text-[1.25rem] font-semibold mb-4 mt-8">Consent History</h2>
        <div className="section-card">
          <div style={{ padding: history?.length ? 0 : 20 }}>
            {history === null && <p className="text-sm text-(--fg-muted)">Loading…</p>}
            {history?.length === 0 && <p className="text-sm text-(--fg-muted)">No consent changes recorded yet.</p>}
            {history?.map((h) => (
              <div key={h._id} className="pending-item">
                <span className="pending-item-label">{h.subject}</span>
                <span className="pending-pill">{new Date(h.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>

        <h2 className="text-[1.25rem] font-semibold mb-4 mt-8">Change Password</h2>
        <form onSubmit={handleChangePassword} className="section-card">
          <div style={{ padding: 20 }} className="form-grid">
            {pwError && (
              <p className="text-sm" style={{ gridColumn: '1 / -1', color: 'var(--destructive)' }}>{pwError}</p>
            )}
            <Field label="Current Password">
              <input
                className="form-input"
                type="password"
                value={pw.currentPassword}
                onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))}
              />
            </Field>
            <Field label="New Password">
              <input
                className="form-input"
                type="password"
                minLength={8}
                value={pw.newPassword}
                onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))}
              />
            </Field>
            <Field label="Confirm New Password">
              <input
                className="form-input"
                type="password"
                minLength={8}
                value={pw.confirmNewPassword}
                onChange={(e) => setPw((p) => ({ ...p, confirmNewPassword: e.target.value }))}
              />
            </Field>
          </div>
          <div className="flex justify-end" style={{ padding: '0 20px 20px' }}>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={pwSaving || !pw.currentPassword || pw.newPassword.length < 8}
            >
              {pwSaving ? 'Changing…' : 'Change Password'}
            </button>
          </div>
        </form>
    </>
  );
}
