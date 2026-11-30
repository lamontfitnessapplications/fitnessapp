// The (i) PAGE GUIDE (Sam, 30 Nov: on the LEFT above the nav bar, matching the ↻ on the right; on every page as it's
// built). Tap → a sheet explaining the page. The text is the master's, written once for every studio
// (page_guides, 0009); until he changes it, the wording below (adapted from Team 365's guide) shows.
// The master sees EDIT: one box, "## Heading" starts a section, every other line is one point.
import { useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';

export const GUIDE_DEFAULTS = {
  notice: { title: 'NOTICE BOARD', sections: [
    { h: 'Posting', pts: ['Everyone in the studio can post, and every post goes to everyone in the studio.', 'Anyone can reply to a post. Replies sit under the post.'] },
    { h: 'New notices', pts: ['The NOTICE BOARD tab changes to a flashing NEW NOTICE when there’s a post by someone else you haven’t seen yet. It goes back to normal once you’ve scrolled past it.', 'Your own posts and replies never trigger NEW NOTICE.'] },
    { h: 'Seen', pts: ['Under each post, SEEN shows the photos of everyone who has seen it. Tap it to see their names.', 'A post only counts as seen once it has actually been on someone’s screen.', 'You’re never listed under your own post.'] },
    { h: 'Reactions', pts: ['Tap the heart to add ❤️. Hold it to pick ❤️ 👍 😂 😮 or 😠.', 'One reaction each. Choosing another swaps it; choosing the same one again takes it off.', 'Replies can have reactions too.'] },
    { h: 'Holding a post', pts: ['Hold a post for about half a second for REPLY, COPY, EDIT (your own), DELETE (your own) and, for the owner and staff, 📌 to pin it.'] },
    { h: 'Editing and deleting', pts: ['You can edit your own posts and replies. Edited ones show a small “Edited”.', 'You can delete your own. The owner and staff can delete any post, but can’t change anyone else’s words.'] },
    { h: 'Pinned posts', pts: ['The owner and staff can pin a post to keep it at the top. The one pinned last sits on top.'] },
    { h: 'Polls', pts: ['The owner and staff make polls from the clipboard beside the heading, from a template or from scratch.', 'Members can make polls too while the owner or staff allow it. A member’s poll always shows its answers to everyone.', 'Tap a dot to answer. You can change your answer until the poll closes.'] },
  ] },
  messages: { title: 'MESSAGES', sections: [
    { h: 'Who you can message', pts: ['Members can always message the owner and staff privately.', 'Members can message each other only while MEMBER-TO-MEMBER MESSAGES is YES. The owner and the master switch it. Switching it off hides those conversations; nothing is deleted.', 'Use CONTACTS at the top: search by name, or tap someone in the row to open your conversation with them.'] },
    { h: 'Your conversation with the studio', pts: ['Every member has one ongoing conversation with the studio, pinned at the top of their list. The owner and staff answer it.'] },
    { h: 'Groups and the staff chat', pts: ['The owner and staff can make a group: + NEW GROUP, give it a name and tick the people.', 'Whoever made a group can rename it, add or remove people, or delete it (MEMBERS at the top of the group). Anyone else can leave.', 'The STAFF CHAT is for the owner and staff only.'] },
    { h: 'In a conversation', pts: ['The newest message is at the bottom, just above the box. Type, then tap the arrow to send. Return starts a new line.', 'Hold a message for about half a second to react (❤️ 👍 😂 😮 😠) and for REPLY, COPY, EDIT (your own) and DELETE (your own).', 'Tap the reactions under a message to add or take off 👍.', 'Under your newest message they’ve read, a tiny photo shows READ and the time (conversations with the studio and private ones).'] },
    { h: 'Unread and deleting', pts: ['A red number shows unread messages, and the MESSAGES tab flashes NEW MESSAGE.', 'Hold a conversation in your list for DELETE. It only leaves YOUR list, and comes back if someone writes again.'] },
    { h: 'Privacy', pts: ['Private conversations are only between the two of you. The master admin of the app can read them; the studio’s owner and staff can’t.'] },
  ] },
};

const toText = (secs) => secs.map((s) => '## ' + s.h + '\n' + s.pts.join('\n')).join('\n\n');
const fromText = (t) => {
  const out = []; let cur = null;
  String(t || '').split('\n').forEach((line) => {
    const l = line.trim(); if (!l) return;
    if (l.indexOf('##') === 0) { cur = { h: l.replace(/^#+\s*/, ''), pts: [] }; out.push(cur); }
    else { if (!cur) { cur = { h: '', pts: [] }; out.push(cur); } cur.pts.push(l); }
  });
  return out;
};

export default function PageGuide({ page, isMaster }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(null);     // the master's version, if any
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const def = GUIDE_DEFAULTS[page] || { title: String(page).toUpperCase(), sections: [] };

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    call(sb.from('page_guides').select('content').eq('page', page).maybeSingle()).then((r) => {
      if (live && r.data && r.data.content && Array.isArray(r.data.content.sections)) setSaved(r.data.content);
    });
    const k = (e) => { if (e.key === 'Escape') { setOpen(false); setEdit(null); } };
    document.addEventListener('keydown', k);
    return () => { live = false; document.removeEventListener('keydown', k); };
  }, [open, page]);

  const g = saved || def;
  async function save() {
    const sections = fromText(edit);
    if (!sections.length) { setMsg('Write at least one line.'); return; }
    setBusy(true); setMsg('');
    const content = { title: def.title, sections };
    const r = await call(sb.from('page_guides').upsert({ page, content }, { onConflict: 'page' }).select('page'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { setMsg(r.error || 'Not saved'); return; }
    setSaved(content); setEdit(null);
  }
  async function reset() {
    if (!window.confirm('Put this guide back to the original wording?')) return;
    const r = await call(sb.from('page_guides').delete().eq('page', page).select('page'));
    if (r.error) { setMsg(r.error); return; }
    setSaved(null); setEdit(null);
  }

  return (
    <>
      <button type="button" className={'guide-btn' + (open ? ' on' : '')} onClick={() => setOpen(!open)} aria-label="About this page" title="About this page" data-action="page-guide">i</button>
      {open && (
        <div className="guide-back" onClick={(e) => { if (e.target === e.currentTarget) { setOpen(false); setEdit(null); } }} data-guide-back="1">
          <div className="guide" role="dialog" aria-label={g.title} data-guide={page}>
            <div className="guide-hdr">
              <span className="guide-i">i</span><span className="guide-ttl">{g.title}</span>
              <button type="button" className="nb-lib-x" onClick={() => { setOpen(false); setEdit(null); }} aria-label="Close" data-action="guide-close">{'✕'}</button>
            </div>
            {edit != null ? (
              <>
                <p className="nb-hint">“## Heading” starts a section. Every other line is one point. Every studio sees this.</p>
                <textarea className="guide-ta" rows={14} value={edit} onChange={(e) => setEdit(e.target.value)} data-input="guide-text" />
                {msg && <p className="form-msg">{msg}</p>}
                <div className="look-actions">
                  <button type="button" className="btn" disabled={busy} onClick={save} data-action="guide-save">{busy ? 'SAVING…' : 'SAVE'}</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)} data-action="guide-cancel">CANCEL</button>
                </div>
              </>
            ) : (
              <>
                {g.sections.map((s, i) => (
                  <div key={i} className="guide-sec">
                    {s.h && <div className="guide-h">{s.h}</div>}
                    <ul>{s.pts.map((p, j) => <li key={j}>{p}</li>)}</ul>
                  </div>
                ))}
                {isMaster && (
                  <div className="look-actions guide-master">
                    <button type="button" className="btn btn-small" onClick={() => { setEdit(toText(g.sections)); setMsg(''); }} data-action="guide-edit">EDIT</button>
                    {saved && <button type="button" className="btn btn-small btn-ghost" onClick={reset} data-action="guide-reset">ORIGINAL WORDING</button>}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
