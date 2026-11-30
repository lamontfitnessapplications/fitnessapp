// The sign-in page. NEUTRAL for now (Sam, 28 Nov): no name or logo until he chooses one.
// Step 3c: FORGOT PASSWORD? (the email function sends the link; it always says "sent") and JOINING A STUDIO? (a code box).
import { useState } from 'react';
import { sb } from '../lib/sb.js';
import { mail } from '../lib/mail.js';
import Footer from '../components/Footer.jsx';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function SignIn() {
  const [mode, setMode] = useState('signin');   // signin | forgot | sent
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!email.trim() || !password) { setMsg('Enter your email and password.'); return; }
    setBusy(true); setMsg('');
    try {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) setMsg(/invalid/i.test(error.message) ? 'That email and password don’t match.' : error.message);
    } catch (err) { setMsg('No connection. Check your internet and try again.'); }
    setBusy(false);
  }
  async function forgot(e) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) { setMsg('Enter the email you log in with.'); return; }
    setBusy(true); setMsg('');
    const r = await mail('reset', { email: email.trim().toLowerCase() });
    setBusy(false);
    if (r && r.ok) setMode('sent'); else setMsg((r && r.error) || 'Couldn’t send it. Try again.');
  }
  function join(e) {
    e.preventDefault();
    const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length < 6) { setMsg('Enter the code you were given.'); return; }
    window.location.assign('/?join=' + c);
  }

  return (
    <div className="page page-centre" data-screen="sign-in" data-mode={mode}>
      <main className="signin">
        {mode === 'signin' && (
          <>
            <h1 className="big-title">SIGN IN</h1>
            <form onSubmit={submit} className="form" noValidate>
              <label className="field"><span>EMAIL</span>
                <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} data-signin="email" /></label>
              <label className="field"><span>PASSWORD</span>
                <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-signin="password" /></label>
              {msg && <p className="form-msg" role="alert" data-signin="message">{msg}</p>}
              <button className="btn btn-wide" type="submit" disabled={busy} data-signin="submit">{busy ? 'SIGNING IN…' : 'SIGN IN'}</button>
              <button type="button" className="link-btn" onClick={() => { setMode('forgot'); setMsg(''); }} data-action="forgot">FORGOT PASSWORD?</button>
            </form>
            <form onSubmit={join} className="form join-box" noValidate>
              <label className="field"><span>JOINING A STUDIO? ENTER YOUR CODE</span>
                <input value={code} maxLength={12} autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} data-input="join-code" /></label>
              <button className="btn btn-ghost btn-wide" type="submit" data-action="join-code">CONTINUE</button>
            </form>
          </>
        )}
        {mode === 'forgot' && (
          <>
            <h1 className="big-title">FORGOT PASSWORD</h1>
            <form onSubmit={forgot} className="form" noValidate>
              <p className="muted">Enter the email you log in with. We’ll email you a link to choose a new password.</p>
              <label className="field"><span>EMAIL</span>
                <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} data-input="forgot-email" /></label>
              {msg && <p className="form-msg" role="alert" data-signin="message">{msg}</p>}
              <button className="btn btn-wide" type="submit" disabled={busy} data-action="send-reset">{busy ? 'SENDING…' : 'EMAIL ME A LINK'}</button>
              <button type="button" className="link-btn" onClick={() => { setMode('signin'); setMsg(''); }} data-action="back-to-sign-in">BACK TO SIGN IN</button>
            </form>
          </>
        )}
        {mode === 'sent' && (
          <div className="message" data-reset-sent="1">
            <h1 className="big-title">CHECK YOUR EMAIL</h1>
            <p>If <b>{email.trim().toLowerCase()}</b> has a login, a link to choose a new password is on its way.</p>
            <p className="muted">It can take a minute. Check your junk folder too.</p>
            <div className="message-actions"><button className="btn" onClick={() => { setMode('signin'); setMsg(''); }} data-action="back-to-sign-in">BACK TO SIGN IN</button></div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
