// STEP 4: THE NOTICE BOARD (0009). Copied from Team 365's notice board (read-only reference), per studio:
//   * one feed: pinned first (the one pinned last on top), then notices + polls together, newest first
//   * share box: one grey line, 🎤 + POST, up to 300 characters; on a computer Enter posts (Shift+Enter = new line)
//   * each notice: photo, NAME (no role label, Sam 30 Nov), time, text (links + @names), one row: ♥ faces, replies,
//     Reply, Edit (your own), then Edited + SEEN (photos, tap for names) on the right
//   * TAP the heart = ♥; HOLD it = pick ♥ 👍 😂 😮 😠; HOLD a notice = the picker + REPLY · COPY · EDIT · DELETE · 📌
//   * replies under the card (reactions too); edit your own; delete your own (owner/staff: any)
//   * SEEN: half the card (or 120px of a long one) on screen = seen; never your own
//   * polls + the POLL LIBRARY (screens/nb/)
// Everything the database must enforce, it does (0009): this screen only asks.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { Circle } from '../components/bits.jsx';
import { FACES, faceOf, POST_MAX, IS_DESK, ago, pieces, tally, seenWatcher, holdHandlers } from '../lib/nb.js';
import PollCard from './nb/PollCard.jsx';
import PollLibrary, { ClipIcon } from './nb/PollLibrary.jsx';

const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
const byPin = (a, b) => {
  if (a.pinned_at && b.pinned_at) return new Date(b.pinned_at) - new Date(a.pinned_at);
  if (a.pinned_at) return -1; if (b.pinned_at) return 1;
  return new Date(b.created_at) - new Date(a.created_at);
};

export function Text({ text }) {
  return pieces(text).map((p, i) => (p.t === 'link'
    ? <a key={i} className="nb-link" href={p.href} target="_blank" rel="noopener noreferrer">{p.v}</a>
    : p.t === 'at' ? <span key={i} className="nb-at">{p.v}</span> : <span key={i}>{p.v}</span>));
}

// The 🎤: speak instead of type, where the phone/browser allows it.
export function Mic({ onText, attr }) {
  const [on, setOn] = useState(false);
  const rec = useRef(null);
  if (!SR) return null;
  function toggle() {
    if (on && rec.current) { try { rec.current.stop(); } catch (e) { /* already stopped */ } return; }
    try {
      const r = new SR(); rec.current = r; r.lang = 'en-NZ'; r.interimResults = false; r.continuous = false;
      r.onresult = (e) => { const t = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim(); if (t) onText(t); };
      r.onend = () => setOn(false); r.onerror = () => setOn(false);
      r.start(); setOn(true);
    } catch (e) { setOn(false); }
  }
  return (
    <button type="button" className={'nb-mic' + (on ? ' on' : '')} onClick={toggle} aria-label={on ? 'Stop listening' : 'Speak instead of typing'} data-action={'mic-' + attr}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="22" />
      </svg>
    </button>
  );
}

// One-line grey box: the share box and the reply box (Team 365's).
function OneLine({ value, onChange, onSend, placeholder, busy, sendLabel, onCancel, attr, autoFocus }) {
  const ta = useRef(null);
  useEffect(() => { if (autoFocus && ta.current) ta.current.focus(); }, [autoFocus]);
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = '24px'; el.style.height = Math.min(160, el.scrollHeight) + 'px'; }, [value]);
  return (
    <div className={'nb-compose' + (onCancel ? ' nb-reply-box' : '')} data-compose={attr}>
      <div className="nb-row">
        {onCancel && <button type="button" className="nb-cancel" onClick={onCancel} data-action={'cancel-' + attr}>Cancel</button>}
        <textarea ref={ta} className="nb-ta" rows={1} value={value} maxLength={POST_MAX} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)} data-input={attr}
          onKeyDown={(e) => { if (IS_DESK && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (value.trim() && !busy) onSend(); } }} />
        <Mic attr={attr} onText={(t) => onChange((value ? value.replace(/\s+$/, '') + ' ' : '') + t)} />
        <button type="button" className="nb-send" disabled={busy || !value.trim()} onClick={onSend} data-action={'send-' + attr}>{busy ? '…' : sendLabel}</button>
      </div>
    </div>
  );
}

