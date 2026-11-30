// Start-up: who is signed in, which studios they have, and which screen they land on.
//   /register                      → the WEBSITE SIGN-UP (a new studio, paid on Shopify), signed in or not
//   ?join=CODE                     → the JOIN page (a new owner's invite, or a staff/member code), signed in or not
//   a set-password link (?reset=1) → SET YOUR PASSWORD
//   signed out                     → SIGN IN
//   master                         → their saved studio, or the STUDIOS list
//   in one approved studio (on)    → straight in
//   in 2+                          → their saved one, or PICK A STUDIO
//   only locked studios            → SUBSCRIPTION ENDED (the owner can RENEW there)
//   only waiting for approval      → WAITING
//   only in switched-off studios   → STUDIO SWITCHED OFF
//   in no studio                   → NOT IN A STUDIO YET
import { useCallback, useEffect, useState } from 'react';
import { sb, call } from './lib/sb.js';
import { getStudioId, setStudioId, switchStudio } from './lib/studio.js';
import { applyAccent, setFixedAccent } from './lib/theme.js';
import { footerSettings } from './components/Footer.jsx';
import { MessagePage, ErrorCatcher } from './components/bits.jsx';
import SignIn from './screens/SignIn.jsx';
import StudioApp from './screens/StudioApp.jsx';
import MasterStudios from './screens/MasterStudios.jsx';
import Join from './screens/Join.jsx';
import Register from './screens/Register.jsx';
import SetPassword from './screens/SetPassword.jsx';
import { LockedPage } from './screens/Renew.jsx';
import { FALLBACK_ACCENT } from './config.js';

const signOut = async () => { setStudioId(''); try { await sb.auth.signOut(); } catch (e) { /* ignore */ } window.location.replace('/'); };
const SignOutBtn = () => <button className="btn btn-ghost" onClick={signOut} data-action="sign-out">SIGN OUT</button>;

const query = new URLSearchParams(window.location.search);
const JOIN_CODE = (query.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const IS_REGISTER = /^\/register\/?$/i.test(window.location.pathname);

export default function App() {
  const [session, setSession] = useState(undefined);
  const [recovery, setRecovery] = useState(query.get('reset') === '1');
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession((data && data.session) || null)).catch(() => setSession(null));
    const { data } = sb.auth.onAuthStateChange((e, s) => { setSession(s || null); if (e === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { footerSettings().then((c) => applyAccent((c && c.accent) || FALLBACK_ACCENT)); }, []);
  useEffect(() => { document.title = session ? 'theplatform' : 'Sign in'; }, [session]);

  if (IS_REGISTER) return <ErrorCatcher><Register /></ErrorCatcher>;
  if (session === undefined) return <MessagePage title="" attr="loading"><p className="muted">Loading…</p></MessagePage>;
  if (JOIN_CODE) return <ErrorCatcher><Join code={JOIN_CODE} session={session} /></ErrorCatcher>;
  if (recovery && session) return <SetPassword email={session.user.email} onDone={() => { window.history.replaceState(null, '', '/'); setRecovery(false); }} />;
  if (!session) return <SignIn />;
  return <ErrorCatcher><SignedIn userId={session.user.id} email={session.user.email} /></ErrorCatcher>;
}

function SignedIn({ userId, email }) {
  const [boot, setBoot] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setErr('');
    const [prof, adm, mine] = await Promise.all([
      call(sb.from('profiles').select('id,email,name,phone,photo').eq('id', userId).maybeSingle()),
      call(sb.from('platform_admins').select('user_id').eq('user_id', userId)),
      call(sb.rpc('my_studios')),
    ]);
    if (prof.error || adm.error || mine.error) { setErr(prof.error || adm.error || mine.error); return; }
    const isMaster = Array.isArray(adm.data) && adm.data.length > 0;
    let all = [];
    if (isMaster) {
      const r = await call(sb.rpc('master_studios')); if (r.error) { setErr(r.error); return; } all = r.data || [];
      // The master's own colour (empty = follow the studio he's in). Only the master can read this key.
      const ma = await call(sb.from('platform_settings').select('value').eq('key', 'master_accent').maybeSingle());
      setFixedAccent(ma.data && typeof ma.data.value === 'string' ? ma.data.value : '');
    }
    setBoot({ profile: prof.data || { id: userId, email, name: '' }, isMaster, mine: mine.data || [], all });
  }, [userId, email]);
  useEffect(() => { load(); }, [load]);

  if (err) return <MessagePage title="CAN'T LOAD" attr="load-error" actions={<><button className="btn" onClick={load}>TRY AGAIN</button><SignOutBtn /></>}><p>{err}</p></MessagePage>;
  if (!boot) return <MessagePage title="" attr="loading"><p className="muted">Loading…</p></MessagePage>;

  const saved = getStudioId();
  // Studios this person can open now: approved, switched on, and not past their end date (the lock, 0004).
  const approved = boot.mine.filter((m) => m.status === 'approved' && m.studio_active && !m.ended);
  const locked = boot.mine.filter((m) => m.status === 'approved' && m.studio_active && m.ended);

  if (boot.isMaster) {
    const s = boot.all.find((x) => x.studio_id === saved);
    if (s) return <StudioApp boot={boot} studio={{ id: s.studio_id, code: s.code, name: s.name }} onReload={load} signOut={signOut} />;
    if (saved) setStudioId('');
    return <MasterStudios boot={boot} onReload={load} signOut={signOut} />;
  }

  const pick = approved.find((m) => m.studio_id === saved) || (approved.length === 1 ? approved[0] : null);
  if (pick) {
    if (pick.studio_id !== saved) setStudioId(pick.studio_id);
    return <StudioApp boot={boot} studio={{ id: pick.studio_id, code: pick.code, name: pick.name }} onReload={load} signOut={signOut} />;
  }
  if (saved) setStudioId('');
  if (approved.length > 1) {
    return (
      <MessagePage title="PICK A STUDIO" attr="picker" actions={<SignOutBtn />}>
        <div className="list">
          {approved.map((m) => (
            <button key={m.studio_id} className="list-row" onClick={() => switchStudio(m.studio_id)} data-pick-studio={m.code}>
              <b>{m.name}</b><span className="muted">{m.role.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </MessagePage>
    );
  }
  if (locked.length) return <LockedPage locked={locked} signOut={signOut} />;
  const waiting = boot.mine.filter((m) => m.status === 'waiting');
  if (waiting.length) {
    return (
      <MessagePage title="WAITING FOR APPROVAL" attr="waiting" actions={<><button className="btn" onClick={load}>CHECK AGAIN</button><SignOutBtn /></>}>
        <p>You've asked to join <b>{waiting.map((w) => w.name).join(', ')}</b>.</p>
        <p className="muted">The studio's owner needs to approve you. You'll be able to open it as soon as they do.</p>
      </MessagePage>
    );
  }
  if (boot.mine.some((m) => m.status === 'approved' && !m.studio_active)) {
    return (
      <MessagePage title="STUDIO SWITCHED OFF" attr="studio-off" actions={<SignOutBtn />}>
        <p>Your studio is switched off at the moment, so it can't be opened.</p>
        <p className="muted">Nothing has been deleted. It will open again when it's switched back on.</p>
      </MessagePage>
    );
  }
  return (
    <MessagePage title="NOT IN A STUDIO YET" attr="no-studio" actions={<SignOutBtn />}>
      <p>You're signed in as <b>{email}</b>, but you're not in a studio yet.</p>
      <p className="muted">Ask your studio for its join code, then open the join link or enter the code on the sign-in page.</p>
    </MessagePage>
  );
}
