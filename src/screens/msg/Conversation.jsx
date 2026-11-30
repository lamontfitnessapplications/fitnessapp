// STEP 5: ONE CONVERSATION (Team 365's PtThread / DmThread / GroupThread in one, 0011). Messenger style:
//   * oldest at the top, newest at the bottom right above a rounded "Type message…" box (the send arrow appears as you
//     type; 🎤 on the far right; Return = new line, the arrow sends)
//   * the latest 40 show, with SHOW EARLIER MESSAGES above; checked every 10 s while it's on screen
//   * tap a message does nothing; HOLD it = the five faces over it + the sheet REPLY · COPY · EDIT (own) · DELETE (own)
//   * the reaction pill hangs off the bubble; tapping the pill = 👍 (again = off)
//   * replies quote the message; "Edited"; the read receipt (tiny photo + READ · 6:42PM) under your newest message
//     they've read (studio conversation + 1-to-1 only)
//   * readOnly (the master): READ ONLY · MASTER VIEW, no write box, no holding
// Who may do what is the database's job (0011): this screen only asks.
import { useCallback, useEffect, useRef, useState } from 'react';
import { sb, call } from '../../lib/sb.js';
import { Circle } from '../../components/bits.jsx';
import { FACES } from '../../lib/nb.js';
import { Text, Mic, Picker, Sheet } from '../NoticeBoard.jsx';
import { chatTable, loadMessages, newRow, markRead, receipt, convKey } from './chats.js';

export const MSG_PAGE = 40;
const LOAD_MAX = 500;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// "30 NOV · 6:42PM"
export function when(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' · ' + ((h % 12) || 12) + ':' + m + (h < 12 ? 'AM' : 'PM');
}
// "6:42PM" today, else "30 NOV · 6:42PM"
function readWhen(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0'), t = ((h % 12) || 12) + ':' + m + (h < 12 ? 'AM' : 'PM');
  return d.toDateString() === new Date().toDateString() ? t : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' · ' + t;
}
// reactions jsonb {user_id: kind} → { counts, mine, total }
function rx(m, me) {
  const counts = {}; let mine = null, total = 0;
  Object.keys(m.reactions || {}).forEach((u) => { const k = m.reactions[u]; counts[k] = (counts[k] || 0) + 1; total++; if (u === me) mine = k; });
  return { counts, mine, total };
}

const HOLD_SKIP = 'a,button,textarea,input,.nb-pick,.msg-pill';
function useHold(onHold) {
  const t = useRef(null), at = useRef([0, 0]);
  const clear = () => { if (t.current) { clearTimeout(t.current); t.current = null; } };
  return (id) => ({
    onPointerDown: (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest(HOLD_SKIP)) return;
      at.current = [e.clientX, e.clientY]; clear();
      const el = e.currentTarget;
      t.current = setTimeout(() => { t.current = null; onHold(id, el.getBoundingClientRect()); }, 500);
    },
    onPointerMove: (e) => { if (t.current && (Math.abs(e.clientX - at.current[0]) > 10 || Math.abs(e.clientY - at.current[1]) > 10)) clear(); },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onContextMenu: (e) => { if (e.target && e.target.closest && e.target.closest(HOLD_SKIP)) return; e.preventDefault(); },
  });
}

// The rounded write box (Team 365's MsgComposer): grows to ~5 lines; the arrow appears once something is typed.
export function Composer({ value, onChange, onSend, busy, placeholder, autoFocus, attr }) {
  const ref = useRef(null);
  const has = !!String(value || '').trim();
  useEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px'; el.style.overflowY = el.scrollHeight > 121 ? 'auto' : 'hidden'; }, [value]);
  useEffect(() => { if (autoFocus && ref.current) ref.current.focus(); }, [autoFocus]);
  return (
    <div className={'msg-compose' + (has ? ' has' : '')} data-compose={attr}>
      <textarea ref={ref} className="msg-ta" rows={1} maxLength={2000} value={value} placeholder={placeholder || 'Type message…'}
        onChange={(e) => onChange(e.target.value)} data-input={attr} />
      {has && (
        <button type="button" className="msg-send" disabled={busy} onClick={onSend} aria-label="Send" data-action={'send-' + attr}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4 21.85 12.5a.55.55 0 0 0 0-1L3.4 3.6a.55.55 0 0 0-.76.62L4.6 11l9 1-9 1-1.96 6.78a.55.55 0 0 0 .76.62z" fill="currentColor" /></svg>
        </button>
      )}
      <Mic attr={attr} onText={(t) => onChange((value ? value.replace(/\s+$/, '') + ' ' : '') + t)} />
    </div>
  );
}

