// The two sign-up forms (copied in spirit from TCP's JoinPage / OnbFields, rewritten for studios):
//   OwnerForm   a new studio: Sam's invite (his dates, a payment plan) or the website (NZ / Australia, 26 weeks, one payment)
//   PersonForm  someone joining a studio as staff or a member: details, emergency contact, the health questionnaire,
//               a parent/guardian when under 18
// Both end with the documents (read + tick), a declaration and a drawn signature. The database checks everything again.
import { useMemo, useState } from 'react';
import { ADDON_LABELS, money, day, quote, todayIn, addDays } from '../lib/money.js';
import Doc from '../components/Doc.jsx';
import Signature from '../components/Signature.jsx';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PLANS = [['weekly', 'Weekly'], ['fortnightly', 'Fortnightly'], ['monthly', 'Monthly'], ['upfront', 'All up front']];

function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }
function PriceBox({ q, weeksLabel }) {
  if (!q) return null;
  return (
    <div className="price-box" data-price-box="1">
      {q.lines.map((l) => <div key={l.item} className="price-line"><span>{l.item === 'base' ? 'Base price' : ADDON_LABELS[l.item] || l.item}</span><span>{money(l.weekly, q.currency)} / week</span></div>)}
      <div className="price-line"><span>Weekly total</span><span data-weekly="1">{money(q.weekly, q.currency)} / week</span></div>
      <div className="price-line"><span>{weeksLabel || q.weeks + ' weeks'}</span><span data-total="1">{money(q.total, q.currency)}</span></div>
      <div className="price-line muted"><span>GST {q.gst_rate}%</span><span>{money(q.gst, q.currency)}</span></div>
      <div className="price-line price-total"><span>TOTAL INCLUDING GST</span><span data-total-incl="1">{money(q.total_incl, q.currency)}</span></div>
    </div>
  );
}

