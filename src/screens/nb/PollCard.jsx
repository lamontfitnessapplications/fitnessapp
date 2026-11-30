// One published poll in the feed (Team 365's poll card). `answers` = only the answers this person may read (the
// database filters them): their own, or everyone's for owner/staff or when the poll shows its responses.
//   * the clipboard, the title, "· name" and the time; a CLOSES … / CLOSED line only when there is one
//   * the question and the answers as dots; tap another dot to change your answer while it's open
//   * owner/staff: the count beside each answer (tap for names), RESPONSES (n) · SETTINGS · NOT RESPONDED (n);
//     SETTINGS: SHOW RESPONSES TO MEMBERS YES/NO, EDIT (answers lock once anyone has answered), CLOSE NOW / REOPEN, DELETE
//   * the member who wrote it: CLOSE / REOPEN and DELETE
//   * a member looking at someone else's poll that shows its answers: the counts, and RESPONSES (n) on the heart's row
import { useState } from 'react';
import { sb, call } from '../../lib/sb.js';
import { ago } from '../../lib/nb.js';
import { ClipIcon, OptsEditor } from './PollLibrary.jsx';

const isOpen = (p) => !p.closed && (!p.closes_at || new Date(p.closes_at).getTime() > Date.now());
const when = (ts) => { try { return new Date(ts).toLocaleString('en-NZ', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
const toLocalInput = (ts) => { if (!ts) return ''; const d = new Date(ts); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };

export default function PollCard({ poll: p, me, staff, person, people, answers, onChanged, say, faceRow }) {
  const [names, setNames] = useState(null);      // the answer whose names are showing, or '__none' for NOT RESPONDED, '__all'
  const [settings, setSettings] = useState(false);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const mine = (answers.find((a) => a.user_id === me) || {}).answer || null;
  const open = isOpen(p);
  const seeAll = staff || p.show_responses;
  const isAuthor = p.author_id === me;
  const by = {}; answers.forEach((a) => { (by[a.answer] = by[a.answer] || []).push(a.user_id); });
  const audience = Object.values(people || {}).filter((x) => x.role === 'owner' || x.role === 'staff' || x.role === 'member');
  const answered = new Set(answers.map((a) => a.user_id));
  const notYet = audience.filter((x) => !answered.has(x.id));

  async function answer(o) {
    if (!open || busy) return;
    setBusy(true);
    const r = await call(sb.rpc('poll_respond', { p_poll: p.id, p_answer: o }));
    setBusy(false);
    const st = r.data && r.data.status;
    if (r.error || st !== 'saved') { say(r.error || (st === 'closed' ? 'This poll has closed' : 'Not saved')); }
    onChanged();
  }
  async function update(changes, done) {
    setBusy(true);
    const r = await call(sb.from('polls').update(changes).eq('id', p.id).select('id'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not saved'); return false; }
    if (done) say(done);
    onChanged(); return true;
  }
  async function del() {
    if (!window.confirm('Delete this poll? Its answers and replies go with it.')) return;
    const r = await call(sb.from('polls').delete().eq('id', p.id).select('id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not deleted'); return; }
    say('Poll deleted'); onChanged();
  }
  async function saveEdit() {
    const title = edit.title.trim(), question = edit.question.trim();
    const options = edit.options.map((o) => o.trim()).filter(Boolean);
    if (!title || !question || options.length < 2) { say('A poll needs a title, a question and 2 answers'); return; }
    let closes = null;
    if (edit.closes) { const t = new Date(edit.closes); if (!isFinite(t.getTime())) { say('That closing time isn’t right'); return; } closes = t.toISOString(); }
    const ok = await update({ title, question, ...(answers.length ? {} : { options }), closes_at: closes }, 'Poll saved ✓');
    if (ok) setEdit(null);
  }
  const nameList = (ids) => ids.map((id) => person(id).name).join(', ');

  const middle = !staff && !isAuthor && p.show_responses
    ? <span className="nb-poll-face-n" data-poll-count="1">RESPONSES ({answers.length})</span> : null;

  return (
    <div className={'nb-poll' + (p.pinned_at ? ' pinned' : '')} data-poll={p.id}>
      {p.pinned_at && <div className="nb-pin-top" data-pinned="1"><span className="nb-pin-e">{'📌'}</span>PINNED</div>}
      <div className="nb-poll-head">
        <span className="nb-poll-clip"><ClipIcon /></span>
        <span className="nb-poll-title">{p.title}</span>
        <span className="nb-poll-by">{'· ' + person(p.author_id).name}</span>
        <span className="nb-time nb-poll-time">{ago(p.created_at)}</span>
      </div>
      {(p.closed || p.closes_at) && <div className="nb-poll-state" data-open={open ? '1' : '0'}>{open ? 'CLOSES ' + when(p.closes_at).toUpperCase() : 'CLOSED'}</div>}
      {edit ? (
        <div className="nb-edit-box" data-poll-edit="1">
          <label className="field"><span>TITLE</span><input value={edit.title} maxLength={80} onChange={(e) => setEdit({ ...edit, title: e.target.value })} data-input="pe-title" /></label>
          <label className="field"><span>QUESTION</span><input value={edit.question} maxLength={200} onChange={(e) => setEdit({ ...edit, question: e.target.value })} data-input="pe-question" /></label>
          {answers.length ? <p className="nb-hint">The answers are locked: someone has already answered.</p>
            : <OptsEditor options={edit.options} onChange={(o) => setEdit({ ...edit, options: o })} attr="pe" />}
          <label className="field"><span>CLOSES (OPTIONAL)</span><input type="datetime-local" value={edit.closes} onChange={(e) => setEdit({ ...edit, closes: e.target.value })} data-input="pe-closes" /></label>
          <div className="nb-edit-row">
            <button type="button" className="nb-txt" onClick={() => setEdit(null)} data-action="pe-cancel">Cancel</button>
            <button type="button" className="nb-send" disabled={busy} onClick={saveEdit} data-action="pe-save">SAVE</button>
          </div>
        </div>
      ) : (
        <>
          <div className="nb-poll-q">{p.question}</div>
          {(p.options || []).map((o) => {
            const ids = by[o] || [];
            return (
              <div key={o}>
                <div className="nb-poll-opt-row">
                  <button type="button" className="nb-poll-opt-btn" disabled={!open || busy} onClick={() => answer(o)} aria-pressed={mine === o} data-poll-answer={o}>
                    <span className={'nb-poll-dot' + (mine === o ? ' on' : '')} />
                    <span className={'nb-poll-opt' + (mine === o ? ' mine' : '')}>{o}</span>
                  </button>
                  {seeAll && <button type="button" className={'nb-poll-n' + (names === o ? ' open' : '')} disabled={!ids.length} onClick={() => setNames(names === o ? null : o)} data-poll-n={o}>{ids.length}</button>}
                </div>
                {seeAll && names === o && ids.length > 0 && <div className="nb-poll-names" data-poll-names={o}>{nameList(ids)}</div>}
              </div>
            );
          })}
        </>
      )}
      {staff && !edit && (
        <div className="nb-poll-sum" data-poll-sum="1">
          <span>RESPONSES ({answers.length})</span>
          <button type="button" className={'nb-poll-sum-btn settings' + (settings ? ' open' : '')} onClick={() => setSettings(!settings)} data-action={'poll-settings-' + p.id}>SETTINGS</button>
          <button type="button" className={'nb-poll-sum-btn' + (names === '__none' ? ' open' : '')} disabled={!notYet.length} onClick={() => setNames(names === '__none' ? null : '__none')} data-action={'poll-notyet-' + p.id}>NOT RESPONDED ({notYet.length})</button>
        </div>
      )}
      {staff && names === '__none' && notYet.length > 0 && <div className="nb-poll-names right" data-poll-notyet="1">{notYet.map((x) => x.name).join(', ')}</div>}
      {staff && settings && !edit && (
        <div className="nb-poll-settings" data-poll-settings="1">
          <div className="nb-yesno">
            <span>SHOW RESPONSES TO MEMBERS</span>
            <div className="seg seg-small">
              <button type="button" className={p.show_responses ? 'on' : ''} onClick={() => !p.show_responses && update({ show_responses: true }, 'Members can see the answers')} data-yes="show">YES</button>
              <button type="button" className={!p.show_responses ? 'on' : ''} onClick={() => p.show_responses && update({ show_responses: false }, 'Only you and your staff see the answers')} data-no="show">NO</button>
            </div>
          </div>
          <div className="nb-poll-row">
            <button type="button" className="btn btn-small btn-ghost" onClick={() => { setEdit({ title: p.title, question: p.question, options: (p.options || []).slice(), closes: toLocalInput(p.closes_at) }); setSettings(false); }} data-action="poll-edit">EDIT</button>
            <button type="button" className="btn btn-small btn-ghost" disabled={busy} onClick={() => update(open ? { closed: true } : { closed: false, ...(p.closes_at && new Date(p.closes_at).getTime() <= Date.now() ? { closes_at: null } : {}) }, open ? 'Poll closed' : 'Poll reopened')} data-action="poll-close">{open ? 'CLOSE NOW' : 'REOPEN'}</button>
            <button type="button" className="btn btn-small btn-ghost nb-bad" onClick={del} data-action="poll-delete">DELETE</button>
          </div>
        </div>
      )}
      {!staff && isAuthor && (
        <div className="nb-poll-row" data-poll-own="1">
          <button type="button" className="btn btn-small btn-ghost" disabled={busy} onClick={() => update({ closed: open }, open ? 'Poll closed' : 'Poll reopened')} data-action="poll-close">{open ? 'CLOSE' : 'REOPEN'}</button>
          <button type="button" className="btn btn-small btn-ghost nb-bad" onClick={del} data-action="poll-delete">DELETE</button>
        </div>
      )}
      {faceRow(middle)}
    </div>
  );
}
