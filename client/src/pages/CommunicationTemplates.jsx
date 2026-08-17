import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { listLeads } from '../api/leads';
import { listCommTemplates, previewCommTemplate, sendCommTemplate, updateCommTemplate } from '../api/commTemplates';
import { useAuth } from '../context/AuthContext';

export default function CommunicationTemplates() {
  const { auth } = useAuth();
  const [templates, setTemplates] = useState([]);
  const [channel, setChannel] = useState('');
  const [stage, setStage] = useState('');
  const [selected, setSelected] = useState(null);
  const [leadQuery, setLeadQuery] = useState('');
  const [leads, setLeads] = useState([]);
  const [lead, setLead] = useState(null);
  const [university, setUniversity] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [consent, setConsent] = useState(null);
  const [working, setWorking] = useState(false);
  const [previewed, setPreviewed] = useState(false);

  function load() {
    listCommTemplates({ ...(channel ? { channel } : {}), ...(stage ? { stage } : {}) }).then((data) => setTemplates(data.templates));
  }
  useEffect(load, [channel, stage]);
  useEffect(() => {
    if (!leadQuery.trim() || lead) return setLeads([]);
    const timer = setTimeout(() => listLeads({ search: leadQuery.trim(), limit: 8 }).then((data) => setLeads(data.leads)), 250);
    return () => clearTimeout(timer);
  }, [leadQuery, lead]);
  const stages = useMemo(() => [...new Set(templates.map((t) => t.stage))], [templates]);

  function chooseTemplate(template) {
    setSelected(template); setSubject(template.subject || ''); setBody(template.body || ''); setConsent(null); setPreviewed(false);
  }
  async function preview() {
    if (!selected || !lead) return toast.error('Choose a template and lead');
    setWorking(true);
    try {
      const data = await previewCommTemplate(selected._id, { leadId: lead._id, university, subject, body });
      setSubject(data.subject); setBody(data.body); setConsent(data.consent);
      setPreviewed(true);
    } catch (err) { toast.error(err.response?.data?.error || 'Preview failed'); }
    finally { setWorking(false); }
  }
  async function send() {
    if (!selected || !lead) return toast.error('Choose a template and lead');
    setWorking(true);
    try {
      const data = await sendCommTemplate(selected._id, { leadId: lead._id, university, subject, body });
      toast.success(data.delivery === 'sent' ? 'Email sent and logged' : `${selected.channel} communication logged`);
    } catch (err) { toast.error(err.response?.data?.error || 'Communication failed'); }
    finally { setWorking(false); }
  }
  async function saveTemplate() {
    if (previewed) return toast.error('Reload the template before saving; preview text is personalized for one lead');
    try {
      const data = await updateCommTemplate(selected._id, { name: selected.name, channel: selected.channel, stage: selected.stage, whenToUse: selected.whenToUse, requiresMarketingConsent: selected.requiresMarketingConsent, subject, body });
      setSelected(data.template); load(); toast.success('Template updated');
    } catch (err) { toast.error(err.response?.data?.error || 'Update failed'); }
  }

  return (
    <div className="detail-grid" style={{ alignItems: 'start' }}>
      <div className="section-card">
        <div className="section-header"><h3>Templates</h3></div>
        <div className="filter-bar">
          {['', 'WhatsApp', 'Email', 'Call'].map((value) => <button type="button" key={value || 'all'} className={`filter-btn ${channel === value ? 'active' : ''}`} onClick={() => setChannel(value)}>{value || 'All channels'}</button>)}
          <select className="form-select" style={{ width: 'auto' }} value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All stages</option>{stages.map((value) => <option key={value}>{value}</option>)}</select>
        </div>
        <div className="flex flex-col gap-2" style={{ padding: 16 }}>{templates.map((template) => (
          <button type="button" key={template._id} className={`rounded border p-3 text-left ${selected?._id === template._id ? 'border-(--accent)' : ''}`} style={{ borderColor: selected?._id === template._id ? 'var(--accent)' : 'var(--border)' }} onClick={() => chooseTemplate(template)}>
            <strong>{template.templateCode} · {template.name}</strong><div className="text-xs text-(--fg-muted)">{template.channel} · {template.stage} · {template.whenToUse}</div>
          </button>
        ))}</div>
      </div>

      <div className="section-card">
        <div className="section-header"><h3>Preview & Personalize</h3></div>
        <div style={{ padding: 20 }}>
        {!selected ? <p className="text-sm text-(--fg-muted)">Choose a template to begin.</p> : <>
          {auth?.user?.canEditConfig && !previewed && <div className="detail-grid">
            <div className="form-group"><label>Template name</label><input className="form-input" value={selected.name} onChange={(e) => setSelected({ ...selected, name: e.target.value })} /></div>
            <div className="form-group"><label>Channel</label><select className="form-select" value={selected.channel} onChange={(e) => setSelected({ ...selected, channel: e.target.value })}>{['WhatsApp', 'Email', 'Call'].map((value) => <option key={value}>{value}</option>)}</select></div>
            <div className="form-group"><label>Stage</label><input className="form-input" value={selected.stage} onChange={(e) => setSelected({ ...selected, stage: e.target.value.toUpperCase() })} /></div>
            <div className="form-group"><label>When to use</label><input className="form-input" value={selected.whenToUse} onChange={(e) => setSelected({ ...selected, whenToUse: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.requiresMarketingConsent} onChange={(e) => setSelected({ ...selected, requiresMarketingConsent: e.target.checked })} /> Requires marketing consent</label>
          </div>}
          <div className="form-group"><label>Lead</label>{lead ? <div className="flex justify-between rounded border px-3 py-2" style={{ borderColor: 'var(--border)' }}><span>{lead.name} · {lead.leadCode}</span><button type="button" onClick={() => setLead(null)}>Change</button></div> : <><input className="form-input" value={leadQuery} onChange={(e) => setLeadQuery(e.target.value)} placeholder="Search lead…" />{leads.map((item) => <button type="button" className="block w-full px-3 py-2 text-left text-sm" key={item._id} onClick={() => { setLead(item); setLeadQuery(''); }}>{item.name} · {item.leadCode}</button>)}</>}</div>
          <div className="form-group"><label>University override (optional)</label><input className="form-input" value={university} onChange={(e) => setUniversity(e.target.value)} /></div>
          {selected.channel === 'Email' && <div className="form-group"><label>Subject</label><input className="form-input" value={subject} onChange={(e) => setSubject(e.target.value)} /></div>}
          <div className="form-group"><label>Message</label><textarea className="form-input" rows={9} value={body} onChange={(e) => setBody(e.target.value)} /></div>
          <p className="text-xs text-(--fg-muted)">Variables: {'{Name}'} · {'{Country}'} · {'{University}'}. Preview substitutes them; you can personalize before logging or sending.</p>
          {consent && <p className="text-xs">Consent: data processing {consent.dataProcessing ? '✓' : '✕'} · marketing {consent.marketing ? '✓' : '✕'}</p>}
          <div className="modal-footer"><button type="button" className="btn btn-secondary" disabled={working} onClick={preview}>Preview</button>{auth?.user?.canEditConfig && <button type="button" className="btn btn-secondary" disabled={previewed} onClick={saveTemplate}>Save Template</button>}<button type="button" className="btn btn-primary" disabled={working} onClick={send}>{selected.channel === 'Email' ? 'Send Email' : `Log ${selected.channel}`}</button></div>
        </>}
        </div>
      </div>
    </div>
  );
}
