// PEOPLE (MENU → PEOPLE; owner, staff and the master inside a studio).
//   * the studio's two join codes: COPY the link; the owner can CHANGE a code (the old one stops working)
//   * INVITE BY EMAIL (owner): up to 50 at a time, sent in the studio's name
//   * WAITING: read the form (details + health answers), APPROVE (login email + signed PDF go out) or DECLINE
//     (the details and health answers are deleted at once). Staff approve MEMBERS only, and only when the owner
//     has switched that on (Sam, 28 Nov).
//   * everyone in the studio
import { useCallback, useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { mail } from '../lib/mail.js';
import { day } from '../lib/money.js';
import { Circle, Icon } from '../components/bits.jsx';

const ageOf = (dob) => { if (!dob) return ''; const [y, m, d] = String(dob).split('-').map(Number); const n = new Date(); let a = n.getFullYear() - y; if (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d)) a--; return a; };

function Waiting({ r, canApprove, studio, onDone, setMsg }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const f = r.form || {}, p = f.profile || {}, h = f.health || {}, labels = f.labels || {}, a = f.answers || {};
  async function approve() {
    setBusy(true); setMsg('');
    const res = await mail('join_approve', { studio_id: studio.id, id: r.id });
    setBusy(false);
    setMsg(res.ok ? `${r.name || r.email} is in. ${res.login_email ? (res.new_login ? 'Their login email has gone out.' : 'They already had a login.') : 'Their email did NOT send.'}` : 'Not approved: ' + (res.error || 'try again'));
    onDone();
  }
  async function decline() {
    if (!window.confirm(`Decline ${r.name || r.email}?\n\nTheir form, details and health answers are deleted.`)) return;
    setBusy(true); setMsg('');
    const res = await call(sb.rpc('decide_join', { p_id: r.id, p_approve: false }));
    setBusy(false);
    setMsg(res.error || (res.data && res.data.ok ? 'Declined. Their form has been deleted.' : 'Nothing changed.'));
    onDone();
  }
  return (
    <div className="studio-card" data-waiting={r.email}>
      <div className="studio-card-top">
        <div><b>{r.name || r.email}</b> <span className="pill small-pill">{r.kind === 'staff' ? 'STAFF' : 'MEMBER'}</span>
          <div className="muted small">{r.email} · sent {day(String(r.submitted_at || '').slice(0, 10))}</div></div>
      </div>
      <div className="row-actions">
        <button className="btn btn-ghost btn-small" onClick={() => setOpen(!open)} data-action="view-form">{open ? 'HIDE FORM' : 'VIEW FORM'}</button>
        {canApprove && <button className="btn btn-small" disabled={busy} onClick={approve} data-action="approve">{busy ? '…' : 'APPROVE'}</button>}
        {canApprove && <button className="btn btn-ghost btn-small" disabled={busy} onClick={decline} data-action="decline">DECLINE</button>}
        {!canApprove && <span className="muted small" data-owner-only="1">The owner approves {r.kind === 'staff' ? 'staff' : 'members'}.</span>}
      </div>
      {open && (
        <div className="form-view" data-form-view="1">
          <div><span>Phone</span><b>{p.phone || '-'}</b></div>
          <div><span>Date of birth</span><b>{day(p.dob)}{p.dob ? ' (' + ageOf(p.dob) + ')' : ''}</b></div>
          <div><span>Emergency contact</span><b>{p.emergency_name} · {p.emergency_phone}{p.emergency_relation ? ' · ' + p.emergency_relation : ''}</b></div>
          {a.guardian_name && <div><span>Parent / guardian</span><b>{a.guardian_name} ({a.guardian_relation}) · {a.guardian_email} · {a.guardian_ok ? 'agrees' : 'not ticked'}</b></div>}
          <h4 className="sub-title">HEALTH QUESTIONNAIRE</h4>
          {Object.keys(h).map((k) => <div key={k} className={String(h[k]).indexOf('Yes') === 0 ? 'flag' : ''}><span>{labels[k] || k}</span><b>{h[k]}</b></div>)}
        </div>
      )}
    </div>
  );
}

