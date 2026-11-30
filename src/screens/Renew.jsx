// RENEW (the studio OWNER only; Sam, 28 Nov): open from 30 days before the end date, and after the lock.
// The Terms, Privacy Policy and Pricing Agreement are ticked again (no new signature), then Shopify takes one payment
// for the next 26 weeks at today's prices, for the add-ons the studio has now. Paid = the new weeks start the day after
// the current end, so no days are lost (shop_mark_paid in 0004).
import { useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { ADDON_LABELS, money, day, quote, todayIn, addDays } from '../lib/money.js';
import Doc from '../components/Doc.jsx';
import { Icon, MessagePage } from '../components/bits.jsx';

const WHY = {
  not_ready: 'Online renewal isn’t switched on yet. Please contact applications@lamontcollective.com to renew.',
  too_early: 'Renewal opens 30 days before your end date.',
  no_country: 'This studio has no country set, so it can’t be renewed online. Please contact applications@lamontcollective.com.',
  docs: 'Please tick all three agreements.',
  busy: 'Too many tries today. Please try again tomorrow.',
};

export function RenewPanel({ studio, onBack }) {
  const [info, setInfo] = useState(null);
  const [acc, setAcc] = useState(null);
  const [ticks, setTicks] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [res, setRes] = useState(null);

  useEffect(() => {
    Promise.all([call(sb.rpc('signup_info')), call(sb.rpc('studio_access', { p_studio: studio.id }))]).then(([i, a]) => {
      if (i.error || a.error) setMsg(i.error || a.error); else { setInfo(i.data); setAcc(a.data); }
    });
  }, [studio.id]);

  if (msg && !info) return <section className="card" data-screen="renew"><p className="form-msg">{msg}</p></section>;
  if (!info || !acc) return <section className="card" data-screen="renew"><p className="muted">Loading…</p></section>;
  const docs = info.docs || {}, prices = acc.country && info.prices ? info.prices[acc.country] : null;
  const weeks = info.weeks || 26, t0 = todayIn(acc.country);
  const q = prices ? quote(prices, acc.addons || [], t0, addDays(t0, weeks * 7 - 1), 'upfront') : null;
  const allTicked = ticks.tos && ticks.privacy && ticks.pricing;

  async function start() {
    if (!allTicked) { setMsg(WHY.docs); return; }
    setBusy(true); setMsg('');
    const r = await call(sb.rpc('start_renewal', { p_studio: studio.id,
      p_accepted: { tos_version: docs.tos && docs.tos.version, privacy_version: docs.privacy && docs.privacy.version, pricing_version: docs.pricing && docs.pricing.version } }));
    setBusy(false);
    if (r.error) { setMsg(r.error); return; }
    if (!r.data || !r.data.ok) { setMsg(WHY[r.data && r.data.error] || 'Couldn’t start the renewal. Try again.'); return; }
    setRes(r.data);
  }

  return (
    <section className="card" data-screen="renew">
      {onBack && <button className="back" onClick={onBack} data-action="back"><Icon name="back" /> BACK</button>}
      <h2 className="section-title">RENEW {studio.name}</h2>
      <p className="muted" data-renew-end="1">{acc.ended ? 'Your subscription ended on ' + day(acc.end_date) + '.' : 'Your subscription ends on ' + day(acc.end_date) + '.'}
        {' '}Renewing adds {weeks} weeks{acc.ended ? ' from today' : ' from the day after that'}.</p>
      {q && (
        <div className="price-box" data-renew-price="1">
          {q.lines.map((l) => <div key={l.item} className="price-line"><span>{l.item === 'base' ? 'Base price' : ADDON_LABELS[l.item] || l.item}</span><span>{money(l.weekly, q.currency)} / week</span></div>)}
          <div className="price-line"><span>{weeks} weeks</span><span>{money(q.total, q.currency)}</span></div>
          <div className="price-line muted"><span>GST {q.gst_rate}%</span><span>{money(q.gst, q.currency)}</span></div>
          <div className="price-line price-total"><span>TOTAL</span><span data-renew-total="1">{money(q.total_incl, q.currency)}</span></div>
        </div>
      )}
      {!res && (
        <>
          <Doc doc={docs.tos} attr="tos" checked={ticks.tos} onCheck={(v) => setTicks((o) => ({ ...o, tos: v }))} />
          <Doc doc={docs.privacy} attr="privacy" checked={ticks.privacy} onCheck={(v) => setTicks((o) => ({ ...o, privacy: v }))} />
          <Doc doc={docs.pricing} attr="pricing" checked={ticks.pricing} onCheck={(v) => setTicks((o) => ({ ...o, pricing: v }))} />
          {msg && <p className="form-msg" role="alert" data-renew-msg="1">{msg}</p>}
          <button className="btn btn-wide" disabled={busy} onClick={start} data-action="start-renewal">{busy ? 'ONE MOMENT…' : 'RENEW FOR ' + weeks + ' WEEKS'}</button>
        </>
      )}
      {res && (
        <div data-renew-ready="1">
          <p>Your renewal is ready: <b>{money(res.total_incl, res.currency)}</b> including GST. Tap below to pay on our secure checkout.</p>
          <a className="btn btn-wide" href={res.url} data-action="go-to-payment">GO TO PAYMENT</a>
          <p className="muted small">Once it’s paid, your new end date is set straight away and you’ll get an email.</p>
        </div>
      )}
    </section>
  );
}

// A studio past its end date (the database closes it to everyone but the master). The OWNER can renew from here.
export function LockedPage({ locked, signOut }) {
  const [renew, setRenew] = useState(false);
  const s = locked[0];
  const owner = s.role === 'owner';
  if (renew && owner) {
    return (
      <div className="page" data-screen="locked-renew">
        <main className="studio-main"><RenewPanel studio={{ id: s.studio_id, name: s.name }} onBack={() => setRenew(false)} /></main>
      </div>
    );
  }
  return (
    <MessagePage title="SUBSCRIPTION ENDED" attr="locked" actions={<>{owner && <button className="btn" onClick={() => setRenew(true)} data-action="renew">RENEW</button>}
      <button className="btn btn-ghost" onClick={signOut} data-action="sign-out">SIGN OUT</button></>}>
      <p><b data-locked-studio="1">{locked.map((l) => l.name).join(', ')}</b> {locked.length > 1 ? 'have' : 'has'} reached the end of {locked.length > 1 ? 'their' : 'its'} subscription, so it can’t be opened right now.</p>
      <p className="muted">{owner ? 'Nothing has been deleted. Renew to open it again for everyone.' : 'Nothing has been deleted. Your studio’s owner can renew it, and it will open again straight away.'}</p>
    </MessagePage>
  );
}
