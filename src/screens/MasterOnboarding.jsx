// MASTER → ONBOARDING (Sam only; copied in spirit from TCP's ONBOARDING): invite a new studio, the forms waiting
// (VIEW / APPROVE / DECLINE), invites sent (RESEND / EDIT / CANCEL), website sign-ups awaiting payment, and the PRICES
// and SHOPIFY settings. Approving goes through the email function: login + "studio ready" email + signed PDF.
import { useCallback, useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { mail } from '../lib/mail.js';
import { ADDON_LABELS, money, day, todayIn, addDays } from '../lib/money.js';

const SALE = Object.keys(ADDON_LABELS);
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));

function SignupRow({ s, onChanged, setMsg }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(null);
  const a = (s.form && s.form.answers) || {}, sub = s.subscription || {}, cur = (s.prices && s.prices.currency) || '';
  const studio = a.studio_name || (s.kind === 'renewal' ? 'Renewal' : '');

  async function act(what) {
    setBusy(true); setMsg('');
    if (what === 'approve') {
      const r = await mail('signup_approve', { id: s.id });
      setMsg(r.ok ? `Approved: ${studio} is ${r.studio_code}. ${r.login_email ? 'Login email sent.' : 'The login email did NOT send.'} ${r.signed_copy === 'sent' ? 'Signed PDF sent.' : r.signed_copy === 'failed' ? 'The signed PDF did NOT send.' : ''}` : 'Not approved: ' + (r.error || 'try again'));
    } else if (what === 'resend') {
      const r = await mail('signup_invite', { id: s.id });
      setMsg(r.ok ? 'Invite sent again to ' + s.email + '.' : 'Not sent: ' + (r.error || 'try again'));
    } else {
      if (!window.confirm((what === 'declined' ? 'Decline' : 'Cancel') + ' this ' + (s.status === 'sent' ? 'invite' : 'form') + ' from ' + (s.name || s.email) + '?')) { setBusy(false); return; }
      const r = await call(sb.rpc('close_signup', { p_id: s.id, p_status: what }));
      setMsg(r.error || (r.data ? (what === 'declined' ? 'Declined.' : 'Cancelled.') : 'Nothing changed.'));
    }
    setBusy(false); onChanged();
  }
  async function saveTerms() {
    setBusy(true); setMsg('');
    const prices = { base: num(terms.base), addons: {} };
    SALE.forEach((k) => { if (num(terms[k]) != null) prices.addons[k] = num(terms[k]); });
    if (prices.base == null) delete prices.base;
    const r = await call(sb.rpc('set_signup_terms', { p_id: s.id, p_start: terms.start, p_end: terms.end, p_prices: prices }));
    setBusy(false);
    if (r.error || !r.data) { setMsg(r.error || 'Not saved.'); return; }
    setEdit(false); setMsg('Invite changed ✓'); onChanged();
  }
  const startEdit = () => { const t = { start: s.sub_start, end: s.sub_end, base: s.prices && s.prices.base }; SALE.forEach((k) => { t[k] = s.prices && s.prices.addons && s.prices.addons[k]; }); setTerms(t); setEdit(true); };

  return (
    <div className="studio-card" data-signup={s.code} data-status={s.status}>
      <div className="studio-card-top">
        <div>
          <b>{s.name || s.email}</b> {studio && <span className="muted">· {studio}</span>}
          <div className="muted small">{s.email} · {s.country === 'au' ? 'AU' : 'NZ'} · {s.via === 'shopify' ? 'WEBSITE' : 'INVITE'}{s.kind === 'renewal' ? ' · RENEWAL' : ''} · code {s.code}</div>
          {sub.total_incl != null && <div className="small">{money(sub.total_incl, cur)} incl. GST · {day(s.sub_start)} to {day(s.sub_end)}</div>}
        </div>
        <span className="pill">{s.status === 'submitted' ? 'WAITING' : s.status === 'awaiting_payment' ? 'NOT PAID' : s.status.toUpperCase()}</span>
      </div>
      <div className="row-actions">
        {s.form && <button className="btn btn-ghost btn-small" onClick={() => setOpen(!open)} data-action="view-form">{open ? 'HIDE FORM' : 'VIEW FORM'}</button>}
        {s.status === 'submitted' && <button className="btn btn-small" disabled={busy} onClick={() => act('approve')} data-action="approve">APPROVE</button>}
        {s.status === 'submitted' && <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => act('declined')} data-action="decline">DECLINE</button>}
        {s.status === 'sent' && <button className="btn btn-small" disabled={busy} onClick={() => act('resend')} data-action="resend">SEND AGAIN</button>}
        {s.status === 'sent' && <button className="btn btn-ghost btn-small" disabled={busy} onClick={startEdit} data-action="edit-terms">EDIT DATES &amp; PRICES</button>}
        {(s.status === 'sent' || s.status === 'awaiting_payment') && <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => act('cancelled')} data-action="cancel">CANCEL</button>}
      </div>
      {open && s.form && (
        <div className="form-view" data-form-view="1">
          <div><span>Name</span><b>{s.name}</b></div><div><span>Email</span><b>{s.email}</b></div>
          <div><span>Phone</span><b>{(s.form.profile && s.form.profile.phone) || '-'}</b></div>
          <div><span>Studio</span><b>{a.studio_name}</b></div>
          <div><span>Add-ons</span><b>{(s.addons || []).map((x) => ADDON_LABELS[x] || x).join(', ') || 'None'}</b></div>
          {sub.weekly != null && <div><span>Price</span><b>{money(sub.weekly, cur)} / week · {sub.weeks} weeks · {money(sub.total, cur)} + GST {money(sub.gst, cur)} = {money(sub.total_incl, cur)}</b></div>}
          {sub.frequency && <div><span>Payments</span><b>{sub.frequency === 'upfront' ? 'One payment' : sub.instalments + ' ' + sub.frequency + ' payments of ' + money(sub.instalment, cur)}</b></div>}
          <div><span>Agreed</span><b>Terms {s.tos_version} · Privacy {s.privacy_version} · Pricing {s.pricing_version}</b></div>
          <div><span>Signed</span><b>{a.sign_name}{a.sign_role ? ' (' + a.sign_role + ')' : ''}{a.signature ? ' · signature kept until the PDF is sent' : ' · signed copy sent'}</b></div>
        </div>
      )}
      {edit && terms && (
        <div className="form" data-edit-terms="1">
          <div className="two"><label className="field"><span>START</span><input type="date" value={terms.start || ''} onChange={(e) => setTerms({ ...terms, start: e.target.value })} /></label>
            <label className="field"><span>END</span><input type="date" value={terms.end || ''} onChange={(e) => setTerms({ ...terms, end: e.target.value })} /></label></div>
          <label className="field"><span>BASE PRICE / WEEK ({cur})</span><input inputMode="decimal" value={terms.base ?? ''} onChange={(e) => setTerms({ ...terms, base: e.target.value })} /></label>
          {SALE.map((k) => <label key={k} className="field"><span>{ADDON_LABELS[k].toUpperCase()} / WEEK</span><input inputMode="decimal" value={terms[k] ?? ''} onChange={(e) => setTerms({ ...terms, [k]: e.target.value })} /></label>)}
          <div className="row-actions"><button className="btn btn-small" disabled={busy} onClick={saveTerms} data-action="save-terms">SAVE</button>
            <button className="btn btn-ghost btn-small" onClick={() => setEdit(false)}>CLOSE</button></div>
        </div>
      )}
    </div>
  );
}

