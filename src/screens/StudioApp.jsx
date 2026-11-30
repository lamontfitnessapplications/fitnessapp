// Inside a studio: header (background + circle logo + name), the nav (notice board + the add-ons switched on), the
// MENU pop-up on the right (like Team 365's), and the footer. Everything shows in the studio's own colour.
import { useCallback, useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { setStudioId, switchStudio } from '../lib/studio.js';
import { applyAccent, cleanHex } from '../lib/theme.js';
import { imageUrl } from '../lib/images.js';
import { navSections, findPage } from '../lib/sections.js';
import { footerSettings } from '../components/Footer.jsx';
import Footer from '../components/Footer.jsx';
import { Circle, Icon, NavIcon, MessagePage, ErrorCatcher } from '../components/bits.jsx';
import Profile from './Profile.jsx';
import NoticeBoard from './NoticeBoard.jsx';
import Messages from './Messages.jsx';
import PageGuide from '../components/PageGuide.jsx';
import StudioLook, { bgY } from './StudioLook.jsx';
import MasterStudios from './MasterStudios.jsx';
import People from './People.jsx';
import { RenewPanel } from './Renew.jsx';
import { day } from '../lib/money.js';
import { FALLBACK_ACCENT } from '../config.js';

export default function StudioApp({ boot, studio, onReload, signOut }) {
  const [st, setSt] = useState(null);      // { role, settings, addons }
  const [err, setErr] = useState('');
  const [view, setView] = useState('home'); // home | profile | look | master | people | renew
  const [section, setSection] = useState('notice');
  const [menu, setMenu] = useState(false);
  const [navPop, setNavPop] = useState(null);   // { id, left }: the BOOKINGS / WORKOUTS pop-up
  const [bgUrl, setBgUrl] = useState('');
  const [profile, setProfile] = useState(boot.profile);
  const [refused, setRefused] = useState(false);
  const [access, setAccess] = useState(null);   // the owner's end date / RENEW (studio_access, 0004)
  const [counts, setCounts] = useState({ waiting: 0, forms: 0 });
  const [unseen, setUnseen] = useState(0);      // NEW NOTICE: notices by someone else you haven't seen yet
  const [unread, setUnread] = useState(0);      // NEW MESSAGE: unread messages in this studio (Messages add-on)

  const load = useCallback(async () => {
    setErr('');
    const [here, settings, addons, defaults] = await Promise.all([
      call(sb.rpc('current_studio_id')),
      call(sb.from('studio_settings').select('key,value')),
      call(sb.from('studio_addons').select('addon,enabled')),
      footerSettings(),
    ]);
    if (here.error || settings.error || addons.error) { setErr(here.error || settings.error || addons.error); return; }
    // No longer allowed in (switched off, locked, removed): say so, never restart by itself (that could loop).
    if (here.data !== studio.id) { setStudioId(''); setRefused(true); return; }
    let role = 'master';
    if (!boot.isMaster) { const r = await call(sb.rpc('my_role_here')); role = r.data || ''; }
    const s = {}; (settings.data || []).forEach((r) => { s[r.key] = r.value; });
    const a = {}; (addons.data || []).forEach((r) => { a[r.addon] = !!r.enabled; });
    const defaultAccent = cleanHex(defaults && defaults.accent) || FALLBACK_ACCENT;
    applyAccent(cleanHex(s.accent_color) || defaultAccent);   // the master's own fixed colour wins inside (theme.js)
    setSt({ role, settings: s, addons: a, defaultAccent });
    if (role === 'owner') { const acc = await call(sb.rpc('studio_access', { p_studio: studio.id })); setAccess(acc.data || null); }
    if (role === 'owner' || role === 'staff' || role === 'master') {
      try {
        const w = await sb.from('join_requests').select('id', { count: 'exact', head: true }).eq('status', 'waiting');
        const f = boot.isMaster ? await sb.from('studio_signups').select('id', { count: 'exact', head: true }).eq('status', 'submitted') : {};
        setCounts({ waiting: w.count || 0, forms: f.count || 0 });
      } catch (e) { /* the red counts are only a nicety */ }
    }
  }, [studio.id, boot.isMaster]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { document.title = studio.name; }, [studio.name]);
  // NEW NOTICE (Team 365's): a notice (not a reply) by someone else in the last 30 days that you haven't seen.
  const checkUnseen = useCallback(async () => {
    const me = boot.profile && boot.profile.id;
    if (!me) return;
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const n = await call(sb.from('notices').select('id').is('reply_to', null).is('reply_to_poll', null).neq('author_id', me).gte('created_at', since).limit(200));
    const ids = (n.data || []).map((x) => x.id);
    if (!ids.length) { setUnseen(0); return; }
    const v = await call(sb.from('notice_views').select('notice_id').eq('user_id', me).in('notice_id', ids));
    const seen = new Set((v.data || []).map((x) => x.notice_id));
    setUnseen(ids.filter((id) => !seen.has(id)).length);
  }, [boot.profile]);
  useEffect(() => {
    if (!st) return undefined;
    checkUnseen();
    const t = setInterval(() => { if (!document.hidden) checkUnseen(); }, 60000);
    return () => clearInterval(t);
  }, [st, checkUnseen]);
  // NEW MESSAGE (Team 365's): the unread count from msg_summary, every 30 s (only with the Messages add-on).
  const checkUnread = useCallback(async () => {
    const r = await call(sb.rpc('msg_summary'));
    if (r.error || !Array.isArray(r.data)) return;
    setUnread(r.data.reduce((n, x) => n + (Number(x.unread) || 0), 0));
  }, []);
  useEffect(() => {
    if (!st || !st.addons.messages) { setUnread(0); return undefined; }
    checkUnread();
    const t = setInterval(() => { if (!document.hidden) checkUnread(); }, 30000);
    return () => clearInterval(t);
  }, [st, checkUnread]);
  // Sam, 30 Nov: with PROFILE, PEOPLE, MASTER, STUDIO LOOK (any panel) open, a click OUTSIDE it closes it (back to the
  // studio home). Where the press STARTED decides it, so a button that changes the panel as you click it never counts
  // as "outside". The header, MENU, the banner and the bottom bar don't close it.
  useEffect(() => {
    if (view === 'home') return undefined;
    const KEEP = '.card, .studio-header, .menu-pop, .menu-scrim, .renew-banner, .bottom-dock, .nav-pop, .app-footer';
    let downOutside = false;
    const down = (e) => { const t = e.target; downOutside = !!(t && t.closest && document.body.contains(t) && !t.closest(KEEP)); };
    const click = (e) => {
      const t = e.target;
      if (downOutside && t && t.closest && document.body.contains(t) && !t.closest(KEEP)) { setMenu(false); setView('home'); }
      downOutside = false;
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('click', click, true);
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('click', click, true); };
  }, [view]);
  useEffect(() => {
    let live = true; setBgUrl('');
    const p = st && st.settings.background;
    if (p) imageUrl(p).then((u) => { if (live) setBgUrl(u); });
    return () => { live = false; };
  }, [st && st.settings.background]); // eslint-disable-line react-hooks/exhaustive-deps

  if (refused) return <MessagePage title="CAN'T OPEN THIS STUDIO" attr="studio-refused" actions={<><button className="btn" onClick={() => window.location.replace('/')} data-action="start-again">START AGAIN</button><button className="btn btn-ghost" onClick={signOut}>SIGN OUT</button></>}>
    <p><b>{studio.name}</b> can't be opened right now.</p><p className="muted">It may have been switched off or reached the end of its subscription. Nothing has been deleted.</p></MessagePage>;
  if (err) return <MessagePage title="CAN'T LOAD" attr="load-error" actions={<><button className="btn" onClick={load}>TRY AGAIN</button><button className="btn btn-ghost" onClick={signOut}>SIGN OUT</button></>}><p>{err}</p></MessagePage>;
  if (!st) return <MessagePage title="" attr="loading"><p className="muted">Loading…</p></MessagePage>;

  const isOwner = st.role === 'owner' || st.role === 'master';
  const isStaff = isOwner || st.role === 'staff';
  const showBanner = st.role === 'owner' && access && access.renew_open && !access.ended;   // OWNER only (Sam)
  const others = boot.mine.filter((m) => m.status === 'approved' && m.studio_active && !m.ended && m.studio_id !== studio.id);
  const canSwitch = boot.isMaster || others.length > 0;
  const sections = navSections(st.addons);
  const { tab, page } = findPage(sections, section);
  const cur = page;
  // A tab with a pop-up opens it (above the tab); tapping it again closes it. Other tabs go straight there.
  const tapTab = (x, e) => {
    if (!x.menu) { setNavPop(null); setSection(x.id); return; }
    if (navPop && navPop.id === x.id) { setNavPop(null); return; }
    const b = e.currentTarget.getBoundingClientRect();
    const w = 240, left = Math.max(8, Math.min(window.innerWidth - w - 8, b.left + b.width / 2 - w / 2));
    setNavPop({ id: x.id, left });
  };
  const go = (v) => { setMenu(false); setNavPop(null); setView(v); };
  const roleLabel = { master: 'MASTER', owner: 'OWNER', staff: 'STAFF', member: 'MEMBER' }[st.role] || '';

  return (
    <div className="page" data-screen="studio" data-studio={studio.code} data-role={st.role}>
      <header className="studio-header" data-header="1" data-has-background={bgUrl ? '1' : '0'}
        style={bgUrl ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.25), rgba(0,0,0,.85)), url("${bgUrl}")`, backgroundPosition: `center ${bgY(st.settings.background_y)}%` } : undefined}>
        <div className="studio-header-row">
          <Circle path={st.settings.logo} name={studio.name} size={52} attr="studio-logo" />
          <div className="studio-title">
            <div className="studio-name" data-studio-name="1">{studio.name}</div>
            <div className="studio-role" data-role-label="1">{roleLabel}{boot.isMaster ? ' · ' + studio.code : ''}</div>
          </div>
          <button className="menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} data-action="menu">
            <Icon name="menu" size={22} /><span>MENU</span>
          </button>
        </div>
      </header>

      {menu && (
        <>
          <div className="menu-scrim" onClick={() => setMenu(false)} data-menu-scrim="1" />
          <nav className="menu-pop" data-menu="1">
            <button onClick={() => go('profile')} data-menu-item="profile"><Circle path={profile.photo} name={profile.name || profile.email} size={26} attr="menu-photo" /> PROFILE</button>
            {isStaff && <button onClick={() => go('people')} data-menu-item="people">PEOPLE{counts.waiting ? <i className="count" data-count="people">{counts.waiting}</i> : null}</button>}
            {isOwner && <button onClick={() => go('look')} data-menu-item="look">STUDIO LOOK</button>}
            {canSwitch && !boot.isMaster && others.map((o) => (
              <button key={o.studio_id} onClick={() => switchStudio(o.studio_id)} data-menu-item="switch" data-switch-to={o.code}>SWITCH TO {o.name}</button>
            ))}
            {boot.isMaster && <button onClick={() => go('master')} data-menu-item="master">MASTER{counts.forms ? <i className="count" data-count="master">{counts.forms}</i> : null}</button>}
            <button onClick={signOut} data-menu-item="sign-out">SIGN OUT</button>
          </nav>
        </>
      )}

      {showBanner && view === 'home' && (
        <div className="renew-banner" data-renew-banner="1">
          <span>Your subscription ends on <b>{day(access.end_date)}</b> ({access.days_left === 0 ? 'today' : access.days_left + (access.days_left === 1 ? ' day' : ' days') + ' left'}).</span>
          <button className="btn btn-small" onClick={() => setView('renew')} data-action="renew">RENEW</button>
        </div>
      )}

      <main className="studio-main">
        <ErrorCatcher>
          {view === 'renew' && st.role === 'owner' && <RenewPanel studio={studio} onBack={() => setView('home')} />}
          {view === 'people' && isStaff && <People studio={studio} role={st.role} onBack={() => setView('home')} onChanged={load} />}
          {view === 'home' && cur.id === 'notice' && (
            <NoticeBoard studio={studio} me={boot.profile && boot.profile.id} role={st.role} onUnseenChange={checkUnseen} />
          )}
          {view === 'home' && cur.id === 'messages' && (
            <Messages studio={studio} logo={st.settings.logo} me={boot.profile && boot.profile.id} role={st.role} onChanged={checkUnread} />
          )}
          {view === 'home' && cur.id !== 'notice' && cur.id !== 'messages' && (
            <section className="card coming-soon" data-section={cur.id} data-coming-soon="1">
              <div className="coming-tag">COMING SOON</div>
              <h2 className="section-title">{cur.label}</h2>
              <p className="muted">This part of {studio.name} is being built and will appear here.</p>
            </section>
          )}
          {view === 'profile' && <Profile profile={profile} onBack={() => setView('home')} onSaved={(p) => setProfile(p)} />}
          {view === 'look' && isOwner && <StudioLook studio={studio} settings={st.settings} onBack={() => setView('home')} onSaved={load} />}
          {view === 'master' && boot.isMaster && <MasterStudios boot={boot} embedded currentId={studio.id} followAccent={cleanHex(st.settings.accent_color) || st.defaultAccent} onBack={() => setView('home')} onReload={onReload} signOut={signOut} />}
        </ErrorCatcher>
      </main>

      {view === 'home' ? (
        // Sam, 30 Nov (like Team 365): the POWERED BY footer sits just above the nav bar; both stay at the bottom.
        <>
          {navPop && (
            <>
              <div className="menu-scrim nav-scrim" onClick={() => setNavPop(null)} data-nav-scrim="1" />
              <div className="nav-pop" style={{ left: navPop.left }} data-nav-pop={navPop.id}>
                <div className="nav-pop-hdr">{(sections.find((t) => t.id === navPop.id) || {}).label}</div>
                {(sections.find((t) => t.id === navPop.id) || { menu: [] }).menu.map((m) => (
                  <button key={m.id} className={m.id === page.id ? 'on' : ''} onClick={() => { setSection(m.id); setNavPop(null); }} data-nav-choice={m.id}>
                    <NavIcon id={m.id} /><span>{m.label}</span>{!m.built && <em>SOON</em>}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="bottom-dock" data-bottom-dock="1">
          <Footer left={cur.built ? <PageGuide page={cur.id} isMaster={boot.isMaster} /> : null} />
          <nav className="nav-bar" data-nav="1">
            {sections.map((x) => (
              <button key={x.id} className={'nav-item' + (x.id === tab.id ? ' on' : '') + (x.built ? '' : ' soon')}
                onClick={(e) => tapTab(x, e)} data-nav-item={x.id} data-built={x.built ? '1' : '0'} data-has-menu={x.menu ? '1' : '0'}
                aria-current={x.id === tab.id} aria-expanded={x.menu ? !!(navPop && navPop.id === x.id) : undefined}>
                <NavIcon id={x.icon} />{x.id === 'notice' && unseen > 0 && tab.id !== 'notice'
                  ? <span className="nb-new" data-new-notice="1">NEW NOTICE</span>
                  : x.id === 'messages' && unread > 0 && tab.id !== 'messages'
                    ? <span className="nb-new" data-new-message="1">NEW MESSAGE</span> : <span>{x.label}</span>}{!x.built && <em>SOON</em>}
              </button>
            ))}
          </nav>
          </div>
        </>
      ) : <Footer />}
    </div>
  );
}
