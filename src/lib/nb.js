// Notice board helpers (Step 4, copied in spirit from Team 365's notice board): the five faces, short times,
// text → safe pieces (links + @names), and the "seen" watcher.

export const FACES = [
  { k: 'heart', e: '❤️', label: 'Love' },
  { k: 'like', e: '👍', label: 'Like' },
  { k: 'laugh', e: '😂', label: 'Haha' },
  { k: 'wow', e: '😮', label: 'Wow' },
  { k: 'angry', e: '😠', label: 'Angry' },
];
export const faceOf = (k) => (FACES.find((f) => f.k === k) || FACES[0]).e;
export const POST_MAX = 300;      // the share box's limit (Team 365's); the database allows up to 2000
export const IS_DESK = (() => { try { return window.matchMedia('(hover:hover) and (pointer:fine)').matches; } catch (e) { return false; } })();

// "now", "5m", "3h", "2d", then "12 Nov" (with the year when it isn't this year).
export function ago(ts) {
  const t = new Date(ts).getTime();
  if (!isFinite(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  if (s < 7 * 86400) return Math.floor(s / 86400) + 'd';
  const d = new Date(t), now = new Date();
  try { return d.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }); } catch (e) { return ''; }
}

// Text → pieces: plain text, web addresses (links; a trailing full stop/comma/bracket is left out) and @names.
// Always rendered as TEXT by React, never as page code.
const URL_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;
export function pieces(text) {
  const out = [];
  String(text || '').split(URL_RE).forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 1) {
      let url = part, tail = '';
      while (/[.,!?;:)\]]$/.test(url)) { tail = url.slice(-1) + tail; url = url.slice(0, -1); }
      out.push({ t: 'link', v: url, href: /^https?:/i.test(url) ? url : 'https://' + url });
      if (tail) out.push({ t: 'text', v: tail });
    } else {
      part.split(/(@[A-Za-z][\w'-]*)/g).forEach((p, j) => { if (p) out.push({ t: j % 2 === 1 ? 'at' : 'text', v: p }); });
    }
  });
  return out;
}

// Reactions for one item: { counts: {kind: n}, mine: kind|null, total }
export function tally(rows, me) {
  const counts = {}; let mine = null;
  (rows || []).forEach((r) => { counts[r.kind] = (counts[r.kind] || 0) + 1; if (r.user_id === me) mine = r.kind; });
  return { counts, mine, total: (rows || []).length };
}

// SEEN watcher (Team 365's rule): an item counts as seen once half of it, or 120px of a long one, has been on screen.
// Calls onSeen(kind, id) once per item. Returns { watch(el, kind, id), stop() }.
export function seenWatcher(onSeen) {
  const done = new Set();
  if (typeof IntersectionObserver === 'undefined') return { watch: () => {}, stop: () => {} };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      const el = en.target, key = el.getAttribute('data-seen-kind') + ':' + el.getAttribute('data-seen-id');
      if (done.has(key) || !en.isIntersecting) return;
      const h = en.boundingClientRect.height || 1;
      if (en.intersectionRatio >= 0.5 || en.intersectionRect.height >= 120 || en.intersectionRect.height / h >= 0.5) {
        done.add(key); io.unobserve(el); onSeen(el.getAttribute('data-seen-kind'), el.getAttribute('data-seen-id'));
      }
    });
  }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
  return {
    watch(el, kind, id) { if (!el || done.has(kind + ':' + id)) return; el.setAttribute('data-seen-kind', kind); el.setAttribute('data-seen-id', id); io.observe(el); },
    stop() { io.disconnect(); },
  };
}

// The pressed-and-held gesture (about half a second). Skips presses that start on a control.
const HOLD_SKIP = 'a,button,textarea,input,select,label,.nb-pick,.nb-reply-box,.nb-edit-box';
export function holdHandlers(onHold) {
  let timer = null, sx = 0, sy = 0;
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  return {
    onPointerDown: (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest(HOLD_SKIP)) return;
      sx = e.clientX; sy = e.clientY; clear();
      timer = setTimeout(() => { timer = null; onHold(); }, 500);
    },
    onPointerMove: (e) => { if (timer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) clear(); },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onContextMenu: (e) => { if (e.target && e.target.closest && e.target.closest(HOLD_SKIP)) return; e.preventDefault(); },
  };
}
