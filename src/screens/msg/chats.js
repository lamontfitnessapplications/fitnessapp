// What each kind of conversation reads and writes (0011). A conversation is described by an object:
//   { kind: 'studio', memberId }            the member's conversation with the studio
//   { kind: 'dm', otherId }                 a 1-to-1 (pairKey worked out here)
//   { kind: 'dm', a, b, masterView: true }  the master reading someone else's 1-to-1 (read only)
//   { kind: 'group', groupId, name, createdBy }
//   { kind: 'staff' }                       the staff chat
import { sb } from '../../lib/sb.js';

export const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
export const convKey = (c, me) => (c.kind === 'studio' ? (c.memberId === me ? 'studio' : 'studio:' + c.memberId)
  : c.kind === 'dm' ? 'dm:' + (c.masterView ? pairKey(c.a, c.b) : pairKey(me, c.otherId))
  : c.kind === 'group' ? 'group:' + c.groupId : 'staff');

export function chatTable(c) {
  return { studio: 'studio_chat_messages', dm: 'direct_messages', group: 'chat_group_messages', staff: 'staff_chat_messages' }[c.kind];
}
const COLS = {
  studio: 'id,member_id,sender_id,from_staff,body,reply_to,reactions,edited_at,member_read_at,staff_read_at,staff_read_by,created_at',
  dm: 'id,pair_key,sender_id,recipient_id,body,reply_to,reactions,edited_at,read_at,created_at',
  group: 'id,group_id,sender_id,body,reply_to,reactions,edited_at,created_at',
  staff: 'id,sender_id,body,reply_to,reactions,edited_at,created_at',
};
// the newest `limit` messages, oldest first
export function loadMessages(c, me, limit) {
  let q = sb.from(chatTable(c)).select(COLS[c.kind]).order('created_at', { ascending: false }).limit(limit);
  if (c.kind === 'studio') q = q.eq('member_id', c.memberId);
  else if (c.kind === 'dm') q = q.eq('pair_key', c.masterView ? pairKey(c.a, c.b) : pairKey(me, c.otherId));
  else if (c.kind === 'group') q = q.eq('group_id', c.groupId);
  return q;
}
export function newRow(c, body, replyTo) {
  const base = { body, ...(replyTo ? { reply_to: replyTo } : {}) };
  if (c.kind === 'studio') return { ...base, member_id: c.memberId };
  if (c.kind === 'dm') return { ...base, recipient_id: c.otherId };
  if (c.kind === 'group') return { ...base, group_id: c.groupId };
  return base;
}
export function markRead(c) {
  if (c.masterView) return null;
  if (c.kind === 'studio') return sb.rpc('studio_chat_mark_read', { p_member: c.memberId });
  if (c.kind === 'dm') return sb.rpc('dm_mark_read', { p_other: c.otherId });
  if (c.kind === 'group') return sb.rpc('group_mark_read', { p_group: c.groupId });
  return sb.rpc('staff_chat_mark_read');
}
// The read receipt (Messenger style): under MY newest message the other side has read → { id, who, at }
export function receipt(c, msgs, me) {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.sender_id !== me) continue;
    if (c.kind === 'dm' && m.read_at) return { id: m.id, who: m.recipient_id, at: m.read_at };
    if (c.kind === 'studio') {
      if (!m.from_staff && m.staff_read_at) return { id: m.id, who: m.staff_read_by, at: m.staff_read_at };
      if (m.from_staff && m.member_read_at) return { id: m.id, who: m.member_id, at: m.member_read_at };
    }
  }
  return null;
}
