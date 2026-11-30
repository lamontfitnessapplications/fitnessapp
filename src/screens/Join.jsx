// ?join=CODE — no login needed (like TCP's JoinPage). The code decides the form:
//   Sam's invite to a new studio owner → OwnerForm (his dates, a payment plan) → Sam gets the "form waiting" email
//   a studio's staff/member code, or the owner's email invite → PersonForm → WAITING; the owner gets an email
// A signed-in person joins as themselves (the database ignores any typed email).
import { useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { mail } from '../lib/mail.js';
import { MessagePage } from '../components/bits.jsx';
import Footer from '../components/Footer.jsx';
import { OwnerForm, PersonForm, FORM_ERRORS } from './forms.jsx';

const home = () => window.location.replace('/');

export default function Join({ code, session }) {
  const [info, setInfo] = useState(undefined);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    document.title = 'Join';
    call(sb.rpc('onboarding_info', { p_code: code })).then((r) => { if (r.error) setErr(r.error); else setInfo(r.data || null); });
  }, [code]);

  if (err) return <MessagePage title="CAN'T OPEN THIS" attr="join-error" actions={<button className="btn" onClick={() => window.location.reload()}>TRY AGAIN</button>}><p>{err}</p></MessagePage>;
  if (info === undefined) return <MessagePage title="" attr="loading"><p className="muted">Loading…</p></MessagePage>;
  if (info === null) return (
    <MessagePage title="CODE NOT FOUND" attr="join-unknown" actions={<button className="btn" onClick={home}>GO TO SIGN IN</button>}>
      <p>We couldn’t find the code <b>{code}</b>.</p><p className="muted">Check it with whoever gave it to you. Codes can be changed by the studio.</p>
    </MessagePage>);

  if (done) {
    return done.kind === 'owner'
      ? <MessagePage title="THANK YOU" attr="join-sent-owner" actions={<button className="btn" onClick={home}>DONE</button>}>
          <p>Your form for <b>{done.studio}</b> has been sent.</p><p className="muted">You’ll get an email with your login once it’s approved.</p></MessagePage>
      : <MessagePage title="WAITING FOR APPROVAL" attr="join-sent" actions={<button className="btn" onClick={home}>{session ? 'OPEN THE APP' : 'DONE'}</button>}>
          <p>Your form has been sent to <b>{done.studio}</b>.</p>
          <p className="muted">{session ? 'You’ll be able to open it as soon as they approve you.' : 'You’ll get an email with your login as soon as they approve you.'}</p></MessagePage>;
  }

  const owner = info.type === 'owner';
  const closedMsg = {
    expired: 'This invite has expired. Ask for a new one.', closed: 'This studio isn’t taking new people right now.',
    submitted: 'This form has already been sent. It’s waiting for approval.', waiting: 'This form has already been sent. It’s waiting for approval.',
    approved: 'This form has already been approved. Sign in with your email and password.', declined: 'This form is closed.', cancelled: 'This invite was cancelled. Ask for a new one.',
  }[info.status];
  if ((owner && info.status !== 'sent') || (!owner && info.status !== 'open' && info.status !== 'sent')) {
    return <MessagePage title="THIS FORM IS CLOSED" attr="join-closed" actions={<button className="btn" onClick={home}>GO TO SIGN IN</button>}><p>{closedMsg || 'This form is closed.'}</p></MessagePage>;
  }

  async function submit(p, setMsg) {
    setBusy(true);
    const r = owner
      ? await call(sb.rpc('submit_signup', { p_code: code, p_form: p.form, p_name: p.name }))
      : await call(sb.rpc('submit_join', { p_code: code, p_form: p.form, p_name: p.name, p_email: p.email || null }));
    setBusy(false);
    if (r.error) { setMsg(r.error); return; }
    if (!r.data || !r.data.ok) { setMsg(FORM_ERRORS[r.data && r.data.error] || 'Your form wasn’t sent. Please try again.'); return; }
    if (owner) { mail('signup_submitted', { code }); setDone({ kind: 'owner', studio: p.form.answers.studio_name }); }
    else { mail('join_submitted', { id: r.data.id }); setDone({ kind: 'person', studio: r.data.studio_name || info.studio_name }); }
    window.scrollTo(0, 0);
  }

  const title = info.type === 'staff' ? 'JOIN AS STAFF' : 'JOIN';
  return (
    <div className="page" data-screen="join" data-join-type={info.type}>
      {owner
        ? <header className="la-header" data-la-header="1"><img src="/la-240.png" alt="" width="96" height="96" /><span className="studio-name" data-join-studio="1">LAMONT APPLICATIONS</span></header>
        : <header className="plain-header"><span className="studio-name" data-join-studio="1">{info.studio_name}</span></header>}
      <main className="studio-main narrow">
        {!owner && <h1 className="section-title">{title}</h1>}
        {!owner && <p className="muted">{info.type === 'staff' ? 'Joining' : 'Becoming a member of'} <b>{info.studio_name}</b>.</p>}
        {owner
          ? <OwnerForm mode="invite" info={info} busy={busy} onSubmit={submit} />
          : <PersonForm kind={info.type} info={info} signedInEmail={session && session.user.email} busy={busy} onSubmit={submit} />}
      </main>
      <Footer />
    </div>
  );
}