function PricesBox({ setMsg }) {
  const [p, setP] = useState(null);
  const [saved, setSaved] = useState('');
  useEffect(() => { call(sb.from('platform_settings').select('value').eq('key', 'prices').maybeSingle()).then((r) => setP(r.data ? r.data.value : null)); }, []);
  if (!p) return null;
  const setVal = (c, k, v) => { const n = JSON.parse(JSON.stringify(p)); if (k === 'base' || k === 'gst') n[c][k] = v; else n[c].addons[k] = v; setP(n); setSaved(''); };
  async function save() {
    const out = JSON.parse(JSON.stringify(p));
    for (const c of ['nz', 'au']) {
      out[c].base = num(out[c].base); out[c].gst = num(out[c].gst);
      for (const k of SALE) out[c].addons[k] = num(out[c].addons[k]);
      if (out[c].base == null || out[c].gst == null || SALE.some((k) => out[c].addons[k] == null)) { setSaved(''); setMsg('Every price must be a number (0 or more).'); return; }
    }
    const r = await call(sb.rpc('set_prices', { p: out }));
    if (r.error || r.data !== true) { setMsg(r.error || 'Prices not saved.'); return; }
    setSaved('SAVED ✓'); setMsg('');
  }
  const cell = (c, k, v) => <input inputMode="decimal" value={v ?? ''} onChange={(e) => setVal(c, k, e.target.value)} onBlur={save} data-price={c + ':' + k} />;
  return (
    <div className="card inner" data-prices="1">
      <h3 className="sub-title">PRICES PER WEEK, EXCLUDING GST <span className="saved" data-prices-saved="1">{saved}</span></h3>
      <p className="muted small">Changes apply to NEW sign-ups and renewals. Studios already signed keep what they agreed. Change the Shopify products to match.</p>
      <table className="price-table"><thead><tr><th></th><th>NZ$</th><th>A$</th></tr></thead><tbody>
        <tr><td>Base price</td><td>{cell('nz', 'base', p.nz.base)}</td><td>{cell('au', 'base', p.au.base)}</td></tr>
        {SALE.map((k) => <tr key={k}><td>{ADDON_LABELS[k]}</td><td>{cell('nz', k, p.nz.addons[k])}</td><td>{cell('au', k, p.au.addons[k])}</td></tr>)}
        <tr><td>GST %</td><td>{cell('nz', 'gst', p.nz.gst)}</td><td>{cell('au', 'gst', p.au.gst)}</td></tr>
      </tbody></table>
    </div>
  );
}