export default function People({ studio, role, onBack, onChanged }) {
  const owner = role === 'owner' || role === 'master';
  const [codes, setCodes] = useState(null);
  const [waiting, setWaiting] = useState([]);
  const [invited, setInvited] = useState([]);
  const [people, setPeople] = useState([]);
  const [staffApprove, setStaffApprove] = useState(false);
  const [emails, setEmails] = useState('');
  const [kind, setKind] = useState('member');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [c, w, inv, m, s] = await Promise.all([
      call(sb.from('studio_join_codes').select('staff_code,member_code').maybeSingle()),
      call(sb.from('join_requests').select('*').eq('status', 'waiting').order('submitted_at')),
      call(sb.from('join_requests').select('id,email,kind,created_at').eq('status', 'sent').eq('via', 'email').order('created_at', { ascending: false })),
      call(sb.from('studio_members').select('user_id,role,status').eq('status', 'approved')),
      call(sb.from('studio_settings').select('value').eq('key', 'staff_can_approve').maybeSingle()),
    ]);
    if (c.error || w.error) { setMsg(c.error || w.error); return; }
    setCodes(c.data); setWaiting(w.data || []); setInvited(inv.data || []); setStaffApprove(s.data ? s.data.value === true : false);
    const ids = (m.data || []).map((x) => x.user_id);
    const pr = ids.length ? await call(sb.from('profiles').select('id,name,email,photo').in('id', ids)) : { data: [] };
    const byId = {}; (pr.data || []).forEach((x) => { byId[x.id] = x; });
    const order = { owner: 0, staff: 1, member: 2 };
    setPeople((m.data || []).map((x) => ({ ...x, ...(byId[x.user_id] || {}) })).sort((a, b) => order[a.role] - order[b.role] || String(a.name || '').localeCompare(String(b.name || ''))));
  }, []);
  useEffect(() => { load(); }, [load]);
  const refresh = () => { load(); if (onChanged) onChanged(); };

  const link = (code) => window.location.origin + '/?join=' + code;
  async function copy(code) {
    try { await navigator.clipboard.writeText(link(code)); setMsg('Link copied: ' + link(code)); }
    catch (e) { setMsg('Copy this link: ' + link(code)); }
  }
  async function renew(k) {
    if (!window.confirm(`Change the ${k} code?\n\nThe old code and link stop working straight away.`)) return;
    const r = await call(sb.rpc('renew_join_code', { p_kind: k }));
    setMsg(r.error || 'New ' + k + ' code: ' + r.data); load();
  }
  async function invite(e) {
    e.preventDefault();
    const list = emails.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
    if (!list.length) { setMsg('Type or paste one or more email addresses.'); return; }
    if (list.length > 50) { setMsg('Up to 50 at a time.'); return; }
    setBusy(true); setMsg('');
    const r = await call(sb.rpc('create_join_invites', { p_kind: kind, p_emails: list }));
    if (r.error) { setBusy(false); setMsg(r.error); return; }
    const rows = r.data || [];
    const skipped = list.length - rows.length;
    const m = rows.length ? await mail('join_invites', { studio_id: studio.id, ids: rows.map((x) => x.id) }) : { ok: true, sent: 0 };
    setBusy(false);
    setMsg(`${m.sent || 0} invite${m.sent === 1 ? '' : 's'} sent${m.failed ? ', ' + m.failed + ' did NOT send' : ''}${skipped > 0 ? '. ' + skipped + ' skipped (not an email address, or already in the studio)' : ''}.`);
    setEmails(''); load();
  }
  async function toggleStaff(on) {
    const r = await call(sb.from('studio_settings').upsert({ key: 'staff_can_approve', value: on }, { onConflict: 'studio_id,key' }).select('key'));
    if (r.error) setMsg(r.error); else { setStaffApprove(on); setMsg(on ? 'Staff can now approve new members.' : 'Only you approve new people now.'); }
  }
  const canApprove = (r) => owner || (role === 'staff' && r.kind === 'member' && staffApprove);

  return (
    <section className="card" data-screen="people">
      <button className="back" onClick={onBack} data-action="back"><Icon name="back" /> BACK</button>
      <h2 className="section-title">PEOPLE</h2>
      {msg && <p className="form-msg" role="status" data-people-msg="1">{msg}</p>}

      <h3 className="sub-title">JOIN CODES</h3>
      {codes && [['member', codes.member_code, 'MEMBERS'], ['staff', codes.staff_code, 'STAFF']].map(([k, c, l]) => (
        <div key={k} className="code-row" data-code={k}>
          <div><span className="muted small">{l}</span><div className="code" data-code-value={k}>{c}</div></div>
          <div className="row-actions">
            <button className="btn btn-small" onClick={() => copy(c)} data-action={'copy-' + k}>COPY LINK</button>
            {owner && <button className="btn btn-ghost btn-small" onClick={() => renew(k)} data-action={'renew-' + k}>CHANGE</button>}
          </div>
        </div>
      ))}
      <p className="muted small">People open the link (or enter the code on the sign-in page), fill in their form, and wait for approval.</p>

      {owner && (
        <form className="form" onSubmit={invite} noValidate data-invite-people="1">
          <h3 className="sub-title">INVITE BY EMAIL</h3>
          <div className="seg seg-small">
            {[['member', 'MEMBERS'], ['staff', 'STAFF']].map(([k, l]) => <button type="button" key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)} data-invite-kind={k}>{l}</button>)}
          </div>
          <label className="field"><span>EMAIL ADDRESSES (ONE PER LINE, OR SEPARATED BY COMMAS)</span>
            <textarea rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} data-input="invite-emails" /></label>
          <button className="btn" type="submit" disabled={busy} data-action="send-invites">{busy ? 'SENDING…' : 'SEND INVITES'}</button>
          {invited.length > 0 && <p className="muted small" data-invited="1">Invited, form not sent yet: {invited.map((x) => x.email).join(', ')}</p>}
        </form>
      )}

      {owner && (
        <label className="switch-row" data-staff-approve="1">
          <input type="checkbox" checked={staffApprove} onChange={(e) => toggleStaff(e.target.checked)} />
          <span>Staff can approve new members</span>
        </label>
      )}

      <h3 className="sub-title">WAITING FOR APPROVAL ({waiting.length})</h3>
      {!waiting.length && <p className="muted small" data-none-waiting="1">Nobody is waiting.</p>}
      {waiting.map((r) => <Waiting key={r.id} r={r} canApprove={canApprove(r)} studio={studio} onDone={refresh} setMsg={setMsg} />)}

      <h3 className="sub-title">IN {studio.name.toUpperCase()} ({people.length})</h3>
      <div className="people-list">
        {people.map((x) => (
          <div key={x.user_id} className="person-row" data-person={x.email}>
            <Circle path={x.photo} name={x.name || x.email} size={34} attr="person" />
            <div className="person-name"><b>{x.name || x.email}</b><span className="muted small">{x.email}</span></div>
            <span className="pill small-pill">{String(x.role).toUpperCase()}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
