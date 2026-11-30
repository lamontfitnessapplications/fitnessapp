// MY FORM (inside PROFILE, 0008 my_form / update_my_form). Sam, 30 Nov: everyone sees the form they signed for the
// studio they're in, everything except the signature (never kept after the signed PDF), with the exact agreements.
// Staff + members can CHANGE their date of birth, emergency contact, health answers and parent/guardian (under 18).
// Owners see their studio sign-up read-only. Nobody is told about a change.
import { useCallback, useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { ADDON_LABELS, money, day } from '../lib/money.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PLAN = { weekly: 'Weekly', fortnightly: 'Fortnightly', monthly: 'Monthly', upfront: 'All up front' };
const ERRORS = {
  dob: 'Enter your date of birth.', emergency: 'Enter an emergency contact (name and phone).',
  health: 'Please answer every health question.', guardian: 'You’re under 18: a parent or guardian needs their name, relationship and email, and to tick to agree.',
  not_allowed: 'This form can’t be changed here.', not_in: 'Open your studio first.', no_form: 'There’s no form on file for you here.',
};
const ageOn = (dob) => { if (!dob) return null; const [y, m, d] = String(dob).split('-').map(Number); const n = new Date(); let a = n.getFullYear() - y; if (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d)) a--; return a; };
const parseAns = (v) => { const s = String(v || ''); return s === 'No' ? { yes: false, text: '' } : s.indexOf('Yes') === 0 ? { yes: true, text: s.slice(5).trim() } : { yes: null, text: '' }; };
const stamp = (ts) => { try { return new Date(ts).toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };

function Row({ label, children, attr }) { return <div className="mf-row" data-mf={attr}><span>{label}</span><b>{children || '–'}</b></div>; }
function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }

// An agreement exactly as they agreed to it: READ opens the text. No tick (it was ticked when they signed).
function ReadDoc({ doc, agreed, attr }) {
  const [open, setOpen] = useState(false);
  if (!doc) return null;
  return (
    <div className="doc" data-mf-doc={attr}>
      <div className="doc-head">
        <span className="doc-title"><span>{doc.title}</span><span className="doc-version">Version {doc.version}{agreed ? ' · agreed ' + agreed : ''}</span></span>
        <button type="button" className="doc-read" onClick={() => setOpen(!open)} aria-expanded={open} data-action={'mf-read-' + attr}>{open ? 'CLOSE' : 'READ'}</button>
      </div>
      {open && <div className="doc-body">{String(doc.body).split('\n').map((p, i) => (p.trim() ? <p key={i}>{p}</p> : null))}</div>}
    </div>
  );
}

