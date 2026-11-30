// /register — the WEBSITE sign-up for a new studio (like TCP's /register): the owner form, their email, NZ or Australia,
// then Shopify takes one payment for 26 weeks. The payment approves it (shop_mark_paid + platform-mail). Until Sam sets
// up Shopify the database answers "not ready" and the page says online sign-up is coming soon.
import { useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { money } from '../lib/money.js';
import { MessagePage } from '../components/bits.jsx';
import Footer from '../components/Footer.jsx';
import { OwnerForm, FORM_ERRORS } from './forms.jsx';

export default function Register() {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState(null);

  useEffect(() => {
    document.title = 'Sign up your studio';
    call(sb.rpc('signup_info')).then((r) => { if (r.error) setErr(r.error); else setInfo(r.data); });
  }, []);

  if (err) return <MessagePage title="CAN'T OPEN THIS" attr="register-error" actions={<button className="btn" onClick={() => window.location.reload()}>TRY AGAIN</button>}><p>{err}</p></MessagePage>;
  if (!info) return <MessagePage title="" attr="loading"><p className="muted">Loading…</p></MessagePage>;
  if (!pay && !(info.ready && (info.ready.nz || info.ready.au))) {
    return (
      <MessagePage title="COMING SOON" attr="register-soon" actions={<a className="btn" href="/" data-action="to-sign-in">SIGN IN</a>}>
        <p>Online sign-up for studios is coming soon.</p>
        <p className="muted">To set up your studio now, email <a href="mailto:applications@lamontcollective.com">applications@lamontcollective.com</a>.</p>
      </MessagePage>
    );
  }
  if (pay) {
    return (
      <MessagePage title="ALMOST DONE" attr="register-pay" actions={<a className="btn" href={pay.url} data-action="go-to-payment">GO TO PAYMENT</a>}>
        <p>Your form is saved. The total is <b>{money(pay.total_incl, pay.currency)}</b> including GST.</p>
        <p className="muted">Pay on our secure checkout and your studio is set up straight away: you’ll get an email with your login.</p>
      </MessagePage>
    );
  }

  async function submit(p, setMsg) {
    setBusy(true);
    const r = await call(sb.rpc('submit_website_signup', { p_form: p.form, p_name: p.name, p_email: p.email, p_country: p.country }));
    setBusy(false);
    if (r.error) { setMsg(r.error); return; }
    if (!r.data || !r.data.ok) { setMsg(FORM_ERRORS[r.data && r.data.error] || 'Your form wasn’t sent. Please try again.'); return; }
    setPay(r.data);
    window.location.assign(r.data.url);
  }

  return (
    <div className="page" data-screen="register">
      <header className="plain-header"><span className="studio-name">LAMONT APPLICATIONS</span>
        <a className="btn btn-ghost" href="/" data-action="to-sign-in">SIGN IN</a></header>
      <main className="studio-main narrow">
        <h1 className="section-title">SIGN UP YOUR STUDIO</h1>
        <OwnerForm mode="website" info={info} busy={busy} onSubmit={submit} />
      </main>
      <Footer />
    </div>
  );
}
