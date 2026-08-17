import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  listPipelineStagesAdmin, listCountryProcessesAdmin, listDocumentRequirementsAdmin,
  listScoringFactorsAdmin, listAlertRules,
  updatePipelineStage, updateCountryProcess, updateDocumentRequirement,
  updateScoringFactorConfig, updateAlertRule,
} from '../api/config';

// Mirrors server/services/stageGate.js's own FIELD_CHECKS/ASYNC_FIELD_CHECKS keys —
// the only values updatePipelineStageSchema actually accepts for requiredFieldsToExit.
const VALID_REQUIRED_FIELD_KEYS = [
  'assignedTo', 'nextAction', 'targetCountry1', 'targetCourseLevel', 'highestQualification',
  'passingYear', 'budgetRange', 'targetIntake', 'shortlist', 'depositProof', 'visaForm',
  'financials', 'visaReceipt', 'visaResult', 'travelPlan', 'housingPlan', 'forexPlan',
  'enrollmentConfirmation', 'lostReason', 'duplicateOfLeadId', 'submittedApplication', 'offerOnFile',
];
const LEAD_STATUSES = [
  'NEW', 'CONTACTED', 'PROFILED', 'DOCS_COLLECT', 'SHORTLIST', 'APPLICATION', 'OFFER',
  'ACCEPT_DEPOSIT', 'VISA_PREP', 'VISA_FILED', 'VISA_RESULT', 'PRE_DEPARTURE', 'ENROLLED',
  'ALUMNI', 'LOST', 'MERGED',
];

// Chunk 30 — a small, reusable "save this one field on blur/change" wrapper, matching
// this app's existing inline-edit convention (LeadDetail.jsx's requirement fields).
function useCellSave(onSave, rowId, key) {
  return async (value) => {
    try {
      await onSave(rowId, { [key]: value });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Save failed');
    }
  };
}

function CheckboxCell({ value, onSave, rowId, fieldKey }) {
  const save = useCellSave(onSave, rowId, fieldKey);
  return <input type="checkbox" checked={!!value} onChange={(e) => save(e.target.checked)} />;
}

function NumberCell({ value, onSave, rowId, fieldKey, nullable }) {
  const [local, setLocal] = useState(value ?? '');
  const save = useCellSave(onSave, rowId, fieldKey);
  return (
    <input
      type="number"
      className="form-input"
      style={{ width: 90, padding: '4px 8px' }}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => save(local === '' ? (nullable ? null : 0) : Number(local))}
    />
  );
}

function TextCell({ value, onSave, rowId, fieldKey, width = 160 }) {
  const [local, setLocal] = useState(value || '');
  const save = useCellSave(onSave, rowId, fieldKey);
  return (
    <input
      className="form-input"
      style={{ width, padding: '4px 8px' }}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => local !== (value || '') && save(local)}
    />
  );
}

// Array fields shown/edited as a comma-separated list — simpler and just as functional
// as a dedicated multi-input widget for a page only admins touch occasionally.
function ArrayTextCell({ value, onSave, rowId, fieldKey, width = 200 }) {
  const [local, setLocal] = useState((value || []).join(', '));
  const save = useCellSave(onSave, rowId, fieldKey);
  return (
    <input
      className="form-input"
      style={{ width, padding: '4px 8px' }}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => save(local.split(',').map((s) => s.trim()).filter(Boolean))}
    />
  );
}