export default function MyForm() {
  const [f, setF] = useState(undefined);       // undefined = loading, null = nothing to show
  const [edit, setEdit] = useState(null);      // the edit copy (staff/members)
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);     // Sam, 30 Nov: starts closed; tap the title to open

  const load = useCallback(async () => {
    const r = await call(sb.rpc('my_form'));
    setF(!r.error && r.data && r.data.kind && r.data.kind !== 'none' ? r.data : null);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!f) return null;
  const head = (title) => (
    <button type="button" className="mf-toggle" onClick={() => setOpen(!open)} aria-expanded={open} data-action="mf-toggle">
      <span className="sub-title">{title}</span><span className="chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
    </button>
  );
  const signed = f.signed_at ? stamp(f.signed_at) : '';
  const docs = f.docs || {};

  if (f.kind === 'owner') {
    const a = f.answers || {}, s = f.subscription || {};
    return (
      <div className="my-form" data-my-form="owner" data-mf-open={open ? '1' : '0'}>
        {head('MY STUDIO SIGN-UP')}
        {open && <>
        <p className="muted small">What you signed up with. To change your add-ons or subscription, contact Lamont Applications.</p>
        <Row label="Studio" attr="studio">{a.studio_name}</Row>
        <Row label="Signed up as" attr="name">{f.name}</Row>
        <Row label="Email" attr="email">{f.email}</Row>
        {f.profile && f.profile.phone && <Row label="Phone" attr="phone">{f.profile.phone}</Row>}
        <Row label="Add-ons" attr="addons">{(a.addons || []).length ? a.addons.map((x) => ADDON_LABELS[x] || x).join(', ') : 'None'}</Row>
        {(f.sub_start || s.start) && <Row label="Subscription" attr="period">{day(f.sub_start || s.start)} to {day(f.sub_end || s.end)}</Row>}
        {a.pay_plan && <Row label="Paying" attr="plan">{PLAN[a.pay_plan] || a.pay_plan}</Row>}
        {s.weekly != null && <Row label="Weekly (excl. GST)" attr="weekly">{money(s.weekly, s.currency)}</Row>}
        {s.total_incl != null && <Row label="Total incl. GST" attr="total">{money(s.total_incl, s.currency)}</Row>}
        <h3 className="sub-title">AGREEMENTS</h3>
        <ReadDoc doc={docs.pricing} agreed={signed} attr="pricing" />
        <ReadDoc doc={docs.tos} agreed={signed} attr="tos" />
        <ReadDoc doc={docs.privacy} agreed={signed} attr="privacy" />
        <Row label="Declaration" attr="declaration">{a.declaration ? 'Ticked' : 'Not ticked'}</Row>
        <Row label="Signed by" attr="signed-by">{(a.sign_name || f.name) + (a.sign_role ? ' (' + a.sign_role + ')' : '') + (signed ? ' on ' + signed : '')}</Row>
        <p className="muted small">Your drawn signature isn’t kept in the app. Your signed copy (PDF) was emailed to you.</p>
        </>}
      </div>
    );
  }

  // staff + members
  const d = f.details || {}, qs = f.questions || [];
  const g = d.guardian || null;
  function startEdit() {
    const h = {}; qs.forEach((q) => { h[q.id] = parseAns((f.health || {})[q.id]); });
    setEdit({ dob: d.dob || '', em_name: d.emergency_name || '', em_phone: d.emergency_phone || '', em_rel: d.emergency_relation || '',
      g_name: g ? g.name || '' : '', g_rel: g ? g.relation || '' : '', g_email: g ? g.email || '' : '', g_ok: false, h });
    setMsg('');
  }
  const set = (k, v) => setEdit((o) => ({ ...o, [k]: v }));
  const setH = (id, v) => setEdit((o) => ({ ...o, h: { ...o.h, [id]: { ...o.h[id], ...v } } }));
  async function save() {
    const e = edit, age = ageOn(e.dob), minor = age != null && age < 18;
    const missing = qs.find((q) => !e.h[q.id] || e.h[q.id].yes == null);
    const m = !e.dob || age == null || age < 0 ? ERRORS.dob : !e.em_name.trim() || !e.em_phone.trim() ? ERRORS.emergency : missing ? ERRORS.health
      : minor && (!e.g_name.trim() || !e.g_rel.trim() || !EMAIL.test(e.g_email.trim()) || !e.g_ok) ? ERRORS.guardian : '';
    if (m) { setMsg(m); return; }
    const health = {};
    qs.forEach((q) => { const a = e.h[q.id]; health[q.id] = a.yes ? (a.text && a.text.trim() ? 'Yes: ' + a.text.trim() : 'Yes') : 'No'; });
    const details = { dob: e.dob, emergency_name: e.em_name.trim(), emergency_phone: e.em_phone.trim(), emergency_relation: e.em_rel.trim(),
      ...(minor ? { guardian: { name: e.g_name.trim(), relation: e.g_rel.trim(), email: e.g_email.trim().toLowerCase(), agreed: true } } : {}) };
    setBusy(true); setMsg('');
    const r = await call(sb.rpc('update_my_form', { p_details: details, p_health: health }));
    setBusy(false);
    if (r.error) { setMsg(r.error); return; }
    if (!r.data || !r.data.ok) { setMsg(ERRORS[r.data && r.data.error] || 'Not saved. Try again.'); return; }
    setEdit(null); setMsg('Your form is saved ✓'); await load();
  }
  const termsTitle = docs.terms ? docs.terms.title : f.kind === 'staff' ? 'Staff Terms' : 'Member Terms';

  if (edit) {
    const age = ageOn(edit.dob), minor = age != null && age < 18;
    return (
      <div className="my-form" data-my-form={f.kind} data-mf-editing="1">
        <h3 className="sub-title">MY FORM: CHANGE</h3>
        <Field label="DATE OF BIRTH"><input type="date" value={edit.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set('dob', e.target.value)} data-input="mf-dob" /></Field>
        <h3 className="sub-title">EMERGENCY CONTACT</h3>
        <Field label="NAME"><input value={edit.em_name} maxLength={120} onChange={(e) => set('em_name', e.target.value)} data-input="mf-em-name" /></Field>
        <Field label="PHONE"><input type="tel" inputMode="tel" value={edit.em_phone} maxLength={40} onChange={(e) => set('em_phone', e.target.value)} data-input="mf-em-phone" /></Field>
        <Field label="RELATIONSHIP TO YOU"><input value={edit.em_rel} maxLength={60} onChange={(e) => set('em_rel', e.target.value)} data-input="mf-em-rel" /></Field>
        <h3 className="sub-title">HEALTH QUESTIONNAIRE</h3>
        {qs.map((q) => {
          const a = edit.h[q.id] || {};
          return (
            <div key={q.id} className="health-q" data-mf-health={q.id}>
              <p>{q.label}</p>
              <div className="seg seg-small">
                <button type="button" className={a.yes === true ? 'on' : ''} aria-pressed={a.yes === true} onClick={() => setH(q.id, { yes: true })} data-answer="yes">YES</button>
                <button type="button" className={a.yes === false ? 'on' : ''} aria-pressed={a.yes === false} onClick={() => setH(q.id, { yes: false })} data-answer="no">NO</button>
              </div>
              {a.yes && q.detail && <textarea rows={2} placeholder="Please give details" value={a.text || ''} onChange={(e) => setH(q.id, { text: e.target.value })} data-mf-detail={q.id} />}
            </div>
          );
        })}
        {minor && (
          <div className="guardian" data-mf-guardian="1">
            <h3 className="sub-title">PARENT OR GUARDIAN (UNDER 18)</h3>
            <Field label="THEIR NAME"><input value={edit.g_name} onChange={(e) => set('g_name', e.target.value)} data-input="mf-g-name" /></Field>
            <Field label="RELATIONSHIP TO YOU"><input value={edit.g_rel} onChange={(e) => set('g_rel', e.target.value)} data-input="mf-g-rel" /></Field>
            <Field label="THEIR EMAIL"><input type="email" inputMode="email" value={edit.g_email} onChange={(e) => set('g_email', e.target.value)} data-input="mf-g-email" /></Field>
            <label className="tick"><input type="checkbox" checked={!!edit.g_ok} onChange={(e) => set('g_ok', e.target.checked)} data-tick="mf-guardian" />
              <span>I’m this person’s parent or guardian, and these details and answers are true.</span></label>
          </div>
        )}
        {msg && <p className="form-msg" role="alert" data-mf-msg="1">{msg}</p>}
        <div className="look-actions">
          <button type="button" className="btn" disabled={busy} onClick={save} data-action="mf-save">{busy ? 'SAVING…' : 'SAVE MY FORM'}</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setEdit(null); setMsg(''); }} data-action="mf-cancel">CANCEL</button>
        </div>
      </div>
    );
  }

  return (
    <div className="my-form" data-my-form={f.kind} data-mf-open={open ? '1' : '0'}>
      {head('MY FORM')}
      {msg && !open && <p className="form-msg" role="status" data-mf-msg="1">{msg}</p>}
      {open && <>
      <p className="muted small">The form you signed to join. Only the studio’s owner and staff see your health answers.</p>
      <Row label="Date of birth" attr="dob">{day(d.dob)}</Row>
      <Row label="Emergency contact" attr="emergency">{[d.emergency_name, d.emergency_phone, d.emergency_relation].filter(Boolean).join(' · ')}</Row>
      {g && <Row label="Parent / guardian" attr="guardian">{[g.name, g.relation, g.email].filter(Boolean).join(' · ')}</Row>}
      <h3 className="sub-title">HEALTH QUESTIONNAIRE</h3>
      {qs.map((q) => <Row key={q.id} label={q.label} attr={'h-' + q.id}>{(f.health || {})[q.id] || 'Not answered'}</Row>)}
      <h3 className="sub-title">AGREEMENTS</h3>
      <ReadDoc doc={docs.terms} agreed={signed} attr="terms" />
      <ReadDoc doc={docs.tos} agreed={signed} attr="tos" />
      <ReadDoc doc={docs.privacy} agreed={signed} attr="privacy" />
      <p className="muted small">You agreed to the {termsTitle}, Terms of Service and Privacy Policy{signed ? ' on ' + signed : ''}. Your drawn signature isn’t kept in the app; your signed copy (PDF) was emailed to you.</p>
      {msg && <p className="form-msg" role="status" data-mf-msg="1">{msg}</p>}
      <button type="button" className="btn btn-wide" onClick={startEdit} data-action="mf-edit">CHANGE MY FORM</button>
      </>}
    </div>
  );
}