// c = the conversation (chats.js). person(id) → { name, photo }. readOnly = the master.
// studioSide: in a studio conversation, owner/staff/master see the studio's messages on the right.
export default function Conversation({ c, me, person, readOnly, studioSide, onRead, say }) {
  const [msgs, setMsgs] = useState(null);   // newest first, as loaded
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(MSG_PAGE);
  const [reply, setReply] = useState(null);   // { id, text }
  const [edit, setEdit] = useState(null);     // { id, text }
  const [picker, setPicker] = useState(null); // { id, rect, mine }
  const [sheet, setSheet] = useState(null);
  const hiddenAt = useRef(undefined);         // "deleted from my end" (msg_hidden), loaded once per conversation
  const key = convKey(c, me);
  const lastNewest = useRef(undefined);
  const endRef = useRef(null);

  const load = useCallback(async () => {
    if (hiddenAt.current === undefined) {
      const h = await call(sb.from('msg_hidden').select('hidden_at').eq('conv', key).maybeSingle());
      hiddenAt.current = h.data ? h.data.hidden_at : null;
    }
    const r = await call(loadMessages(c, me, LOAD_MAX));
    if (r.error) { setErr(r.error); return; }
    setErr('');
    const cut = hiddenAt.current ? new Date(hiddenAt.current).getTime() : null;
    setMsgs((r.data || []).filter((m) => cut === null || new Date(m.created_at).getTime() > cut));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { hiddenAt.current = undefined; lastNewest.current = undefined; setMsgs(null); setShown(MSG_PAGE); setReply(null); setEdit(null); load(); }, [load]);
  // every 10 s while on screen, and straight away when you come back to it
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) load(); }, 10000);
    const v = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [load]);

  // a new newest message: mark the other side's messages read (never the master's view), keep the bottom in view
  const newest = msgs && msgs.length ? msgs[0].id : null;
  useEffect(() => {
    if (msgs === null) return;
    if (newest === lastNewest.current) return;
    const first = lastNewest.current === undefined;
    lastNewest.current = newest;
    if (!readOnly) { const p = markRead(c); if (p) call(p).then(() => { if (onRead) onRead(); }); }
    const el = endRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (first || r.top < window.innerHeight + 240) { try { el.scrollIntoView({ block: 'end' }); } catch (e) { /* old browser */ } }
  }, [newest, msgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const holdFor = useHold((id, rect) => {
    if (readOnly) return;
    const m = (msgs || []).find((x) => x.id === id); if (!m) return;
    setPicker({ id, rect, mine: rx(m, me).mine });
    setSheet(rows(m));
  });

  async function send() {
    const body = text.trim(); if (!body || busy) return;
    setBusy(true);
    const r = await call(sb.from(chatTable(c)).insert(newRow(c, body, null)).select('id'));
    setBusy(false);
    if (r.error) { say(r.error); return; }
    setText(''); await load();
  }
  async function sendReply() {
    const body = reply.text.trim(); if (!body || busy) return;
    setBusy(true);
    const r = await call(sb.from(chatTable(c)).insert(newRow(c, body, reply.id)).select('id'));
    setBusy(false);
    if (r.error) { say(r.error); return; }
    setReply(null); await load();
  }
  async function saveEdit(m) {
    const body = edit.text.trim(); if (!body || busy) return;
    if (body === m.body) { setEdit(null); return; }
    setBusy(true);
    const r = await call(sb.from(chatTable(c)).update({ body }).eq('id', m.id).select('id'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not saved'); return; }
    setEdit(null); await load();
  }
  async function del(m) {
    if (!window.confirm('Delete this message? This can’t be undone.')) return;
    const r = await call(sb.from(chatTable(c)).delete().eq('id', m.id).select('id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not deleted'); return; }
    if (reply && reply.id === m.id) setReply(null);
    await load();
  }
  async function react(id, k) {
    setPicker(null); setSheet(null);
    const r = await call(sb.rpc('message_react', { p_chat: c.kind, p_id: id, p_kind: k }));
    if (r.error || !r.data) { say(r.error || 'Couldn’t save that reaction'); return; }
    setMsgs((p) => (p || []).map((x) => (x.id === id ? { ...x, reactions: r.data.reactions || {} } : x)));
  }
  function copy(body) {
    try { navigator.clipboard.writeText(body).then(() => say('Copied'), () => say('Couldn’t copy')); } catch (e) { say('Couldn’t copy'); }
  }
  function rows(m) {
    const out = [{ k: 'reply', label: 'REPLY', go: () => { setEdit(null); setReply({ id: m.id, text: '' }); } },
      { k: 'copy', label: 'COPY', go: () => copy(m.body) }];
    if (m.sender_id === me) {
      out.push({ k: 'edit', label: 'EDIT', go: () => { setReply(null); setEdit({ id: m.id, text: m.body }); } });
      out.push({ k: 'delete', label: 'DELETE', bad: true, go: () => del(m) });
    }
    return out;
  }

  const byId = {}; (msgs || []).forEach((m) => { byId[m.id] = m; });
  // which side: the master's view of a 1-to-1 puts the first person on the right; a studio conversation seen by the
  // studio puts the studio's messages on the right; otherwise your own.
  const ours = (m) => (c.kind === 'dm' && c.masterView ? m.sender_id === c.a
    : c.kind === 'studio' && studioSide ? !!m.from_staff : m.sender_id === me);
  const rcpt = readOnly ? null : receipt(c, (msgs || []).slice().reverse(), me);   // receipt() wants oldest first
  const list = (msgs || []).slice(0, shown).reverse();
  const earlier = (msgs || []).length - shown;

  return (
    <div className="msg-thread" data-thread={key}>
      {readOnly && <div className="msg-ro" data-read-only="1">READ ONLY · MASTER VIEW</div>}
      <div className="msg-list" data-msg-list="1">
        {msgs === null && <div className="msg-loading">LOADING…</div>}
        {err && <div className="form-msg" data-msg-error="1">{err}</div>}
        {msgs && msgs.length === 0 && <div className="msg-empty" data-msg-empty="1">{readOnly ? 'No messages.' : 'No messages yet. Say hello.'}</div>}
        {earlier > 0 && <button type="button" className="msg-earlier" onClick={() => setShown((n) => n + MSG_PAGE)} data-action="msg-earlier">SHOW EARLIER MESSAGES ({earlier})</button>}
        {list.map((m) => {
          const right = ours(m);
          const r = rx(m, me);
          const parent = m.reply_to ? byId[m.reply_to] : null;
          const who = person(m.sender_id);
          const editing = edit && edit.id === m.id;
          const replying = reply && reply.id === m.id;
          return (
            <div key={m.id} className={'msg-item' + (right ? ' right' : '') + (editing || replying ? ' wide' : '')} data-msg-id={m.id} data-mine={m.sender_id === me ? '1' : '0'}>
              <div className="msg-meta">{String(who.name || 'Someone').toUpperCase()} · {when(m.created_at)}</div>
              {editing ? (
                <div className="msg-edit" data-edit-box="1">
                  <Composer attr="edit" autoFocus value={edit.text} onChange={(v) => setEdit((o) => ({ ...o, text: v }))} onSend={() => saveEdit(m)} busy={busy} placeholder="Edit message…" />
                  <div className="msg-under"><button type="button" className="msg-link" onClick={() => setEdit(null)} data-action="edit-cancel">CANCEL</button></div>
                </div>
              ) : (
                <div className={'msg-bubble' + (right ? ' right' : '') + (replying ? ' replying' : '') + (r.total ? ' has-rx' : '')} data-msg-bubble={m.id} {...holdFor(m.id)}>
                  {parent && <div className="msg-quote" data-msg-quote={parent.id}><b>{'↳ ' + (person(parent.sender_id).name || 'Someone') + ': '}</b>{parent.body.length > 90 ? parent.body.slice(0, 90) + '…' : parent.body}</div>}
                  {m.reply_to && !parent && <div className="msg-quote gone">↳ an earlier message</div>}
                  <div className="msg-body"><Text text={m.body} /></div>
                  {m.edited_at && <div className="msg-edited" data-edited="1">Edited</div>}
                  {r.total > 0 && (
                    <button type="button" className={'msg-pill' + (r.mine ? ' mine' : '')} disabled={readOnly} onClick={() => react(m.id, 'like')}
                      aria-label={'Reactions. Tap for 👍'} data-pill={m.id} data-mine-rx={r.mine || ''}>
                      {FACES.filter((f) => r.counts[f.k]).map((f) => <span key={f.k}>{f.e}</span>)}{r.total > 1 && <i>{r.total}</i>}
                    </button>
                  )}
                </div>
              )}
              {rcpt && rcpt.id === m.id && (
                <div className="msg-receipt" data-read-receipt="1">
                  <Circle path={person(rcpt.who).photo} name={person(rcpt.who).name} size={16} attr="receipt" />
                  <span>READ · {readWhen(rcpt.at)}</span>
                </div>
              )}
              {replying && (
                <div className="msg-reply" data-reply-box="1">
                  <Composer attr="reply" autoFocus value={reply.text} onChange={(v) => setReply((o) => ({ ...o, text: v }))} onSend={sendReply} busy={busy} placeholder={'Reply to ' + (who.name || 'them') + '…'} />
                  <div className="msg-under"><button type="button" className="msg-link" onClick={() => setReply(null)} data-action="reply-cancel">CANCEL</button></div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div ref={endRef} className="msg-end" data-msg-end="1">
        {!readOnly && <Composer attr="msg" value={text} onChange={setText} onSend={send} busy={busy} />}
      </div>
      {picker && <Picker rect={picker.rect} mine={picker.mine} onClose={() => { setPicker(null); setSheet(null); }} onPick={(k) => react(picker.id, k)} />}
      {sheet && <Sheet rows={sheet} onClose={() => { setSheet(null); setPicker(null); }} />}
    </div>
  );
}