// ---------------- a new studio ----------------
export function OwnerForm({ mode, info, busy, onSubmit }) {
  const website = mode === 'website';
  const [v, setV] = useState({ name: '', phone: '', studio: '', email: '', country: website ? '' : info.country, addons: [], plan: 'weekly', role: 'Owner' });
  const [t, setT] = useState({});
  const [sig, setSig] = useState('');
  const [msg, setMsg] = useState('');
  const set = (k, val) => setV((o) => ({ ...o, [k]: val }));
  const prices = website ? (v.country && info.prices ? info.prices[v.country] : null) : info.prices;
  const weeks = info.weeks || 26;
  const start = website ? todayIn(v.country) : info.start, end = website ? addDays(todayIn(v.country), weeks * 7 - 1) : info.end;
  const q = useMemo(() => (prices ? quote(prices, v.addons, start, end, website ? 'upfront' : v.plan) : null), [prices, v.addons, start, end, v.plan, website]);
  const docs = info.docs || {};
  const sale = info.addons_on_sale || Object.keys(ADDON_LABELS);
  const ready = website ? (v.country && info.ready && info.ready[v.country]) : true;

  function toggleAddon(a) { setV((o) => ({ ...o, addons: o.addons.includes(a) ? o.addons.filter((x) => x !== a) : [...o.addons, a] })); }
  function send(e) {
    e.preventDefault();
    const m = !v.name.trim() ? 'Enter your name.' : !v.studio.trim() ? 'Enter your studio’s name.'
      : website && !EMAIL.test(v.email.trim()) ? 'Enter your email address.' : website && !v.country ? 'Choose New Zealand or Australia.'
      : !(t.pricing && t.tos && t.privacy) ? 'Please read and tick the Pricing Agreement, Terms of Service and Privacy Policy.'
      : !t.declaration ? 'Please tick the declaration.' : !sig ? 'Please sign in the box.' : '';
    if (m) { setMsg(m); return; }
    setMsg('');
    onSubmit({
      name: v.name.trim(), email: v.email.trim().toLowerCase(), country: v.country,
      form: {
        profile: { phone: v.phone.trim() },
        answers: { studio_name: v.studio.trim(), addons: v.addons, pay_plan: website ? 'upfront' : v.plan, tos_ok: true, privacy_ok: true, terms_ok: true,
          declaration: true, sign_name: v.name.trim(), sign_role: v.role.trim(), signature: sig },
        accepted: { tos_version: docs.tos && docs.tos.version, privacy_version: docs.privacy && docs.privacy.version, pricing_version: docs.pricing && docs.pricing.version },
        agreed_at: new Date().toISOString(),
      },
    }, setMsg);
  }

  return (
    <form className="form form-card" onSubmit={send} noValidate data-form="owner">
      {info.form && info.form.intro && <p className="muted">{info.form.intro}</p>}
      <h3 className="sub-title">YOU</h3>
      <Field label="YOUR NAME"><input value={v.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" data-input="name" /></Field>
      {website
        ? <Field label="YOUR EMAIL (YOUR LOGIN)"><input type="email" inputMode="email" value={v.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" data-input="email" /></Field>
        : <Field label="YOUR EMAIL (YOUR LOGIN)"><input value={info.email || ''} disabled data-input="email" /></Field>}
      <Field label="PHONE"><input type="tel" inputMode="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" data-input="phone" /></Field>
      <h3 className="sub-title">YOUR STUDIO</h3>
      <Field label="STUDIO NAME"><input value={v.studio} maxLength={80} onChange={(e) => set('studio', e.target.value)} data-input="studio-name" /></Field>
      {website && (
        <div className="seg" role="radiogroup" aria-label="Country" data-input="country">
          {[['nz', 'NEW ZEALAND (NZ$)'], ['au', 'AUSTRALIA (A$)']].map(([c, l]) => (
            <button type="button" key={c} className={v.country === c ? 'on' : ''} aria-pressed={v.country === c} onClick={() => set('country', c)} data-country={c}>{l}</button>))}
        </div>
      )}
      {website && v.country && !ready && <p className="form-msg" data-not-ready="1">Online sign-up for {v.country === 'au' ? 'Australia' : 'New Zealand'} is coming soon. Please contact applications@lamontcollective.com.</p>}
      {prices && (
        <>
          <h3 className="sub-title">ADD-ONS (PRICES PER WEEK, EXCLUDING GST)</h3>
          <div className="addon-picks">
            {sale.map((a) => (
              <label key={a} className="tick" data-addon={a}><input type="checkbox" checked={v.addons.includes(a)} onChange={() => toggleAddon(a)} />
                <span>{ADDON_LABELS[a] || a} <b className="muted">+{money(prices.addons && prices.addons[a], prices.currency)}</b></span></label>
            ))}
          </div>
          <p className="muted small">Every studio gets its own colours, background and notice board. Progress comes with either workouts add-on.</p>
          {!website && (
            <>
              <h3 className="sub-title">YOUR SUBSCRIPTION</h3>
              <p className="muted" data-period="1">{day(start)} to {day(end)}</p>
              <Field label="HOW WOULD YOU LIKE TO PAY?">
                <select value={v.plan} onChange={(e) => set('plan', e.target.value)} data-input="pay-plan">{PLANS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </Field>
            </>
          )}
          {website && <p className="muted" data-period="1">One payment for {weeks} weeks: {day(start)} to {day(end)} (starts on the day you pay).</p>}
          <PriceBox q={q} />
          {!website && q && q.instalments > 1 && (
            <p className="muted small" data-schedule="1">{q.instalments} {q.frequency} payments of {money(q.instalment, q.currency)}{q.last !== q.instalment ? ' (last ' + money(q.last, q.currency) + ')' : ''}, excluding GST, from {day(start)}.</p>
          )}
        </>
      )}
      <h3 className="sub-title">AGREEMENTS</h3>
      <Doc doc={docs.pricing} attr="pricing" checked={t.pricing} onCheck={(x) => setT((o) => ({ ...o, pricing: x }))} />
      <Doc doc={docs.tos} attr="tos" checked={t.tos} onCheck={(x) => setT((o) => ({ ...o, tos: x }))} />
      <Doc doc={docs.privacy} attr="privacy" checked={t.privacy} onCheck={(x) => setT((o) => ({ ...o, privacy: x }))} />
      <label className="tick tick-doc-align"><input type="checkbox" checked={!!t.declaration} onChange={(e) => setT((o) => ({ ...o, declaration: e.target.checked }))} data-tick="declaration" />
        <span>{(info.form && info.form.declaration) || 'I confirm that the details in this form are correct.'}</span></label>
      <h3 className="sub-title">SIGN</h3>
      <Field label="YOUR ROLE AT THE STUDIO"><input value={v.role} onChange={(e) => set('role', e.target.value)} data-input="role" /></Field>
      <Signature onChange={setSig} />
      {msg && <p className="form-msg" role="alert" data-form-msg="1">{msg}</p>}
      <button className="btn btn-wide" type="submit" disabled={busy || (website && !ready)} data-action="send-form">
        {busy ? 'SENDING…' : website ? 'CONTINUE TO PAYMENT' : 'SEND MY FORM'}</button>
    </form>
  );
}

// ---------------- someone joining a studio ----------------
const ageOn = (dob) => { if (!dob) return null; const [y, m, d] = dob.split('-').map(Number); const n = new Date(); let a = n.getFullYear() - y; if (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d)) a--; return a; };

export function PersonForm({ kind, info, signedInEmail, busy, onSubmit }) {
  const fixedEmail = signedInEmail || info.email || '';
  const [v, setV] = useState({ name: '', email: '', phone: '', dob: '', em_name: '', em_phone: '', em_rel: '', g_name: '', g_rel: '', g_email: '' });
  const [h, setH] = useState({});       // id → { yes: bool, text }
  const [t, setT] = useState({});
  const [sig, setSig] = useState('');
  const [msg, setMsg] = useState('');
  const set = (k, val) => setV((o) => ({ ...o, [k]: val }));
  const qs = (info.form && info.form.health) || [];
  const docs = info.docs || {};
  const age = ageOn(v.dob), minor = age != null && age < 18;
  const termsTitle = docs.terms ? docs.terms.title : kind === 'staff' ? 'Staff Terms' : 'Member Terms';

  function send(e) {
    e.preventDefault();
    const missing = qs.find((x) => !h[x.id] || (h[x.id].yes == null));
    const m = !v.name.trim() ? 'Enter your name.' : !fixedEmail && !EMAIL.test(v.email.trim()) ? 'Enter your email address.'
      : !v.dob || age == null || age < 0 ? 'Enter your date of birth.' : !v.em_name.trim() || !v.em_phone.trim() ? 'Enter an emergency contact (name and phone).'
      : missing ? 'Please answer every health question.'
      : minor && (!v.g_name.trim() || !v.g_rel.trim() || !EMAIL.test(v.g_email.trim()) || !t.guardian) ? 'You’re under 18: a parent or guardian needs to fill in their details and tick to agree.'
      : !(t.terms && t.tos && t.privacy) ? 'Please read and tick the ' + termsTitle + ', Terms of Service and Privacy Policy.'
      : !t.declaration ? 'Please tick the declaration.' : !sig ? 'Please sign in the box.' : '';
    if (m) { setMsg(m); return; }
    setMsg('');
    const health = {}, labels = {};
    for (const x of qs) { const a = h[x.id]; health[x.id] = a.yes ? (a.text && a.text.trim() ? 'Yes: ' + a.text.trim() : 'Yes') : 'No'; labels[x.id] = x.label; }
    onSubmit({
      name: v.name.trim(), email: (fixedEmail || v.email).trim().toLowerCase(),
      form: {
        profile: { phone: v.phone.trim(), dob: v.dob, emergency_name: v.em_name.trim(), emergency_phone: v.em_phone.trim(), emergency_relation: v.em_rel.trim() },
        health, labels,
        answers: { tos_ok: true, privacy_ok: true, terms_ok: true, declaration: true, sign_name: v.name.trim(), signature: sig,
          ...(minor ? { guardian_name: v.g_name.trim(), guardian_relation: v.g_rel.trim(), guardian_email: v.g_email.trim().toLowerCase(), guardian_ok: true } : {}) },
        accepted: { tos_version: docs.tos && docs.tos.version, privacy_version: docs.privacy && docs.privacy.version, terms_version: docs.terms && docs.terms.version },
        agreed_at: new Date().toISOString(),
      },
    }, setMsg);
  }

  return (
    <form className="form form-card" onSubmit={send} noValidate data-form={kind}>
      {info.form && info.form.intro && <p className="muted">{info.form.intro}</p>}
      <h3 className="sub-title">YOUR DETAILS</h3>
      <Field label="YOUR NAME"><input value={v.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" data-input="name" /></Field>
      {fixedEmail
        ? <Field label={signedInEmail ? 'YOUR LOGIN' : 'YOUR EMAIL (YOUR LOGIN)'}><input value={fixedEmail} disabled data-input="email" /></Field>
        : <Field label="YOUR EMAIL (YOUR LOGIN)"><input type="email" inputMode="email" value={v.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" data-input="email" /></Field>}
      <Field label="PHONE"><input type="tel" inputMode="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" data-input="phone" /></Field>
      <Field label="DATE OF BIRTH"><input type="date" value={v.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set('dob', e.target.value)} data-input="dob" /></Field>
      <h3 className="sub-title">EMERGENCY CONTACT</h3>
      <Field label="NAME"><input value={v.em_name} onChange={(e) => set('em_name', e.target.value)} data-input="em-name" /></Field>
      <Field label="PHONE"><input type="tel" inputMode="tel" value={v.em_phone} onChange={(e) => set('em_phone', e.target.value)} data-input="em-phone" /></Field>
      <Field label="RELATIONSHIP TO YOU"><input value={v.em_rel} onChange={(e) => set('em_rel', e.target.value)} data-input="em-rel" /></Field>
      <h3 className="sub-title">HEALTH QUESTIONNAIRE</h3>
      <p className="muted small">Only {info.studio_name}’s owner and staff see your answers, so they can train you safely.</p>
      {qs.map((x) => {
        const a = h[x.id] || {};
        return (
          <div key={x.id} className="health-q" data-health={x.id}>
            <p>{x.label}</p>
            <div className="seg seg-small">
              <button type="button" className={a.yes === true ? 'on' : ''} aria-pressed={a.yes === true} onClick={() => setH({ ...h, [x.id]: { ...a, yes: true } })} data-answer="yes">YES</button>
              <button type="button" className={a.yes === false ? 'on' : ''} aria-pressed={a.yes === false} onClick={() => setH({ ...h, [x.id]: { ...a, yes: false } })} data-answer="no">NO</button>
            </div>
            {a.yes && x.detail && <textarea rows={2} placeholder="Please give details" value={a.text || ''} onChange={(e) => setH({ ...h, [x.id]: { ...a, text: e.target.value } })} data-detail={x.id} />}
          </div>
        );
      })}
      {minor && (
        <div className="guardian" data-guardian="1">
          <h3 className="sub-title">PARENT OR GUARDIAN (UNDER 18)</h3>
          <p className="muted small">You’re under 18, so a parent or guardian fills this in and agrees for you.</p>
          <Field label="THEIR NAME"><input value={v.g_name} onChange={(e) => set('g_name', e.target.value)} data-input="g-name" /></Field>
          <Field label="RELATIONSHIP TO YOU"><input value={v.g_rel} onChange={(e) => set('g_rel', e.target.value)} data-input="g-rel" /></Field>
          <Field label="THEIR EMAIL"><input type="email" inputMode="email" value={v.g_email} onChange={(e) => set('g_email', e.target.value)} data-input="g-email" /></Field>
          <label className="tick"><input type="checkbox" checked={!!t.guardian} onChange={(e) => setT((o) => ({ ...o, guardian: e.target.checked }))} data-tick="guardian" />
            <span>I’m this person’s parent or guardian. I agree to the terms below for them, and the answers above are true.</span></label>
        </div>
      )}
      <h3 className="sub-title">AGREEMENTS</h3>
      <Doc doc={docs.terms} attr="terms" checked={t.terms} onCheck={(x) => setT((o) => ({ ...o, terms: x }))} />
      <Doc doc={docs.tos} attr="tos" checked={t.tos} onCheck={(x) => setT((o) => ({ ...o, tos: x }))} />
      <Doc doc={docs.privacy} attr="privacy" checked={t.privacy} onCheck={(x) => setT((o) => ({ ...o, privacy: x }))} />
      <label className="tick tick-doc-align"><input type="checkbox" checked={!!t.declaration} onChange={(e) => setT((o) => ({ ...o, declaration: e.target.checked }))} data-tick="declaration" />
        <span>{(info.form && info.form.declaration) || 'I confirm that the details in this form are correct.'}</span></label>
      <h3 className="sub-title">SIGN</h3>
      <Signature onChange={setSig} />
      {msg && <p className="form-msg" role="alert" data-form-msg="1">{msg}</p>}
      <button className="btn btn-wide" type="submit" disabled={busy} data-action="send-form">{busy ? 'SENDING…' : 'SEND MY FORM'}</button>
    </form>
  );
}

// The database's error words → plain English.
export const FORM_ERRORS = {
  form: 'Something in the form is missing. Please check it and try again.', code: 'That code isn’t right.', closed: 'This form is closed. Ask for a new code.',
  studio_name: 'Enter your studio’s name (up to 80 characters).', docs: 'The agreements have changed since you opened this page. Please reload and tick them again.',
  ticks: 'Please tick all the agreements and the declaration.', signature: 'Please sign in the box.', pay_plan: 'Choose how you’d like to pay.',
  email: 'That email address doesn’t look right.', country: 'Choose New Zealand or Australia.', busy: 'Too many tries. Please try again later.',
  not_ready: 'Online sign-up isn’t ready yet. Please contact applications@lamontcollective.com.',
  has_login: 'That email already has a login. Please sign in first, then use the code again.', already: 'You’re already in this studio.',
  waiting: 'You’ve already sent a form to this studio. It’s waiting for approval.', dob: 'Enter your date of birth.',
  emergency: 'Enter an emergency contact (name and phone).', health: 'Please answer the health questions.',
  guardian: 'You’re under 18: a parent or guardian needs to fill in their details and tick to agree.',
};