function ShopBox({ setMsg }) {
  const [s, setS] = useState(null);
  const [saved, setSaved] = useState('');
  useEffect(() => { call(sb.from('platform_settings').select('value').eq('key', 'shop').maybeSingle()).then((r) => setS(r.data ? r.data.value : null)); }, []);
  if (!s) return null;
  const setVal = (path, v) => { const n = JSON.parse(JSON.stringify(s)); if (path.length === 1) n[path[0]] = v; else if (path[1] === 'base') n[path[0]].base = v; else n[path[0]].addons[path[1]] = v; setS(n); setSaved(''); };
  async function save() {
    const out = JSON.parse(JSON.stringify(s)); out.weeks = num(out.weeks);
    const r = await call(sb.rpc('set_shop', { p: out }));
    if (r.error || r.data !== true) { setMsg(r.error || 'Shopify settings not saved.'); return; }
    setSaved('SAVED ✓'); setMsg('');
  }
  const v = (c, k) => <input inputMode="numeric" value={(k === 'base' ? s[c].base : s[c].addons[k]) || ''} onChange={(e) => setVal([c, k], e.target.value.replace(/\D/g, ''))} onBlur={save} data-variant={c + ':' + k} />;
  return (
    <div className="card inner" data-shop="1">
      <h3 className="sub-title">SHOPIFY (WEBSITE SIGN-UPS + RENEWALS) <span className="saved">{saved}</span></h3>
      <p className="muted small">One Shopify product per item, priced at the weeks below × the weekly price, INCLUDING GST. Paste each product’s variant number. Website sign-up stays “coming soon” until a country has its store and base product.</p>
      <div className="two">
        <label className="field"><span>WEEKS PER PAYMENT</span><input inputMode="numeric" value={s.weeks ?? ''} onChange={(e) => setVal(['weeks'], e.target.value)} onBlur={save} data-input="shop-weeks" /></label>
        <label className="field"><span>STORE ADDRESS</span><input value={s.store || ''} placeholder="https://www.lamontcollective.com" onChange={(e) => setVal(['store'], e.target.value.trim())} onBlur={save} data-input="shop-store" /></label>
      </div>
      <table className="price-table"><thead><tr><th>Variant number</th><th>NZ</th><th>AU</th></tr></thead><tbody>
        <tr><td>Base</td><td>{v('nz', 'base')}</td><td>{v('au', 'base')}</td></tr>
        {SALE.map((k) => <tr key={k}><td>{ADDON_LABELS[k]}</td><td>{v('nz', k)}</td><td>{v('au', k)}</td></tr>)}
      </tbody></table>
    </div>
  );
}

