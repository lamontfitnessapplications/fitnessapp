// STEP 5: PRIVATE MESSAGES (add-on 1), copied from Team 365's MessagesView and made per studio (0011).
// The list:
//   * MEMBER-TO-MEMBER YES / NO (the owner and the master; starts NO). Members can always message the owner + staff.
//   * CONTACTS: "Search by name…" + everyone you can message in ONE sideways row (photo + first name); tap = 1-to-1
//   * a member's conversation with the studio, always pinned on top (the studio's name + circle logo)
//   * then everything else, newest first: the studio conversations (owner/staff/master), 1-to-1s, groups, the staff chat
//   * each row: photo, name, last message, time, unread count. HOLD a row → DELETE: it leaves YOUR list only (it comes
//     back when someone writes again); nothing is deleted for anyone else.
//   * + NEW GROUP (owner + staff). The master: VIEW ALL 1-TO-1s (read only) and reads every chat, sends nothing.
// Checked every 30 s while the list is showing; a conversation checks every 10 s (Conversation.jsx).
import { useCallback, useEffect, useRef, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { Circle } from '../components/bits.jsx';
import { ago, holdHandlers } from '../lib/nb.js';
import { Sheet } from './NoticeBoard.jsx';
import { YesNo } from './nb/PollLibrary.jsx';
import Conversation from './msg/Conversation.jsx';
import { NewGroup, GroupMembers } from './msg/Groups.jsx';

const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '?';

// CONTACTS: the search box + the sideways row (Team 365's PersonPicker)
function Contacts({ people, onPick }) {
  const [q, setQ] = useState('');
  const row = useRef(null);
  const ql = q.trim().toLowerCase();
  const list = ql ? people.filter((p) => String(p.name || '').toLowerCase().indexOf(ql) !== -1) : people;
  const count = {}; people.forEach((p) => { const f = firstName(p.name).toLowerCase(); count[f] = (count[f] || 0) + 1; });
  const label = (p) => { const parts = String(p.name || '').trim().split(/\s+/); const f = parts[0] || '?'; return count[f.toLowerCase()] > 1 && parts[1] ? f + ' ' + parts[1][0].toUpperCase() + '.' : f; };
  useEffect(() => {
    const el = row.current; if (!el) return undefined;
    const w = (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += e.deltaY; e.preventDefault(); } };
    el.addEventListener('wheel', w, { passive: false });
    return () => el.removeEventListener('wheel', w);
  }, []);
  useEffect(() => { if (row.current) row.current.scrollLeft = 0; }, [ql]);
  return (
    <div className="msg-contacts" data-contacts="1">
      <input className="msg-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…" aria-label="Search contacts by name" data-input="contacts-search" />
      <div ref={row} className="msg-contacts-row" role="list" aria-label="Contacts" data-contacts-row="1">
        {list.length === 0 && <div className="msg-contacts-empty" data-contacts-empty="1">{people.length ? 'Nobody matches' : 'Nobody to message yet'}</div>}
        {list.map((p) => (
          <button key={p.id} type="button" role="listitem" className="msg-contact" onClick={() => onPick(p)} title={p.name} aria-label={'Message ' + p.name} data-contact={p.id}>
            <Circle path={p.photo} name={p.name} size={48} attr="contact" />
            <span className="msg-contact-name">{label(p)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Row({ photo, logo, name, sub, last, at, unread, onOpen, onHold, attr, pinned }) {
  // a hold opens the sheet; the click that follows letting go must not also open the conversation
  const held = useRef(false);
  const hold = onHold ? holdHandlers(() => { held.current = true; onHold(); }) : {};
  const click = () => { if (held.current) { held.current = false; return; } onOpen(); };
  return (
    <div className={'msg-row' + (unread ? ' unread' : '') + (pinned ? ' pinned' : '')} role="button" tabIndex={0} onClick={click}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }} data-msg-row={attr} data-unread={unread || 0} {...hold}>
      {logo || <Circle path={photo} name={name} size={44} attr="row" />}
      <div className="msg-row-mid">
        <div className="msg-row-top"><span className="msg-row-name">{name}</span>{sub && <span className="msg-row-sub">{sub}</span>}</div>
        <div className="msg-row-last">{last || <i>No messages yet</i>}</div>
      </div>
      <div className="msg-row-end">
        {at && <span className="msg-row-time">{ago(at)}</span>}
        {unread > 0 && <span className="msg-count" data-row-unread="1">{unread}</span>}
      </div>
    </div>
  );
}

export default function Messages({ studio, logo, me, role, onChanged }) {
  const master = role === 'master';
  const team = role === 'owner' || role === 'staff';
  const [d, setD] = useState(null);       // { rows, people, hidden, dmsOn }
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null); // { c, title, sub, photo, logo }
  const [panel, setPanel] = useState(''); // '' | 'new-group' | 'members' | 'all-dms'
  const [allDms, setAllDms] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState('');
  const toastT = useRef(null);
  const say = (m) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 2600); };

  const load = useCallback(async () => {
    const [s, p, h, on] = await Promise.all([
      call(sb.rpc('msg_summary')),
      call(sb.rpc('studio_people')),
      call(sb.from('msg_hidden').select('conv,hidden_at')),
      call(sb.rpc('member_dms_on')),
    ]);
    if (s.error || p.error) { setErr(s.error || p.error); return; }
    const people = {}; (p.data || []).forEach((x) => { people[x.id] = x; });
    const hidden = {}; (h.data || []).forEach((x) => { hidden[x.conv] = x.hidden_at; });
    setErr('');
    setD({ rows: Array.isArray(s.data) ? s.data : [], people, hidden, dmsOn: on.data === true });
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (open) return undefined;
    const t = setInterval(() => { if (!document.hidden) load(); }, 30000);
    const v = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [load, open]);

  if (err) return <section className="card nb-card-msg"><p className="form-msg">{err}</p><button className="btn" onClick={load}>TRY AGAIN</button></section>;
  if (!d) return <section className="card nb-card-msg"><p className="muted">Loading messages…</p></section>;

  const person = (id) => d.people[id] || { name: id === me ? 'You' : 'Someone', photo: null };
  const studioLogo = (size) => <Circle path={logo} name={studio.name} size={size} attr="studio-row-logo" />;
  const inStudio = Object.values(d.people).filter((p) => p.id !== me && (p.role === 'owner' || p.role === 'staff' || p.role === 'member'));
  const contacts = master ? [] : inStudio.filter((p) => team || p.role !== 'member' || d.dmsOn)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  // a row stays off your list after DELETE until something newer arrives
  const isHidden = (r) => { const h = d.hidden[r.conv]; return !!h && (!r.last_at || new Date(r.last_at) <= new Date(h)); };
  const lastText = (r) => {
    if (!r.last_body || isHidden(r)) return '';
    const who = r.last_sender === me ? 'You' : (r.kind === 'group' || r.kind === 'staff' || (r.kind === 'studio' && !team && !master && r.last_sender !== me) ? firstName(person(r.last_sender).name) : '');
    return (who ? who + ': ' : '') + r.last_body;
  };

  async function hideRow(conv) {
    // delete + insert so the database stamps the time (hidden_at defaults to now())
    await call(sb.from('msg_hidden').delete().eq('conv', conv));
    const r = await call(sb.from('msg_hidden').insert({ conv }).select('conv'));
    if (r.error) { say(r.error); return; }
    say('Deleted from your list'); load(); if (onChanged) onChanged();
  }
  const holdRow = (conv) => () => setSheet([{ k: 'delete', label: 'DELETE', bad: true, go: () => {
    if (window.confirm('Delete this conversation from YOUR list? It comes back if someone writes again. Nobody else loses anything.')) hideRow(conv);
  } }]);
  async function setDms(on) {
    const r = await call(sb.rpc('set_member_dms', { p_on: on }));
    if (r.error) { say(r.error); return; }
    say(on ? 'Members can message each other' : 'Member-to-member messages are off');
    load();
  }
  async function openAllDms() {
    setPanel('all-dms'); setAllDms(null);
    const r = await call(sb.rpc('msg_all_dms'));
    if (r.error) { say(r.error); setAllDms([]); return; }
    setAllDms((r.data || []).sort((a, b) => new Date(b.last_at) - new Date(a.last_at)));
  }
  const back = () => { setOpen(null); setPanel(''); load(); if (onChanged) onChanged(); };

  // ---------- one conversation ----------
  if (open) {
    const c = open.c;
    return (
      <section className="msg" data-screen="messages" data-open={c.kind}>
        <div className="msg-thread-hdr">
          <button type="button" className="msg-back" onClick={back} data-action="msg-back">{'‹'} MESSAGES</button>
          <div className="msg-thread-who">
            {open.logo ? studioLogo(30) : open.pair
              ? <span className="msg-pair">{open.pair.map((id) => <Circle key={id} path={person(id).photo} name={person(id).name} size={24} attr="pair" />)}</span>
              : <Circle path={open.photo} name={open.title} size={30} attr="thread" />}
            <div className="msg-thread-names">
              <div className="msg-thread-title" data-thread-title="1">{open.title}</div>
              {open.sub && <div className="msg-thread-sub">{open.sub}</div>}
            </div>
          </div>
          {c.kind === 'group' && <button type="button" className="msg-link" onClick={() => setPanel(panel === 'members' ? '' : 'members')} data-action="group-members">MEMBERS</button>}
        </div>
        {panel === 'members' && c.kind === 'group' && (
          <GroupMembers group={{ groupId: c.groupId, name: open.title, createdBy: c.createdBy }} me={me} isMaster={master} people={inStudio} person={person} say={say}
            onClose={() => setPanel('')} onRenamed={(nm) => setOpen((o) => ({ ...o, title: nm }))} onGone={(m) => { say(m); back(); }} />
        )}
        <Conversation c={c} me={me} person={person} readOnly={master} studioSide={c.kind === 'studio' && (team || master)} onRead={onChanged} say={say} />
        {toast && <div className="nb-toast" role="status" data-toast="1">{toast}</div>}
      </section>
    );
  }

  // ---------- the list ----------
  const openStudio = (memberId) => (memberId === me
    ? setOpen({ c: { kind: 'studio', memberId: me }, title: studio.name, sub: 'YOUR CONVERSATION WITH THE STUDIO', logo: true })
    : setOpen({ c: { kind: 'studio', memberId }, title: person(memberId).name, photo: person(memberId).photo, sub: 'CONVERSATION WITH ' + String(studio.name).toUpperCase() }));
  const openDm = (otherId) => setOpen({ c: { kind: 'dm', otherId }, title: person(otherId).name, photo: person(otherId).photo, sub: 'PRIVATE' });
  const openGroup = (r) => setOpen({ c: { kind: 'group', groupId: r.group_id, createdBy: r.created_by }, title: r.name, sub: 'GROUP · ' + r.members + (r.members === 1 ? ' PERSON' : ' PEOPLE') });
  const openStaff = () => setOpen({ c: { kind: 'staff' }, title: 'STAFF CHAT', sub: 'THE OWNER + STAFF', logo: true });

  const rows = d.rows.filter((r) => !(role === 'member' && r.kind === 'studio') && r.kind !== 'staff' && !isHidden(r));
  rows.sort((a, b) => new Date(b.last_at || 0) - new Date(a.last_at || 0));
  const mineStudio = role === 'member' ? (d.rows.find((r) => r.kind === 'studio') || { conv: 'studio', unread: 0 }) : null;
  const staffRow = team || master ? (d.rows.find((r) => r.kind === 'staff') || { conv: 'staff', unread: 0 }) : null;

  const rowFor = (r) => {
    if (r.kind === 'studio') return <Row key={r.conv} attr={r.conv} photo={person(r.member_id).photo} name={person(r.member_id).name} sub="STUDIO"
      last={lastText(r)} at={r.last_at} unread={r.unread} onOpen={() => openStudio(r.member_id)} onHold={holdRow(r.conv)} />;
    if (r.kind === 'dm') return <Row key={r.conv} attr={r.conv} photo={person(r.other_id).photo} name={person(r.other_id).name}
      last={lastText(r)} at={r.last_at} unread={r.unread} onOpen={() => openDm(r.other_id)} onHold={holdRow(r.conv)} />;
    if (r.kind === 'group') return <Row key={r.conv} attr={r.conv} logo={<span className="msg-group-ico" aria-hidden="true">{(r.name || '?').slice(0, 1).toUpperCase()}</span>} name={r.name} sub="GROUP"
      last={lastText(r)} at={r.last_body ? r.last_at : null} unread={r.unread} onOpen={() => openGroup(r)} onHold={master ? null : holdRow(r.conv)} />;
    return null;
  };

  return (
    <section className="msg" data-screen="messages">
      <h2 className="nb-title"><span>MESSAGES</span></h2>
      {(role === 'owner' || master) && (
        <div className="msg-switch" data-member-dms={d.dmsOn ? 'on' : 'off'}>
          <YesNo label="MEMBER-TO-MEMBER MESSAGES" on={d.dmsOn} onSet={(v) => { if (v !== d.dmsOn) setDms(v); }} attr="member-dms"
            hint={d.dmsOn ? 'Members can message each other privately.' : 'Members can message the owner and staff, but not each other.'} />
        </div>
      )}
      {!master && <Contacts people={contacts} onPick={(p) => openDm(p.id)} />}
      {master && <p className="nb-hint msg-master-note" data-master-note="1">You can read every conversation in {studio.name}, but you can’t send here.</p>}

      {panel === 'new-group' && <NewGroup people={inStudio} me={me} say={say} onCancel={() => setPanel('')}
        onMade={(g) => { setPanel(''); say('Group made'); setOpen({ c: { kind: 'group', groupId: g.id, createdBy: g.created_by }, title: g.name, sub: 'GROUP' }); }} />}

      <div className="msg-rows" data-msg-rows="1">
        {mineStudio && <Row attr="studio" pinned logo={studioLogo(44)} name={studio.name} sub="STUDIO" last={lastText(mineStudio)} at={isHidden(mineStudio) ? null : mineStudio.last_at}
          unread={mineStudio.unread} onOpen={() => openStudio(me)} onHold={mineStudio.last_at ? holdRow('studio') : null} />}
        {staffRow && <Row attr="staff" logo={studioLogo(44)} name="STAFF CHAT" sub="OWNER + STAFF" last={lastText(staffRow)} at={isHidden(staffRow) ? null : staffRow.last_at}
          unread={staffRow.unread} onOpen={openStaff} onHold={!master && staffRow.last_at ? holdRow('staff') : null} />}
        {rows.map(rowFor)}
        {rows.length === 0 && !mineStudio && <p className="muted msg-none" data-msg-none="1">{master ? 'No conversations yet.' : 'No conversations yet. Tap someone above to start one.'}</p>}
      </div>

      <div className="msg-tools">
        {team && panel !== 'new-group' && <button type="button" className="msg-pillbtn" onClick={() => setPanel('new-group')} data-action="new-group">+ NEW GROUP</button>}
        {master && <button type="button" className="msg-pillbtn" onClick={() => (panel === 'all-dms' ? setPanel('') : openAllDms())} data-action="view-all-dms">{panel === 'all-dms' ? 'HIDE 1-TO-1s' : 'VIEW ALL 1-TO-1s'}</button>}
      </div>
      {panel === 'all-dms' && (
        <div className="msg-rows" data-all-dms="1">
          {allDms === null && <p className="muted small">Loading…</p>}
          {allDms && allDms.length === 0 && <p className="muted small" data-all-dms-none="1">No 1-to-1 messages in {studio.name}.</p>}
          {(allDms || []).map((x) => (
            <Row key={x.pair_key} attr={'all:' + x.pair_key}
              logo={<span className="msg-pair">{[x.a, x.b].map((id) => <Circle key={id} path={person(id).photo} name={person(id).name} size={26} attr="pair" />)}</span>}
              name={person(x.a).name + ' & ' + person(x.b).name} sub={x.n + (Number(x.n) === 1 ? ' MESSAGE' : ' MESSAGES')}
              last={firstName(person(x.last_sender).name) + ': ' + x.last_body} at={x.last_at} unread={0}
              onOpen={() => setOpen({ c: { kind: 'dm', a: x.a, b: x.b, masterView: true }, title: person(x.a).name + ' & ' + person(x.b).name, sub: 'PRIVATE · READ ONLY', pair: [x.a, x.b] })} />
          ))}
        </div>
      )}
      {sheet && <Sheet rows={sheet} onClose={() => setSheet(null)} />}
      {toast && <div className="nb-toast" role="status" data-toast="1">{toast}</div>}
    </section>
  );
}