// SEEN + the small photos of who has seen it (oldest first); tap for names.
export function Seen({ id, viewers, person, open, onToggle }) {
  if (!viewers || !viewers.length) return null;
  const MAX = 8, shown = viewers.slice(0, MAX), more = viewers.length - shown.length;
  return (
    <div className="nb-seen" data-seen={id}>
      <button type="button" className="nb-seen-btn" onClick={onToggle} aria-expanded={!!open} aria-label={'Seen by ' + viewers.length} data-seen-toggle={id}>
        <span className="nb-seen-lbl">SEEN</span>
        <span className="nb-seen-faces">{shown.map((v, i) => <span key={v.user_id} className="nb-seen-av" style={{ zIndex: MAX - i }}><Circle path={person(v.user_id).photo} name={person(v.user_id).name} size={18} attr="seen" /></span>)}</span>
        {more > 0 && <span className="nb-seen-more">+{more}</span>}
      </button>
      {open && <div className="nb-seen-names" data-seen-names={id}>Seen by {viewers.map((v) => person(v.user_id).name).join(', ')}</div>}
    </div>
  );
}

// The heart + each face's count. TAP = ♥ (tap again to remove). HOLD = the picker.
export function Hearts({ t, onReact, onPick, attr }) {
  const hold = useRef(null);
  const start = (e) => { const el = e.currentTarget; hold.current = setTimeout(() => { hold.current = 'held'; onPick(el.getBoundingClientRect()); }, 500); };
  const end = () => { if (hold.current && hold.current !== 'held') clearTimeout(hold.current); };
  const click = () => { if (hold.current === 'held') { hold.current = null; return; } hold.current = null; onReact('heart'); };
  const kinds = FACES.filter((f) => t.counts[f.k]);
  return (
    <button type="button" className={'nb-heart' + (t.mine ? ' mine' : '')} onPointerDown={start} onPointerUp={end} onPointerLeave={end} onPointerCancel={end}
      onClick={click} onContextMenu={(e) => e.preventDefault()} aria-label={t.mine ? 'Your reaction: ' + t.mine + '. Tap to change.' : 'React'} data-react={attr} data-mine={t.mine || ''}>
      {kinds.length === 0
        ? <span className="nb-heart-empty">{'♡'}</span>
        : kinds.map((f) => <span key={f.k} className={'nb-face' + (t.mine === f.k ? ' mine' : '')}><span className="nb-face-e">{f.e}</span><span className="nb-face-n">{t.counts[f.k]}</span></span>)}
    </button>
  );
}

// The five faces, floating just above the heart.
export function Picker({ rect, mine, onPick, onClose }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    const away = (e) => { if (!e.target.closest || !e.target.closest('.nb-pick, .nb-sheet')) onClose(); };
    const t = setTimeout(() => { document.addEventListener('pointerdown', away, true); }, 0);
    document.addEventListener('keydown', k); window.addEventListener('scroll', onClose, true);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', k); window.removeEventListener('scroll', onClose, true); };
  }, [onClose]);
  const w = 248, left = Math.max(8, Math.min(window.innerWidth - w - 8, rect.left - 6));
  const top = rect.top - 58 < 8 ? rect.bottom + 8 : rect.top - 58;
  return (
    <div className="nb-pick" style={{ left, top }} role="menu" data-picker="1">
      {FACES.map((f) => <button key={f.k} type="button" className={'nb-pick-opt' + (mine === f.k ? ' on' : '')} onClick={() => onPick(f.k)} aria-label={f.label} data-pick={f.k}>{f.e}</button>)}
    </div>
  );
}

// The sheet from the bottom when you hold a notice / poll: REPLY · COPY · EDIT · DELETE · 📌
export function Sheet({ rows, onClose }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="nb-sheet-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-sheet-back="1">
      <div className="nb-sheet" role="menu" data-sheet="1">
        {rows.map((r) => <button key={r.k} type="button" className={'nb-sheet-row' + (r.bad ? ' bad' : '')} onClick={() => { onClose(); r.go(); }} data-sheet-row={r.k}>{r.label}</button>)}
      </div>
    </div>
  );
}

