// The POLL LIBRARY (owner + staff) or, for a member while MEMBERS CAN MAKE POLLS is YES, one poll to write.
// Copied from Team 365's: templates (Class Poll / Session Feedback / Team Event to start) with USE / EDIT / DUPLICATE /
// DELETE, + NEW TEMPLATE, POLL WITHOUT A TEMPLATE, and the MEMBERS CAN MAKE POLLS YES / NO switch. USE copies the
// wording in; the saved template never changes. A member's poll always shows its answers to everyone (the database
// makes sure).
import { useEffect, useState } from 'react';
import { sb, call } from '../../lib/sb.js';

export function ClipIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 14 2 2 4-4" />
    </svg>
  );
}

const MAX_OPTS = 10;
const clean = (opts) => { const seen = new Set(); return opts.map((o) => o.trim()).filter((o) => { const k = o.toLowerCase(); if (!o || seen.has(k)) return false; seen.add(k); return true; }).slice(0, MAX_OPTS); };

export function OptsEditor({ options, onChange, attr }) {
  return (
    <div className="nb-opts" data-opts={attr}>
      {options.map((o, i) => (
        <div key={i} className="nb-opt-row">
          <input value={o} maxLength={60} placeholder={'Answer ' + (i + 1)} onChange={(e) => onChange(options.map((x, j) => (j === i ? e.target.value : x)))} data-input={attr + '-opt-' + i} />
          {options.length > 2 && <button type="button" className="nb-opt-x" onClick={() => onChange(options.filter((_, j) => j !== i))} aria-label="Remove this answer" data-action={attr + '-remove-' + i}>{'✕'}</button>}
        </div>
      ))}
      {options.length < MAX_OPTS && <button type="button" className="nb-txt" onClick={() => onChange([...options, ''])} data-action={attr + '-add'}>+ ADD AN ANSWER</button>}
    </div>
  );
}
export function YesNo({ label, on, onSet, attr, hint }) {
  return (
    <div className="nb-yesno" data-yesno={attr}>
      <span>{label}</span>
      <div className="seg seg-small">
        <button type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => onSet(true)} data-yes={attr}>YES</button>
        <button type="button" className={!on ? 'on' : ''} aria-pressed={!on} onClick={() => onSet(false)} data-no={attr}>NO</button>
      </div>
      {hint && <p className="nb-hint">{hint}</p>}
    </div>
  );
}

const BLANK = { title: '', question: '', options: ['', ''], closes: '', show: false, template_id: null };
const MEMBER_START = { title: 'Team Poll', question: 'What does everyone think?', options: ['Yes', 'No', 'Maybe'], closes: '', show: true, template_id: null };