export default function MasterOnboarding({ onCount }) {
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [inv, setInv] = useState({ email: '', country: 'nz', start: todayIn('nz'), end: addDays(todayIn('nz'), 26 * 7 - 1) });

  const refresh = useCallback(async () => {
    const r = await call(sb.from('studio_signups').select('*').order('created_at', { ascending: false }).limit(200));
    if (r.error) setMsg(r.error); else { setRows(r.data || []); if (onCount) onCount((r.data || []).filter((x) => x.status === 'submitted').length); }
  }, [onCount]);
  useEffect(() => { refresh(); }, [refresh]);

  async function invite(e) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(inv.email.trim())) { setMsg('Enter the new owner’s email.'); return; }
    setBusy(true); setMsg('');
    const r = await call(sb.rpc('create_signup_invite', { p_email: inv.email.trim(), p_country: inv.country, p_start: inv.start, p_end: inv.end }));
    if (r.error) { setBusy(false); setMsg(r.error); return; }
    const m = await mail('signup_invite', { id: r.data.id });
    setBusy(false);
    setMsg(m.ok ? 'Invite sent to ' + inv.email.trim() + ' (code ' + r.data.code + ').' : 'The invite is made (code ' + r.data.code + ') but the email did NOT send: ' + (m.error || '') + '. Use SEND AGAIN.');
    setInv({ ...inv, email: '' }); refresh();
  }

  const group = (title, list, attr) => list.length ? <div data-group={attr}><h3 className="sub-title">{title} ({list.length})</h3>{list.map((s) => <SignupRow key={s.id} s={s} onChanged={refresh} setMsg={setMsg} />)}</div> : null;
  return (
    <div data-screen="master-onboarding">
      {msg && <p className="form-msg" role="status" data-onb-msg="1">{msg}</p>}
      <form className="card inner form" onSubmit={invite} noValidate data-invite-form="1">
        <h3 className="sub-title">INVITE A NEW STUDIO</h3>
        <label className="field"><span>OWNER’S EMAIL</span><input type="email" inputMode="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} data-input="invite-email" /></label>
        <div className="seg" data-input="invite-country">
          {[['nz', 'NEW ZEALAND (NZ$)'], ['au', 'AUSTRALIA (A$)']].map(([c, l]) => <button type="button" key={c} className={inv.country === c ? 'on' : ''} onClick={() => setInv({ ...inv, country: c })} data-country={c}>{l}</button>)}
        </div>
        <div className="two">
          <label className="field"><span>START</span><input type="date" value={inv.start} onChange={(e) => setInv({ ...inv, start: e.target.value })} data-input="invite-start" /></label>
          <label className="field"><span>END</span><input type="date" value={inv.end} onChange={(e) => setInv({ ...inv, end: e.target.value })} data-input="invite-end" /></label>
        </div>
        <button className="btn btn-wide" type="submit" disabled={busy} data-action="send-invite">{busy ? 'SENDING…' : 'SEND INVITE'}</button>
      </form>
      {group('WAITING FOR YOU', rows.filter((s) => s.status === 'submitted'), 'waiting')}
      {group('WEBSITE: NOT PAID YET', rows.filter((s) => s.status === 'awaiting_payment'), 'unpaid')}
      {group('INVITES SENT', rows.filter((s) => s.status === 'sent'), 'sent')}
      {group('DONE (LATEST 20)', rows.filter((s) => ['approved', 'declined', 'cancelled'].includes(s.status)).slice(0, 20), 'done')}
      <PricesBox setMsg={setMsg} />
      <ShopBox setMsg={setMsg} />
    </div>
  );
}