export default function NoticeBoard({ studio, me, role, onUnseenChange }) {
  const staff = role === 'owner' || role === 'staff' || role === 'master';
  const [d, setD] = useState(null);           // everything loaded
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState(null);   // { kind: 'notice'|'poll', id, text }
  const [edit, setEdit] = useState(null);     // { id, text }
  const [picker, setPicker] = useState(null); // { kind, id, rect }
  const [sheet, setSheet] = useState(null);   // rows
  const [seenOpen, setSeenOpen] = useState({});
  const [lib, setLib] = useState(false);
  const [toast, setToast] = useState('');
  const toastT = useRef(null);
  const say = (m) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 2600); };

  const load = useCallback(async () => {
    const [n, p, ppl, can] = await Promise.all([
      call(sb.from('notices').select('id,author_id,body,reply_to,reply_to_poll,pinned_at,edited_at,created_at').order('created_at', { ascending: false }).limit(300)),
      call(sb.from('polls').select('id,author_id,title,question,options,closes_at,closed,show_responses,pinned_at,template_id,created_at').order('created_at', { ascending: false }).limit(100)),
      call(sb.rpc('studio_people')),
      call(sb.rpc('members_can_poll')),
    ]);
    if (n.error || p.error) { setErr(n.error || p.error); return; }
    const nIds = (n.data || []).map((x) => x.id), pIds = (p.data || []).map((x) => x.id);
    const none = ['00000000-0000-0000-0000-000000000000'];
    const [nr, nv, pr, pv, pa] = await Promise.all([
      call(sb.from('notice_reactions').select('notice_id,user_id,kind').in('notice_id', nIds.length ? nIds : none)),
      call(sb.from('notice_views').select('notice_id,user_id,seen_at').in('notice_id', nIds.length ? nIds : none).order('seen_at')),
      call(sb.from('poll_reactions').select('poll_id,user_id,kind').in('poll_id', pIds.length ? pIds : none)),
      call(sb.from('poll_views').select('poll_id,user_id,seen_at').in('poll_id', pIds.length ? pIds : none).order('seen_at')),
      call(sb.from('poll_responses').select('poll_id,user_id,answer,updated_at').in('poll_id', pIds.length ? pIds : none)),
    ]);
    const group = (rows, key) => { const m = {}; (rows || []).forEach((r) => { (m[r[key]] = m[r[key]] || []).push(r); }); return m; };
    const people = {}; (ppl.data || []).forEach((x) => { people[x.id] = x; });
    setErr('');
    setD({ notices: n.data || [], polls: p.data || [], people, canPoll: can.data !== false,
      nReacts: group(nr.data, 'notice_id'), nViews: group(nv.data, 'notice_id'),
      pReacts: group(pr.data, 'poll_id'), pViews: group(pv.data, 'poll_id'), pAnswers: group(pa.data, 'poll_id') });
  }, []);
  useEffect(() => { load(); }, [load]);
  // keep it fresh: every 30 s while the page is showing, and when you come back to it
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) load(); }, 30000);
    const v = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [load]);

  // SEEN: batch what scrolled past, then tell the database (never your own)
  const queue = useRef({ notice: new Set(), poll: new Set() });
  const flushT = useRef(null);
  const flush = useCallback(async () => {
    const ns = [...queue.current.notice], ps = [...queue.current.poll];
    queue.current = { notice: new Set(), poll: new Set() };
    if (ns.length) await call(sb.rpc('notice_mark_seen', { p_ids: ns }));
    if (ps.length) await call(sb.rpc('poll_mark_seen', { p_ids: ps }));
    if (ns.length || ps.length) { if (onUnseenChange) onUnseenChange(); }
  }, [onUnseenChange]);
  const watcher = useMemo(() => seenWatcher((kind, id) => { queue.current[kind].add(id); clearTimeout(flushT.current); flushT.current = setTimeout(flush, 1200); }), [flush]);
  useEffect(() => () => { watcher.stop(); clearTimeout(flushT.current); flush(); }, [watcher, flush]);

  // a reply box open: a tap away closes it only while nothing is typed (Team 365's rule)
  useEffect(() => {
    if (!reply) return undefined;
    const away = (e) => { if (reply.text.trim()) return; if (!e.target.closest || !e.target.closest('.nb-reply-box, [data-action^="reply-"], .nb-sheet')) setReply(null); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [reply]);

  if (err) return <section className="card nb-card-msg"><p className="form-msg">{err}</p><button className="btn" onClick={load}>TRY AGAIN</button></section>;
  if (!d) return <section className="card nb-card-msg"><p className="muted">Loading the notice board…</p></section>;

  const person = (id) => d.people[id] || { name: id === me ? 'You' : 'Someone', photo: null };
  const top = d.notices.filter((n) => !n.reply_to && !n.reply_to_poll);
  const repliesTo = {}, pollReplies = {};
  d.notices.forEach((n) => { if (n.reply_to) (repliesTo[n.reply_to] = repliesTo[n.reply_to] || []).push(n); if (n.reply_to_poll) (pollReplies[n.reply_to_poll] = pollReplies[n.reply_to_poll] || []).push(n); });
  Object.values(repliesTo).concat(Object.values(pollReplies)).forEach((l) => l.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
  const feed = top.map((n) => ({ kind: 'notice', item: n, pinned_at: n.pinned_at, created_at: n.created_at }))
    .concat(d.polls.map((p) => ({ kind: 'poll', item: p, pinned_at: p.pinned_at, created_at: p.created_at }))).sort(byPin);

  async function post() {
    const body = text.trim(); if (!body) return;
    setBusy(true);
    const r = await call(sb.from('notices').insert({ body }).select('id'));
    setBusy(false);
    if (r.error) { say(r.error); return; }
    setText(''); await load();
  }
  async function sendReply() {
    const body = reply.text.trim(); if (!body) return;
    setBusy(true);
    const r = await call(sb.from('notices').insert(reply.kind === 'poll' ? { body, reply_to_poll: reply.id } : { body, reply_to: reply.id }).select('id'));
    setBusy(false);
    if (r.error) { say(r.error); return; }
    setReply(null); await load();
  }
  async function saveEdit() {
    const body = edit.text.trim(); if (!body) return;
    setBusy(true);
    const r = await call(sb.from('notices').update({ body }).eq('id', edit.id).select('id'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not saved'); return; }
    setEdit(null); await load();
  }
  async function del(n) {
    if (!window.confirm(n.reply_to || n.reply_to_poll ? 'Delete this reply?' : 'Delete this notice? Its replies go with it.')) return;
    const r = await call(sb.from('notices').delete().eq('id', n.id).select('id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not deleted'); return; }
    say('Deleted'); await load();
  }
  async function pin(kind, it) {
    const on = !it.pinned_at;
    const r = await call(sb.rpc(kind === 'poll' ? 'poll_pin' : 'notice_pin', { p_id: it.id, p_on: on }));
    if (r.error) { say(r.error); return; }
    say(on ? 'Pinned to the top' : 'Unpinned'); await load();
  }
  async function react(kind, id, k) {
    setPicker(null);
    const r = await call(sb.rpc(kind === 'poll' ? 'poll_react' : 'notice_react', { p_id: id, p_kind: k }));
    if (r.error) { say(r.error); return; }
    await load();
  }
  function copy(body) {
    try { navigator.clipboard.writeText(body).then(() => say('Copied'), () => say('Couldn’t copy')); } catch (e) { say('Couldn’t copy'); }
  }
  function holdRows(kind, it) {
    const rows = [{ k: 'reply', label: 'REPLY', go: () => setReply({ kind, id: it.id, text: '' }) },
      { k: 'copy', label: 'COPY', go: () => copy(kind === 'poll' ? it.title + '\n' + it.question : it.body) }];
    if (kind === 'notice' && it.author_id === me) rows.push({ k: 'edit', label: 'EDIT', go: () => setEdit({ id: it.id, text: it.body }) });
    if (kind === 'notice' && (it.author_id === me || staff)) rows.push({ k: 'delete', label: 'DELETE', bad: true, go: () => del(it) });
    if (staff) rows.push({ k: 'pin', label: it.pinned_at ? '📌 UNPIN' : '📌', go: () => pin(kind, it) });
    return rows;
  }
  const watch = (kind, it) => (el) => { if (el && it.author_id !== me) watcher.watch(el, kind, it.id); };

  // the one row under every card: ♥ faces · replies · Reply · Edit · (middle) · Edited + SEEN
  const faceRow = (kind, it, replies, opts = {}) => {
    const rx = tally((kind === 'poll' ? d.pReacts : d.nReacts)[it.id], me);
    const views = (kind === 'poll' ? d.pViews : d.nViews)[it.id] || [];
    const n = (replies || []).length;
    return (
      <div className={'nb-actions' + (opts.middle ? ' mid' : '')}>
        <div className="nb-left">
          <Hearts t={rx} attr={kind + ':' + it.id} onReact={(k) => react(kind, it.id, k)} onPick={(rect) => setPicker({ kind, id: it.id, rect, mine: rx.mine })} />
          {n > 0 && <span className="nb-reply-n">{n} {n === 1 ? 'reply' : 'replies'}</span>}
          <button type="button" className="nb-txt" onClick={() => setReply({ kind, id: it.id, text: '' })} data-action={'reply-' + it.id}>Reply</button>
          {kind === 'notice' && it.author_id === me && <button type="button" className="nb-txt" onClick={() => setEdit({ id: it.id, text: it.body })} data-action={'edit-' + it.id}>Edit</button>}
        </div>
        {opts.middle && <div className="nb-mid">{opts.middle}</div>}
        <div className="nb-right">
          {it.edited_at && <span className="nb-edited">Edited</span>}
          <Seen id={it.id} viewers={views} person={person} open={!!seenOpen[it.id]} onToggle={() => setSeenOpen((o) => ({ ...o, [it.id]: !o[it.id] }))} />
        </div>
      </div>
    );
  };

  const replyList = (list) => (list || []).map((r) => {
    const rx = tally(d.nReacts[r.id], me);
    const views = d.nViews[r.id] || [];
    return (
      <div key={r.id} className="nb-reply" ref={watch('notice', r)} data-reply={r.id} {...holdHandlers(() => { const el = document.querySelector('[data-react="notice:' + r.id + '"]'); if (el) setPicker({ kind: 'notice', id: r.id, rect: el.getBoundingClientRect(), mine: rx.mine }); })}>
        <div className="nb-reply-author">{person(r.author_id).name} <span className="nb-time">{ago(r.created_at)}</span></div>
        {edit && edit.id === r.id
          ? <EditBox edit={edit} setEdit={setEdit} onSave={saveEdit} busy={busy} />
          : <div className="nb-reply-body"><Text text={r.body} /></div>}
        <div className="nb-reply-foot">
          <Hearts t={rx} attr={'notice:' + r.id} onReact={(k) => react('notice', r.id, k)} onPick={(rect) => setPicker({ kind: 'notice', id: r.id, rect, mine: rx.mine })} />
          <div className="nb-right">
            {r.author_id === me && !(edit && edit.id === r.id) && <button type="button" className="nb-txt sm" onClick={() => setEdit({ id: r.id, text: r.body })} data-action={'edit-' + r.id}>Edit</button>}
            {(r.author_id === me || staff) && <button type="button" className="nb-txt sm del" onClick={() => del(r)} data-action={'delete-' + r.id}>Delete</button>}
            {r.edited_at && <span className="nb-edited">Edited</span>}
            <Seen id={r.id} viewers={views} person={person} open={!!seenOpen[r.id]} onToggle={() => setSeenOpen((o) => ({ ...o, [r.id]: !o[r.id] }))} />
          </div>
        </div>
      </div>
    );
  });

  const replyBox = (kind, id) => reply && reply.kind === kind && reply.id === id && (
    <OneLine attr="reply" autoFocus value={reply.text} onChange={(v) => setReply((o) => ({ ...o, text: v }))} onSend={sendReply} busy={busy}
      placeholder="Write a reply…" sendLabel="REPLY" onCancel={() => setReply(null)} />
  );

  const canWritePoll = staff || d.canPoll;
  return (
    <section className="nb" data-screen="notice-board">
      <div className="nb-hdr">
        <h2 className="nb-title"><span>NOTICE BOARD</span>
          {canWritePoll && <button type="button" className="nb-lib-btn" onClick={() => setLib(true)} aria-label={staff ? 'Poll library' : 'Write a poll'} data-action="poll-library"><ClipIcon size={16} /></button>}
        </h2>
        <OneLine attr="post" value={text} onChange={setText} onSend={post} busy={busy} placeholder="Share something with the team…" sendLabel="POST" />
      </div>
      {feed.length === 0 && <p className="muted nb-empty" data-nb-empty="1">Nothing here yet. Share the first notice.</p>}
      {feed.map(({ kind, item: it }) => kind === 'poll'
        ? (
          <div key={'p' + it.id} className="nb-wrap" data-feed-item="poll">
            <div ref={watch('poll', it)} {...holdHandlers(() => setSheet(holdRows('poll', it)))}>
              <PollCard poll={it} me={me} staff={staff} person={person} people={d.people}
                answers={d.pAnswers[it.id] || []} onChanged={load} say={say}
                faceRow={(middle) => faceRow('poll', it, pollReplies[it.id], { middle })} />
            </div>
            {replyList(pollReplies[it.id])}
            {replyBox('poll', it.id)}
          </div>
        ) : (
          <div key={'n' + it.id} className="nb-wrap" data-feed-item="notice">
            <article className={'nb-post' + (it.pinned_at ? ' pinned' : '')} ref={watch('notice', it)} data-notice={it.id}
              {...holdHandlers(() => { const el = document.querySelector('[data-react="notice:' + it.id + '"]'); if (el) setPicker({ kind: 'notice', id: it.id, rect: el.getBoundingClientRect(), mine: tally(d.nReacts[it.id], me).mine }); setSheet(holdRows('notice', it)); })}>
              {it.pinned_at && <div className="nb-pin-top" data-pinned="1"><span className="nb-pin-e">{'📌'}</span>PINNED</div>}
              <div className="nb-top">
                <div className="nb-author">
                  <Circle path={person(it.author_id).photo} name={person(it.author_id).name} size={30} attr="author" />
                  <span className="nb-name" data-author-name="1">{person(it.author_id).name}</span>
                </div>
                <span className="nb-time">{ago(it.created_at)}</span>
              </div>
              {edit && edit.id === it.id
                ? <EditBox edit={edit} setEdit={setEdit} onSave={saveEdit} busy={busy} />
                : <div className="nb-body" data-notice-body="1"><Text text={it.body} /></div>}
              {faceRow('notice', it, repliesTo[it.id])}
            </article>
            {replyList(repliesTo[it.id])}
            {replyBox('notice', it.id)}
          </div>
        ))}
      {picker && <Picker rect={picker.rect} mine={picker.mine} onClose={() => setPicker(null)} onPick={(k) => react(picker.kind, picker.id, k)} />}
      {sheet && <Sheet rows={sheet} onClose={() => setSheet(null)} />}
      {lib && <PollLibrary staff={staff} canPoll={d.canPoll} onClose={() => setLib(false)} onPublished={() => { setLib(false); say('Poll published ✓'); load(); }} onSwitch={load} say={say} />}
      {toast && <div className="nb-toast" role="status" data-toast="1">{toast}</div>}
    </section>
  );
}

function EditBox({ edit, setEdit, onSave, busy }) {
  return (
    <div className="nb-edit-box" data-edit-box="1">
      <textarea className="nb-edit-ta" rows={2} maxLength={2000} value={edit.text} onChange={(e) => setEdit((o) => ({ ...o, text: e.target.value }))} data-input="edit" autoFocus />
      <div className="nb-edit-row">
        <button type="button" className="nb-txt" onClick={() => setEdit(null)} data-action="edit-cancel">Cancel</button>
        <button type="button" className="nb-send" disabled={busy || !edit.text.trim()} onClick={onSave} data-action="edit-save">SAVE</button>
      </div>
    </div>
  );
}
