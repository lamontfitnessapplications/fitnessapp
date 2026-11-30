// STEP 5: GROUP CHATS (Team 365's GroupsSection / GroupMembers, 0011).
//   * + NEW GROUP (owner + staff): a name + tick the people → the group opens
//   * the members panel: the maker renames, adds, removes, deletes the group; anyone else can LEAVE;
//     the master only looks
// The database decides who may (cg_* / cgm_* rules): this screen only asks.
import { useEffect, useState } from 'react';
import { sb, call } from '../../lib/sb.js';
import { Circle } from '../../components/bits.jsx';

const sortByName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));

// Tick people (photo + name), with a search box once the list is long.
function TickList({ people, ticked, onToggle, attr }) {
  const [q, setQ] = useState('');
  const ql = q.trim().toLowerCase();
  const list = ql ? people.filter((p) => String(p.name || '').toLowerCase().indexOf(ql) !== -1) : people;
  return (
    <div className="grp-ticks" data-ticks={attr}>
      {people.length > 8 && <input className="msg-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…" aria-label="Search by name" data-input={attr + '-search'} />}
      {list.length === 0 && <p className="muted small">{people.length ? 'Nobody matches.' : 'Nobody else to add.'}</p>}
      {list.map((p) => (
        <button key={p.id} type="button" className={'grp-tick' + (ticked[p.id] ? ' on' : '')} aria-pressed={!!ticked[p.id]} onClick={() => onToggle(p.id)} data-tick={p.id}>
          <Circle path={p.photo} name={p.name} size={30} attr="tick" />
          <span className="grp-tick-name">{p.name}</span>
          <span className="grp-tick-box">{ticked[p.id] ? '✓' : ''}</span>
        </button>
      ))}
    </div>
  );
}

// a new random id (crypto.randomUUID isn't on older iPhones)
function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => (x + 0x100).toString(16).slice(1)).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}

// + NEW GROUP. people = everyone in the studio you could add (not you).
export function NewGroup({ people, me, onCancel, onMade, say }) {
  const [name, setName] = useState('');
  const [ticked, setTicked] = useState({});
  const [busy, setBusy] = useState(false);
  const n = Object.keys(ticked).filter((k) => ticked[k]).length;
  async function make() {
    const nm = name.trim(); if (!nm || !n || busy) return;
    setBusy(true);
    // The id is made here: the database only lets you READ a group once you're in it, and the maker is added just
    // after the group is saved, so asking for the new row back would be refused.
    const id = newId();
    const g = await call(sb.from('chat_groups').insert({ id, name: nm }));
    if (g.error) { setBusy(false); say(g.error); return; }
    const rows = Object.keys(ticked).filter((k) => ticked[k]).map((user_id) => ({ group_id: id, user_id }));
    const m = await call(sb.from('chat_group_members').insert(rows));
    setBusy(false);
    if (m.error) say('The group was made, but not everyone was added: ' + m.error);
    onMade({ id, name: nm, created_by: me });
  }
  return (
    <section className="card grp-panel" data-new-group="1">
      <div className="grp-hdr"><b>NEW GROUP</b><button type="button" className="msg-link" onClick={onCancel} data-action="new-group-cancel">CANCEL</button></div>
      <label className="field">GROUP NAME
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. 6am crew" data-input="group-name" autoFocus />
      </label>
      <span className="nb-lbl">WHO'S IN IT</span>
      <TickList people={[...people].sort(sortByName)} ticked={ticked} onToggle={(id) => setTicked((t) => ({ ...t, [id]: !t[id] }))} attr="new-group" />
      <button type="button" className="btn btn-wide" disabled={busy || !name.trim() || !n} onClick={make} data-action="make-group">{busy ? '…' : 'MAKE THE GROUP' + (n ? ' (' + (n + 1) + ')' : '')}</button>
      <p className="muted small grp-note">You're in it too. You can rename it, add or remove people, or delete it later.</p>
    </section>
  );
}