export default function PollLibrary({ staff, canPoll, onClose, onPublished, onSwitch, say }) {
  const [mode, setMode] = useState(staff ? 'list' : 'poll');   // list | tpl | poll
  const [tpls, setTpls] = useState([]);
  const [tpl, setTpl] = useState(null);
  const [draft, setDraft] = useState(staff ? BLANK : MEMBER_START);
  const [membersOn, setMembersOn] = useState(canPoll);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function load() { const r = await call(sb.from('poll_templates').select('id,name,question,options,sort_order').order('sort_order').order('name')); setTpls(r.data || []); }
  useEffect(() => { if (staff) load(); }, [staff]);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);

  async function saveTpl() {
    const name = tpl.name.trim(), question = tpl.question.trim(), options = clean(tpl.options);
    const m = !name ? 'Give the template a name.' : !question ? 'Give the template a question.' : options.length < 2 ? 'A template needs at least 2 different answers.' : '';
    if (m) { setMsg(m); return; }
    setBusy(true); setMsg('');
    const r = tpl.id
      ? await call(sb.from('poll_templates').update({ name, question, options }).eq('id', tpl.id).select('id'))
      : await call(sb.from('poll_templates').insert({ name, question, options }).select('id'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { setMsg(r.error || 'Couldn’t save the template. Try again.'); return; }
    say('Template saved ✓'); setTpl(null); setMode('list'); load();
  }
  async function dupTpl(t) {
    setBusy(true);
    const r = await call(sb.from('poll_templates').insert({ name: String(t.name).slice(0, 53) + ' (copy)', question: t.question, options: t.options, sort_order: (t.sort_order || 100) + 1 }).select('id'));
    setBusy(false);
    if (r.error) { say(r.error); return; }
    say('Template copied ✓'); load();
  }
  async function delTpl(t) {
    if (!window.confirm('Delete the template "' + t.name + '"? Polls already published keep working.')) return;
    const r = await call(sb.from('poll_templates').delete().eq('id', t.id).select('id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Couldn’t delete it'); return; }
    say('Template deleted'); load();
  }
  async function setSwitch(on) {
    const r = await call(sb.rpc('set_members_can_poll', { p_on: on }));
    if (r.error) { say(r.error); return; }
    setMembersOn(on); say(on ? 'Members can make polls ✓' : 'Only you and your staff can make polls'); onSwitch();
  }
  async function publish() {
    const title = draft.title.trim(), question = draft.question.trim(), options = clean(draft.options);
    const m = !title ? 'Give the poll a title.' : !question ? 'Give the poll a question.' : options.length < 2 ? 'A poll needs at least 2 different answers.' : '';
    if (m) { setMsg(m); return; }
    let closes = null;
    if (draft.closes) { const t = new Date(draft.closes); if (!isFinite(t.getTime()) || t.getTime() <= Date.now()) { setMsg('The closing time must be in the future.'); return; } closes = t.toISOString(); }
    setBusy(true); setMsg('');
    const r = await call(sb.from('polls').insert({ title, question, options, closes_at: closes, show_responses: staff ? !!draft.show : true, template_id: staff ? draft.template_id : null }).select('id'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { setMsg(r.error || 'Couldn’t publish the poll. Try again.'); return; }
    onPublished();
  }

  const hdr = (title, back) => (
    <div className="nb-lib-hdr">
      {back ? <button type="button" className="back" onClick={back} data-action="lib-back">{'‹'} BACK</button> : <span />}
      <span className="nb-lib-ttl">{title}</span>
      <button type="button" className="nb-lib-x" onClick={onClose} aria-label="Close" data-action="lib-close">{'✕'}</button>
    </div>
  );
  let body;
  if (mode === 'tpl' && tpl) {
    body = (
      <>
        {hdr(tpl.id ? 'EDIT TEMPLATE' : 'NEW TEMPLATE', () => { setTpl(null); setMode('list'); setMsg(''); })}
        <label className="field"><span>TEMPLATE NAME</span><input value={tpl.name} maxLength={60} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} data-input="tpl-name" /></label>
        <label className="field"><span>QUESTION</span><input value={tpl.question} maxLength={200} onChange={(e) => setTpl({ ...tpl, question: e.target.value })} data-input="tpl-question" /></label>
        <span className="nb-lbl">ANSWERS</span>
        <OptsEditor options={tpl.options} onChange={(o) => setTpl({ ...tpl, options: o })} attr="tpl" />
        {msg && <p className="form-msg" role="alert" data-lib-msg="1">{msg}</p>}
        <button type="button" className="btn btn-wide" disabled={busy} onClick={saveTpl} data-action="tpl-save">{busy ? 'SAVING…' : 'SAVE TEMPLATE'}</button>
      </>
    );
  } else if (mode === 'poll') {
    body = (
      <>
        {hdr(staff ? 'NEW POLL' : 'WRITE A POLL', staff ? () => { setMode('list'); setMsg(''); } : null)}
        {draft.template_id && <p className="nb-hint">Change anything you like: the saved template stays as it is.</p>}
        {!staff && <p className="nb-hint">Everyone in the studio will see the answers to your poll.</p>}
        <label className="field"><span>TITLE</span><input value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} data-input="poll-title" /></label>
        <label className="field"><span>QUESTION</span><input value={draft.question} maxLength={200} onChange={(e) => setDraft({ ...draft, question: e.target.value })} data-input="poll-question" /></label>
        <span className="nb-lbl">ANSWERS</span>
        <OptsEditor options={draft.options} onChange={(o) => setDraft({ ...draft, options: o })} attr="poll" />
        <label className="field"><span>CLOSES (OPTIONAL)</span><input type="datetime-local" value={draft.closes} onChange={(e) => setDraft({ ...draft, closes: e.target.value })} data-input="poll-closes" /></label>
        {staff && <YesNo label="SHOW RESPONSES TO MEMBERS" on={!!draft.show} onSet={(v) => setDraft({ ...draft, show: v })} attr="poll-show" hint="NO: only you and your staff see who answered what." />}
        {msg && <p className="form-msg" role="alert" data-lib-msg="1">{msg}</p>}
        <button type="button" className="btn btn-wide" disabled={busy} onClick={publish} data-action="poll-publish">{busy ? 'PUBLISHING…' : 'PUBLISH POLL'}</button>
      </>
    );
  } else {
    body = (
      <>
        {hdr('POLL LIBRARY')}
        {tpls.length === 0 && <p className="nb-hint">No templates yet.</p>}
        {tpls.map((t) => (
          <div key={t.id} className="nb-tpl" data-tpl={t.name}>
            <div className="nb-tpl-name">{t.name}</div>
            <div className="nb-tpl-q">{t.question}</div>
            <div className="nb-tpl-opts">{(t.options || []).join(' · ')}</div>
            <div className="nb-tpl-btns">
              <button type="button" className="btn btn-small" onClick={() => { setDraft({ title: t.name, question: t.question, options: (t.options || []).slice(), closes: '', show: false, template_id: t.id }); setMode('poll'); setMsg(''); }} data-action={'tpl-use-' + t.name}>USE</button>
              <button type="button" className="btn btn-small btn-ghost" onClick={() => { setTpl({ id: t.id, name: t.name, question: t.question, options: (t.options || []).slice() }); setMode('tpl'); setMsg(''); }} data-action={'tpl-edit-' + t.name}>EDIT</button>
              <button type="button" className="btn btn-small btn-ghost" disabled={busy} onClick={() => dupTpl(t)} data-action={'tpl-dup-' + t.name}>DUPLICATE</button>
              <button type="button" className="btn btn-small btn-ghost nb-bad" onClick={() => delTpl(t)} data-action={'tpl-del-' + t.name}>DELETE</button>
            </div>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-wide" onClick={() => { setTpl({ name: '', question: '', options: ['', ''] }); setMode('tpl'); setMsg(''); }} data-action="tpl-new">+ NEW TEMPLATE</button>
        <button type="button" className="btn btn-wide nb-gap" onClick={() => { setDraft({ ...BLANK }); setMode('poll'); setMsg(''); }} data-action="poll-blank">POLL WITHOUT A TEMPLATE</button>
        <div className="nb-switch">
          <YesNo label="MEMBERS CAN MAKE POLLS" on={membersOn} onSet={setSwitch} attr="members-poll"
            hint={membersOn ? 'Members get the clipboard too and can write a poll. Theirs always show the answers to everyone.' : 'Only you and your staff can make polls.'} />
        </div>
      </>
    );
  }
  return (
    <div className="nb-lib-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-lib-back="1">
      <div className="nb-lib" role="dialog" aria-label="Poll library" data-poll-library={mode}>{body}</div>
    </div>
  );
}
