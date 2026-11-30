// SET YOUR PASSWORD: opened from the email link (a new login, or FORGOT PASSWORD). Supabase signs them in from the
// link; they choose a password here, then carry on into the app.
import { useState } from 'react';
import { sb } from '../lib/sb.js';
import Footer from '../components/Footer.jsx';

export default function SetPassword({ email, onDone }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function save(e) {
    e.preventDefault();
    if (a.length < 8) { setMsg('Use at least 8 characters.'); return; }
    if (a !== b) { setMsg('The two passwords don’t match.'); return; }
    setBusy(true); setMsg('');
    try {
      const { error } = await sb.auth.updateUser({ password: a });
      if (error) { setMsg(/same/i.test(error.message) ? 'That’s your current password. Choose a new one.' : error.message); setBusy(false); return; }
      onDone();
    } catch (err) { setMsg('No connection. Check your internet and try again.'); setBusy(false); }
  }

  return (
    <div className="page page-centre" data-screen="set-password">
      <main className="signin">
        <h1 className="big-title">SET YOUR PASSWORD</h1>
        <p className="muted centre">For <b>{email}</b></p>
        <form onSubmit={save} className="form" noValidate>
          <label className="field"><span>NEW PASSWORD</span>
            <input type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} data-input="new-password" /></label>
          <label className="field"><span>TYPE IT AGAIN</span>
            <input type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} data-input="new-password-2" /></label>
          {msg && <p className="form-msg" role="alert" data-set-password-msg="1">{msg}</p>}
          <button className="btn btn-wide" type="submit" disabled={busy} data-action="save-password">{busy ? 'SAVING…' : 'SAVE AND CONTINUE'}</button>
        </form>
      </main>
      <Footer />
    </div>
  );
}
