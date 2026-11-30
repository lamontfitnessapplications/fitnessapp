// MASTER: STUDIOS. Every studio, with its add-on switches and its own on/off switch, and ENTER to step into it
// (like TCP's team switcher). Also the starting colour every NEW studio gets (Sam can change it any time; it never
// overrides a colour an owner has already chosen).
import { useCallback, useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { switchStudio } from '../lib/studio.js';
import { ADDONS } from '../lib/sections.js';
import { cleanHex, applyAccent, setFixedAccent, fixedAccent } from '../lib/theme.js';
import ColourPick from '../components/ColourPick.jsx';
import { footerSettings, saveFooterSite, okUrl } from '../components/Footer.jsx';
import Footer from '../components/Footer.jsx';
import { Icon } from '../components/bits.jsx';
import MasterOnboarding from './MasterOnboarding.jsx';
import { day } from '../lib/money.js';

// followAccent = the colour the master sees when he FOLLOWS the studio (inside a studio: its colour; outside: the
// starting colour). Sam, 30 Nov: his own fixed colour shows everywhere he looks, inside studios too.
export default function MasterStudios({ boot, embedded, currentId, onBack, signOut, followAccent }) {
  const [rows, setRows] = useState(boot.all);
  const [extra, setExtra] = useState({});   // studio id → { country, access_until, join_emails, end_date, days_left } (Step 3)
  const [tab, setTab] = useState('studios');
  const [forms, setForms] = useState(0);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [accent, setAccent] = useState('');
  const [mine, setMine] = useState(fixedAccent());   // the master's own colour; '' = follow the studio
  const [open, setOpen] = useState({});     // studio id → shown open (Sam, 30 Nov: each studio folds open/closed; all start closed)
  const toggleOpen = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  const refresh = useCallback(async () => {
    const r = await call(sb.rpc('master_studios'));
    if (r.error) { setMsg(r.error); return; }
    setRows(r.data || []);
    const s = await call(sb.from('studios').select('id,country,access_until,join_emails'));
    const ex = {};
    for (const x of s.data || []) {
      const acc = await call(sb.rpc('studio_access', { p_studio: x.id }));
      ex[x.id] = { ...x, end_date: acc.data && acc.data.end_date, days_left: acc.data && acc.data.days_left, ended: acc.data && acc.data.ended };
    }
    setExtra(ex);
    try { const f = await sb.from('studio_signups').select('id', { count: 'exact', head: true }).eq('status', 'submitted'); setForms(f.count || 0); } catch (e) { /* only the red count */ }
  }, []);
  const [site, setSite] = useState({ name: '', url: '' });   // the footer's website (Sam, 30 Nov)
  useEffect(() => { refresh(); footerSettings().then((c) => { setAccent(cleanHex(c && c.accent)); if (c && c.site) setSite(c.site); }); }, [refresh]);
  async function saveSite() {
    const name = site.name.trim(), url = site.url.trim();
    if (!name) { setMsg('Type the website as it should show, e.g. WWW.LAMONTCOLLECTIVE.COM.'); return; }
    if (!okUrl(url)) { setMsg('The link must be a full web address starting with https://'); return; }
    setBusy('site'); setMsg('');
    const e = await saveFooterSite(name, url);
    setMsg(e || 'Footer website saved ✓ (every screen shows it now)');
    if (!e) setSite({ name: name.toUpperCase(), url });
    setBusy('');
  }

  async function setCountry(s, c) {
    setBusy(s.studio_id + 'country'); setMsg('');
    const r = await call(sb.from('studios').update({ country: c || null }).eq('id', s.studio_id).select('id'));
    if (r.error || !r.data || !r.data.length) setMsg(r.error || 'Not changed.');
    await refresh(); setBusy('');
  }
  async function setEnd(s, d) {
    setBusy(s.studio_id + 'end'); setMsg('');
    const r = await call(sb.rpc('set_studio_end_date', { p_studio: s.studio_id, p_date: d || null }));
    if (r.error || r.data !== true) setMsg(r.error || 'Not changed.');
    else setMsg(d ? `${s.name}: end date set to ${day(d)}.` : `${s.name}: your own end date cleared (the paid period decides).`);
    await refresh(); setBusy('');
  }
  async function toggleJoinEmails(s, on) {
    setBusy(s.studio_id + 'je'); setMsg('');
    const r = await call(sb.rpc('set_studio_join_emails', { p_studio: s.studio_id, p_on: on }));
    if (r.error || r.data !== true) setMsg(r.error || 'Not changed.');
    await refresh(); setBusy('');
  }

  async function toggleAddon(s, addon) {
    setBusy(s.studio_id + addon); setMsg('');
    const r = await call(sb.rpc('set_studio_addon', { p_studio: s.studio_id, p_addon: addon, p_on: !(s.addons && s.addons[addon]) }));
    if (r.error || r.data !== true) setMsg(r.error || 'Not changed. Try again.');
    await refresh(); setBusy('');
  }
  async function toggleActive(s) {
    if (s.active && !window.confirm(`Switch ${s.name} OFF?\n\nEveryone in it is locked out until you switch it back on. Nothing is deleted.`)) return;
    setBusy(s.studio_id + 'active'); setMsg('');
    const r = await call(sb.rpc('set_studio_active', { p_studio: s.studio_id, p_on: !s.active }));
    if (r.error || r.data !== true) setMsg(r.error || 'Not changed. Try again.');
    await refresh(); setBusy('');
  }
  async function saveAccent(hex) {
    const c = cleanHex(hex);
    if (!c) { setMsg('That isn’t a colour code. Use 6 characters like #9C7A3C.'); return; }
    setBusy('accent'); setMsg('');
    const r = await call(sb.from('platform_settings').update({ value: c, updated_at: new Date().toISOString() }).eq('key', 'default_accent').select('key'));
    if (r.error || !r.data || !r.data.length) setMsg(r.error || 'Not saved. Try again.');
    else {
      setAccent(c); setMsg('Starting colour saved ✓ (new studios get it; existing studios keep their own)');
      if (!embedded) applyAccent(c);   // outside a studio, "follow" means the starting colour
    }
    setBusy('');
  }
  // The master's own colour: '' = FOLLOW THE STUDIO I'M IN. Saved in platform_settings.master_accent (master only).
  async function saveMine(hex) {
    const c = hex ? cleanHex(hex) : '';
    if (hex && !c) { setMsg('That isn’t a colour code. Use 6 characters like #9C7A3C.'); return; }
    setBusy('mine'); setMsg('');
    const r = await call(sb.from('platform_settings').upsert({ key: 'master_accent', value: c, updated_at: new Date().toISOString() }, { onConflict: 'key' }).select('key'));
    if (r.error || !r.data || !r.data.length) setMsg(r.error || 'Not saved. Try again.');
    else {
      setMine(c); setFixedAccent(c);
      if (!c) applyAccent(followAccent || accent);
      setMsg(c ? 'Your colour saved ✓ (you see it everywhere; studios keep their own for everyone else)' : 'You now see each studio in its own colour ✓');
    }
    setBusy('');
  }

  const body = (
    <section className="card" data-screen="master-studios">
      {embedded && <button className="back" onClick={onBack} data-action="back"><Icon name="back" /> BACK</button>}
      <h2 className="section-title">MASTER</h2>
      <div className="seg tabs" data-master-tabs="1">
        <button type="button" className={tab === 'studios' ? 'on' : ''} onClick={() => { setTab('studios'); refresh(); }} data-tab="studios">STUDIOS</button>
        <button type="button" className={tab === 'onboarding' ? 'on' : ''} onClick={() => setTab('onboarding')} data-tab="onboarding">ONBOARDING{forms ? <i className="count" data-count="forms">{forms}</i> : null}</button>
      </div>
      {tab === 'onboarding' && <MasterOnboarding onCount={setForms} />}
      {tab === 'studios' && msg && <p className="form-msg" role="status" data-master-msg="1">{msg}</p>}
      {tab === 'studios' && rows.map((s) => (
        <div key={s.studio_id} className={'studio-card' + (s.active ? '' : ' off') + (open[s.studio_id] ? ' open' : '')} data-master-studio={s.code} data-active={s.active ? '1' : '0'} data-open={open[s.studio_id] ? '1' : '0'}>
          <div className="studio-card-top">
            <button type="button" className="studio-card-toggle" onClick={() => toggleOpen(s.studio_id)} aria-expanded={!!open[s.studio_id]} data-studio-toggle={s.code}>
              <span className="studio-card-title"><b>{s.name}</b> <span className="muted">{s.code}{s.is_test ? ' · TEST' : ''}{s.active ? '' : ' · OFF'}</span></span>
              <span className="muted small">{s.owner_name ? 'Owner: ' + s.owner_name + ' · ' : ''}{s.people} in · {s.waiting} waiting</span>
            </button>
            <span className="chev" aria-hidden="true" onClick={() => toggleOpen(s.studio_id)}>{open[s.studio_id] ? '▴' : '▾'}</span>
            {s.studio_id === currentId
              ? <span className="pill">YOU'RE HERE</span>
              : <button className="btn btn-fixed" disabled={!s.active} onClick={() => switchStudio(s.studio_id)} data-enter-studio={s.code}>ENTER</button>}
          </div>
          {open[s.studio_id] && <>
          <label className="switch-row" data-studio-on={s.code}>
            <input type="checkbox" checked={!!s.active} disabled={!!busy} onChange={() => toggleActive(s)} />
            <span>STUDIO {s.active ? 'ON' : 'OFF'}</span>
          </label>
          {extra[s.studio_id] && (
            <div className="studio-extra" data-studio-extra={s.code}>
              <label className="switch-row" data-join-emails={s.code}>
                <input type="checkbox" checked={!!extra[s.studio_id].join_emails} disabled={!!busy} onChange={(e) => toggleJoinEmails(s, e.target.checked)} />
                <span>EMAIL THE OWNER WHEN SOMEONE ASKS TO JOIN</span>
              </label>
              <div className="two">
                <label className="field"><span>COUNTRY</span>
                  <select value={extra[s.studio_id].country || ''} disabled={!!busy} onChange={(e) => setCountry(s, e.target.value)} data-input={'country-' + s.code}>
                    <option value="">Not set</option><option value="nz">New Zealand</option><option value="au">Australia</option></select></label>
                <label className="field"><span>END DATE {extra[s.studio_id].ended ? '(LOCKED)' : ''}</span>
                  <input type="date" value={extra[s.studio_id].access_until || ''} disabled={!!busy} onChange={(e) => setEnd(s, e.target.value)} data-input={'end-' + s.code} /></label>
              </div>
              <p className="muted small" data-end-text={s.code}>
                {extra[s.studio_id].end_date ? (extra[s.studio_id].ended ? 'Locked since ' : 'Open until ') + day(extra[s.studio_id].end_date) + (extra[s.studio_id].access_until ? ' (your own date)' : ' (the paid period)') : 'No end date: never locks.'}
                {extra[s.studio_id].access_until && <> · <button className="link-btn inline" onClick={() => setEnd(s, '')} data-action={'clear-end-' + s.code}>CLEAR MY DATE</button></>}
              </p>
            </div>
          )}
          <div className="addon-grid">
            {ADDONS.map((a) => (
              <label key={a.id} className="switch-row" data-addon-switch={s.code + ':' + a.id}>
                <input type="checkbox" checked={!!(s.addons && s.addons[a.id])} disabled={!!busy} onChange={() => toggleAddon(s, a.id)} />
                <span>{a.label}</span>
              </label>
            ))}
          </div>
          </>}
        </div>
      ))}
      {tab === 'studios' && (
        <>
          <h3 className="sub-title">YOUR COLOUR (MASTER)</h3>
          <label className="switch-row" data-master-follow="1">
            <input type="checkbox" checked={!mine} disabled={!!busy} onChange={(e) => saveMine(e.target.checked ? '' : (cleanHex(followAccent) || accent || '#9C7A3C'))} />
            <span>FOLLOW THE STUDIO I'M IN</span>
          </label>
          {mine
            ? <ColourPick value={mine} busy={busy} onPick={saveMine} ids={{ swatch: 'data-master-swatch', input: 'master-hex', action: 'save-master-hex' }} />
            : <p className="muted small" data-master-follow-text="1">You see each studio in its own colour. Switch this off to pick one colour you always see.</p>}
          <h3 className="sub-title">STARTING COLOUR FOR NEW STUDIOS</h3>
          <ColourPick value={accent} busy={busy} onPick={saveAccent} ids={{ swatch: 'data-default-swatch', input: 'default-hex', action: 'save-default-hex' }} />
          <h3 className="sub-title">FOOTER WEBSITE (POWERED BY …)</h3>
          <div className="foot-edit" data-footer-edit="1">
            <label className="field"><span>WEBSITE (AS SHOWN)</span><input value={site.name} maxLength={60} onChange={(e) => setSite((o) => ({ ...o, name: e.target.value }))} data-input="footer-name" /></label>
            <label className="field"><span>LINK</span><input type="url" inputMode="url" value={site.url} maxLength={200} onChange={(e) => setSite((o) => ({ ...o, url: e.target.value }))} data-input="footer-url" /></label>
            <button type="button" className="btn btn-fixed" disabled={!!busy} onClick={saveSite} data-action="save-footer">SAVE</button>
          </div>
        </>
      )}
    </section>
  );
  if (embedded) return body;
  return (
    <div className="page" data-screen="master-home">
      <header className="plain-header"><span className="studio-name">STUDIOS</span>
        <button className="btn btn-ghost" onClick={signOut} data-action="sign-out">SIGN OUT</button></header>
      <main className="studio-main">{body}</main>
      <Footer />
    </div>
  );
}
