// Small shared pieces: icons, the circle image, a message page, the error catcher.
import { Component, useEffect, useState } from 'react';
import { imageUrl } from '../lib/images.js';
import Footer from './Footer.jsx';

const P = {
  notice: 'M4 4h16v12H5.2L4 17.2V4zm3 4h10M7 11h7',
  messages: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  bookings: 'M3 5h18v16H3zM16 3v4M8 3v4M3 10h18',
  workouts: 'M6.5 6.5h11M6.5 17.5h11M3 9v6M21 9v6M6.5 4v16M17.5 4v16',
  sc: 'M4 12h2M18 12h2M6 8v8M18 8v8M8 10v4M16 10v4M8 12h8',
  progress: 'M3 20h18M6 16l4-5 3 3 5-7',
  challenge: 'M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4zM5 6H3a3 3 0 0 0 3 3M19 6h2a3 3 0 0 1-3 3',
  details: 'M4 6h16M4 12h16M4 18h10',
  menu: 'M4 7h16M4 12h16M4 17h16',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  back: 'M15 18l-6-6 6-6',
};

// The nav bar + pop-up icons: the EXACT ones Team 365 and The Complete Player use (Lucide line icons, lucide-static
// 0.454.0, ISC licence), copied from Team 365's NAV_ITEMS / AQ_ICONS as data (Sam, 30 Nov). Same size + stroke too.
const DUMBBELL = [['path', { d: 'M14.4 14.4 9.6 9.6' }], ['path', { d: 'M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z' }], ['path', { d: 'm21.5 21.5-1.4-1.4' }], ['path', { d: 'M3.9 3.9 2.5 2.5' }], ['path', { d: 'M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z' }]];
const CHART = [['path', { d: 'M3 3v16a2 2 0 0 0 2 2h16' }], ['path', { d: 'm19 9-5 5-4-4-3 3' }]];
const NAV_ICONS = {
  notice: [['path', { d: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' }], ['path', { d: 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],   // house
  messages: [['path', { d: 'M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z' }], ['path', { d: 'm21.854 2.147-10.94 10.939' }]],   // send
  bookings: [['path', { d: 'M8 2v4' }], ['path', { d: 'M16 2v4' }], ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2' }], ['path', { d: 'M3 10h18' }], ['path', { d: 'M8 14h.01' }], ['path', { d: 'M12 14h.01' }], ['path', { d: 'M16 14h.01' }], ['path', { d: 'M8 18h.01' }], ['path', { d: 'M12 18h.01' }], ['path', { d: 'M16 18h.01' }]],   // calendar-days
  workouts: [['path', { d: 'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2' }]],   // activity
  challenge: [['circle', { cx: '12', cy: '12', r: '10' }], ['circle', { cx: '12', cy: '12', r: '6' }], ['circle', { cx: '12', cy: '12', r: '2' }]],   // target
  progress: CHART,   // chart-line
  details: [['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }], ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }], ['path', { d: 'M10 9H8' }], ['path', { d: 'M16 13H8' }], ['path', { d: 'M16 17H8' }]],   // file-text (Team 365 has no DETAILS icon)
  // pop-up rows (Team 365's bk_ / wk_ icons)
  'my-bookings': [['path', { d: 'M8 2v4' }], ['path', { d: 'M16 2v4' }], ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2' }], ['path', { d: 'M3 10h18' }], ['path', { d: 'm9 16 2 2 4-4' }]],   // calendar-check
  classes: [['circle', { cx: '12', cy: '12', r: '10' }], ['polyline', { points: '12 6 12 12 16 14' }]],   // clock
  wellness: [['path', { d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' }]],   // heart
  'personal-workouts': [['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }], ['circle', { cx: '12', cy: '7', r: '4' }]],   // user
  sc: DUMBBELL,
};
export function NavIcon({ id, size = 19 }) {
  const it = NAV_ICONS[id];
  if (!it) return null;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-nav-icon={id}>
      {it.map(([Tag, a], i) => <Tag key={i} {...a} />)}
    </svg>
  );
}
export function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] || P.details} /></svg>
  );
}

// A round image (a person's photo or the studio's logo). No image → initials on the studio colour.
export function Circle({ path, name, size = 44, attr }) {
  const [url, setUrl] = useState('');
  useEffect(() => { let live = true; setUrl(''); if (path) imageUrl(path).then((u) => { if (live) setUrl(u); }); return () => { live = false; }; }, [path]);
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
  return (
    <span className="circle" data-circle={attr || '1'} data-has-image={url ? '1' : '0'} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {url ? <img src={url} alt="" /> : initials}
    </span>
  );
}

// A whole-page message (waiting for approval, not in a studio, studio switched off, loading ...).
export function MessagePage({ title, children, attr, actions }) {
  return (
    <div className="page page-centre" data-screen={attr}>
      <main className="message">
        <h1 className="big-title">{title}</h1>
        <div className="message-body">{children}</div>
        {actions && <div className="message-actions">{actions}</div>}
      </main>
      <Footer />
    </div>
  );
}

// If any screen crashes, show a message instead of a blank page (and keep the rest of the app alive).
export class ErrorCatcher extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.error('Screen error:', err); } catch (e) { /* ignore */ } }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="card" data-screen-error="1">
        <b>Something went wrong on this screen.</b>
        <p className="muted">The rest of the app still works. Try again, or come back to it later.</p>
        <button className="btn" onClick={() => this.setState({ err: null })}>TRY AGAIN</button>
      </div>
    );
  }
}