// The members panel (opened from the group's header). group = { groupId, name, createdBy }.
export function GroupMembers({ group, me, isMaster, people, person, onRenamed, onGone, onClose, say }) {
  const [ids, setIds] = useState(null);
  const [rename, setRename] = useState(null);
  const [adding, setAdding] = useState(false);
  const [ticked, setTicked] = useState({});
  const [busy, setBusy] = useState(false);
  const maker = group.createdBy === me && !isMaster;
  async function load() {
    const r = await call(sb.from('chat_group_members').select('user_id,added_at').eq('group_id', group.groupId).order('added_at'));
    if (r.error) { say(r.error); return; }
    setIds((r.data || []).map((x) => x.user_id));
  }
  useEffect(() => { load(); }, [group.groupId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveName() {
    const nm = (rename || '').trim(); if (!nm || busy) return;
    setBusy(true);
    const r = await call(sb.from('chat_groups').update({ name: nm }).eq('id', group.groupId).select('name'));
    setBusy(false);
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not saved'); return; }
    setRename(null); onRenamed(r.data[0].name); say('Renamed');
  }
  async function add() {
    const rows = Object.keys(ticked).filter((k) => ticked[k]).map((user_id) => ({ group_id: group.groupId, user_id }));
    if (!rows.length || busy) return;
    setBusy(true);
    const r = await call(sb.from('chat_group_members').insert(rows).select('user_id'));
    setBusy(false);
    if (r.error) { say(r.error); return; }
    setAdding(false); setTicked({}); load();
  }
  async function remove(id) {
    if (!window.confirm('Take ' + person(id).name + ' out of this group?')) return;
    const r = await call(sb.from('chat_group_members').delete().eq('group_id', group.groupId).eq('user_id', id).select('user_id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not removed'); return; }
    load();
  }
  async function leave() {
    if (!window.confirm('Leave this group? You won’t see its messages any more.')) return;
    const r = await call(sb.from('chat_group_members').delete().eq('group_id', group.groupId).eq('user_id', me).select('user_id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Couldn’t leave'); return; }
    onGone('You left the group');
  }
  async function delGroup() {
    if (!window.confirm('Delete this group and all its messages for everyone? This can’t be undone.')) return;
    const r = await call(sb.from('chat_groups').delete().eq('id', group.groupId).select('id'));
    if (r.error || !r.data || !r.data.length) { say(r.error || 'Not deleted'); return; }
    onGone('Group deleted');
  }

  const inIt = new Set(ids || []);
  const addable = people.filter((p) => !inIt.has(p.id)).sort(sortByName);
  return (
    <section className="card grp-panel" data-group-members={group.groupId}>
      <div className="grp-hdr"><b>MEMBERS{ids ? ' (' + ids.length + ')' : ''}</b><button type="button" className="msg-link" onClick={onClose} data-action="members-close">CLOSE</button></div>
      {maker && (rename === null
        ? <button type="button" className="msg-link" onClick={() => setRename(group.name)} data-action="group-rename">RENAME</button>
        : (
          <div className="grp-rename">
            <input value={rename} maxLength={60} onChange={(e) => setRename(e.target.value)} data-input="group-rename" autoFocus />
            <button type="button" className="btn btn-small" disabled={busy || !rename.trim()} onClick={saveName} data-action="group-rename-save">SAVE</button>
            <button type="button" className="msg-link" onClick={() => setRename(null)}>CANCEL</button>
          </div>
        ))}
      {ids === null && <p className="muted small">Loading…</p>}
      {(ids || []).map((id) => (
        <div key={id} className="grp-member" data-member={id}>
          <Circle path={person(id).photo} name={person(id).name} size={30} attr="member" />
          <span className="grp-tick-name">{person(id).name}{id === group.createdBy ? <em> · MADE IT</em> : null}{id === me ? <em> · YOU</em> : null}</span>
          {maker && id !== me && <button type="button" className="msg-link bad" onClick={() => remove(id)} data-action={'remove-' + id}>REMOVE</button>}
        </div>
      ))}
      {maker && !adding && addable.length > 0 && <button type="button" className="msg-link" onClick={() => setAdding(true)} data-action="group-add">+ ADD PEOPLE</button>}
      {maker && adding && (
        <>
          <TickList people={addable} ticked={ticked} onToggle={(id) => setTicked((t) => ({ ...t, [id]: !t[id] }))} attr="add" />
          <div className="grp-row">
            <button type="button" className="btn btn-small" disabled={busy || !Object.values(ticked).some(Boolean)} onClick={add} data-action="group-add-save">ADD</button>
            <button type="button" className="msg-link" onClick={() => { setAdding(false); setTicked({}); }}>CANCEL</button>
          </div>
        </>
      )}
      <div className="grp-foot">
        {maker && <button type="button" className="btn btn-ghost btn-small grp-bad" onClick={delGroup} data-action="group-delete">DELETE GROUP</button>}
        {!maker && !isMaster && <button type="button" className="btn btn-ghost btn-small grp-bad" onClick={leave} data-action="group-leave">LEAVE</button>}
      </div>
    </section>
  );
}