function SelectCell({ value, options, onSave, rowId, fieldKey }) {
  const save = useCellSave(onSave, rowId, fieldKey);
  return (
    <select className="form-select" style={{ padding: '4px 8px', width: 'auto' }} value={value || ''} onChange={(e) => save(e.target.value)}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

function MultiSelectCell({ value, options, onSave, rowId, fieldKey }) {
  const save = useCellSave(onSave, rowId, fieldKey);
  return (
    <select
      multiple
      className="form-select"
      style={{ padding: '4px 8px', minWidth: 160, height: 80 }}
      value={value || []}
      onChange={(e) => save(Array.from(e.target.selectedOptions, (o) => o.value))}
    >
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

function Section({ title, children }) {
  return (
    <div className="section-card">
      <div className="section-header"><h3>{title}</h3></div>
      <div style={{ padding: 16, overflowX: 'auto' }}>{children}</div>
    </div>
  );
}

export default function ConfigurationManagement() {
  const [stages, setStages] = useState(null);
  const [countryProcesses, setCountryProcesses] = useState(null);
  const [documentRequirements, setDocumentRequirements] = useState(null);
  const [alertRules, setAlertRules] = useState(null);
  const [scoringFactors, setScoringFactors] = useState(null);

  function load() {
    listPipelineStagesAdmin().then((d) => setStages(d.stages));
    listCountryProcessesAdmin().then((d) => setCountryProcesses(d.countryProcesses));
    listDocumentRequirementsAdmin().then((d) => setDocumentRequirements(d.documentRequirements));
    listAlertRules().then((d) => setAlertRules(d.alertRules));
    listScoringFactorsAdmin().then((d) => setScoringFactors(d.scoringFactors));
  }
  useEffect(load, []);

  async function saveStage(id, patch) {
    const data = await updatePipelineStage(id, patch);
    setStages((rows) => rows.map((r) => (r._id === id ? data.stage : r)));
    toast.success('Pipeline stage updated');
  }
  async function saveCountryProcess(id, patch) {
    const data = await updateCountryProcess(id, patch);
    setCountryProcesses((rows) => rows.map((r) => (r._id === id ? data.countryProcess : r)));
    toast.success('Country process updated');
  }
  async function saveDocumentRequirement(id, patch) {
    const data = await updateDocumentRequirement(id, patch);
    setDocumentRequirements((rows) => rows.map((r) => (r._id === id ? data.documentRequirement : r)));
    toast.success('Document requirement updated');
  }
  async function saveAlertRule(id, patch) {
    const data = await updateAlertRule(id, patch);
    setAlertRules((rows) => rows.map((r) => (r._id === id ? data.alertRule : r)));
    toast.success('Alert rule updated');
  }
  async function saveScoringFactor(id, patch) {
    const data = await updateScoringFactorConfig(id, patch);
    setScoringFactors((rows) => rows.map((r) => (r._id === id ? data.scoringFactor : r)));
    toast.success('Scoring factor updated');
  }

  return (
    <div>
      <p className="text-sm text-(--fg-muted) mb-4">
        Only fields that don't act as an identity/lookup key elsewhere in the app are
        editable here — codes, names, and stage/country/document keys stay read-only by
        design. Communication Templates already has its own editor:{' '}
        <Link to="/communication-templates" className="text-(--primary)">open it here</Link>.
      </p>

      <Section title="Pipeline Stages">
        {!stages && <p className="text-sm text-(--fg-muted)">Loading…</p>}
        {stages && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th><th>Name</th><th>Max Days</th><th>SLA Alert Days</th>
                <th>Allowed Next Stages</th><th>Required Fields to Exit</th><th>Required Docs to Exit</th><th>Active</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((s) => (
                <tr key={s._id}>
                  <td className="text-xs text-(--fg-muted)">{s.code}</td>
                  <td className="text-sm">{s.name}</td>
                  <td><NumberCell value={s.maxDays} onSave={saveStage} rowId={s._id} fieldKey="maxDays" /></td>
                  <td><NumberCell value={s.slaAlertDays} onSave={saveStage} rowId={s._id} fieldKey="slaAlertDays" /></td>
                  <td><MultiSelectCell value={s.allowedNextStages} options={LEAD_STATUSES} onSave={saveStage} rowId={s._id} fieldKey="allowedNextStages" /></td>
                  <td><MultiSelectCell value={s.requiredFieldsToExit} options={VALID_REQUIRED_FIELD_KEYS} onSave={saveStage} rowId={s._id} fieldKey="requiredFieldsToExit" /></td>
                  <td><ArrayTextCell value={s.requiredDocsToExit} onSave={saveStage} rowId={s._id} fieldKey="requiredDocsToExit" /></td>
                  <td><CheckboxCell value={s.active} onSave={saveStage} rowId={s._id} fieldKey="active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Country Processes">
        {!countryProcesses && <p className="text-sm text-(--fg-muted)">Loading…</p>}
        {countryProcesses && (
          <table className="data-table">
            <thead>
              <tr><th>Country</th><th>HRDA</th><th>Apostille</th><th>Decision</th><th>Decision Note</th><th>Active</th></tr>
            </thead>
            <tbody>
              {countryProcesses.map((c) => (
                <tr key={c._id}>
                  <td className="text-sm">{c.country}</td>
                  <td><SelectCell value={c.hrdaRequirement} options={['Yes', 'No', 'Sometimes']} onSave={saveCountryProcess} rowId={c._id} fieldKey="hrdaRequirement" /></td>
                  <td><SelectCell value={c.apostilleRequirement} options={['Yes', 'No', 'Sometimes']} onSave={saveCountryProcess} rowId={c._id} fieldKey="apostilleRequirement" /></td>
                  <td><SelectCell value={c.decisionStatus} options={['confirmed', 'pending']} onSave={saveCountryProcess} rowId={c._id} fieldKey="decisionStatus" /></td>
                  <td><TextCell value={c.decisionNote} onSave={saveCountryProcess} rowId={c._id} fieldKey="decisionNote" width={220} /></td>
                  <td><CheckboxCell value={c.active} onSave={saveCountryProcess} rowId={c._id} fieldKey="active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Document Requirements">
        {!documentRequirements && <p className="text-sm text-(--fg-muted)">Loading…</p>}
        {documentRequirements && (
          <table className="data-table">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Country</th><th>Stage</th><th>Mandatory</th><th>HRDA</th><th>Apostille</th><th>Decision</th><th>Notes</th><th>Active</th></tr>
            </thead>
            <tbody>
              {documentRequirements.map((d) => (
                <tr key={d._id}>
                  <td className="text-xs text-(--fg-muted)">{d.documentCode}</td>
                  <td className="text-sm">{d.name}</td>
                  <td className="text-xs text-(--fg-muted)">{d.country}</td>
                  <td className="text-xs text-(--fg-muted)">{d.requiredAtStage}</td>
                  <td><SelectCell value={d.mandatory} options={['Yes', 'No', 'Often', 'Conditional']} onSave={saveDocumentRequirement} rowId={d._id} fieldKey="mandatory" /></td>
                  <td><SelectCell value={d.hrdaRequirement} options={['Yes', 'No', 'Country-dep']} onSave={saveDocumentRequirement} rowId={d._id} fieldKey="hrdaRequirement" /></td>
                  <td><SelectCell value={d.apostilleRequirement} options={['Yes', 'No', 'Country-dep']} onSave={saveDocumentRequirement} rowId={d._id} fieldKey="apostilleRequirement" /></td>
                  <td><SelectCell value={d.decisionStatus} options={['confirmed', 'pending']} onSave={saveDocumentRequirement} rowId={d._id} fieldKey="decisionStatus" /></td>
                  <td><TextCell value={d.notes} onSave={saveDocumentRequirement} rowId={d._id} fieldKey="notes" width={200} /></td>
                  <td><CheckboxCell value={d.active} onSave={saveDocumentRequirement} rowId={d._id} fieldKey="active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Alert Rules">
        {!alertRules && <p className="text-sm text-(--fg-muted)">Loading…</p>}
        {alertRules && (
          <table className="data-table">
            <thead>
              <tr><th>Code</th><th>Type</th><th>Severity</th><th>Notify</th><th>Decision</th><th>Decision Note</th><th>Active</th></tr>
            </thead>
            <tbody>
              {alertRules.map((a) => (
                <tr key={a._id}>
                  <td className="text-xs text-(--fg-muted)">{a.alertCode}</td>
                  <td className="text-sm">{a.type}</td>
                  <td><SelectCell value={a.severity} options={['Critical', 'High', 'Medium', 'Low']} onSave={saveAlertRule} rowId={a._id} fieldKey="severity" /></td>
                  <td><ArrayTextCell value={a.notify} onSave={saveAlertRule} rowId={a._id} fieldKey="notify" width={140} /></td>
                  <td><SelectCell value={a.decisionStatus} options={['confirmed', 'pending']} onSave={saveAlertRule} rowId={a._id} fieldKey="decisionStatus" /></td>
                  <td><TextCell value={a.decisionNote} onSave={saveAlertRule} rowId={a._id} fieldKey="decisionNote" width={200} /></td>
                  <td><CheckboxCell value={a.active} onSave={saveAlertRule} rowId={a._id} fieldKey="active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Scoring Factors">
        {!scoringFactors && <p className="text-sm text-(--fg-muted)">Loading…</p>}
        {scoringFactors && (
          <table className="data-table">
            <thead>
              <tr><th>Code</th><th>Factor</th><th>Condition</th><th>Points</th><th>Max Points</th><th>Active</th></tr>
            </thead>
            <tbody>
              {scoringFactors.map((f) => (
                <tr key={f._id}>
                  <td className="text-xs text-(--fg-muted)">{f.factorCode}</td>
                  <td className="text-sm">{f.factor}</td>
                  <td className="text-xs text-(--fg-muted)">{f.condition}</td>
                  <td><NumberCell value={f.points} onSave={saveScoringFactor} rowId={f._id} fieldKey="points" /></td>
                  <td><NumberCell value={f.maxPoints} onSave={saveScoringFactor} rowId={f._id} fieldKey="maxPoints" nullable /></td>
                  <td><CheckboxCell value={f.active} onSave={saveScoringFactor} rowId={f._id} fieldKey="active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}
