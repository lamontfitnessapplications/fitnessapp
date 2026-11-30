// What a studio's nav shows. The notice board is every studio's; the rest appear only when the master has switched
// that add-on on for the studio. Progress comes with EITHER workouts add-on (once, even with both).
// built: false = shows as COMING SOON (greyed, can't be opened) until its step is built.
export const ADDONS = [
  { id: 'messages', label: 'Private messages' },
  { id: 'bookings', label: 'Bookings (classes, wellness, my bookings, calendar)' },
  { id: 'personal_workouts', label: 'Personal workouts' },
  { id: 'strength_conditioning', label: 'Strength & conditioning' },
  { id: 'challenge', label: 'Challenge' },
  { id: 'subscriptions_details', label: 'Subscriptions / Details' },
];

// Sam, 30 Nov (like Team 365): BOOKINGS and WORKOUTS are pop-ups. BOOKINGS → MY BOOKINGS, CLASSES, WELLNESS.
// WORKOUTS → PERSONAL WORKOUTS (add-on 3), STRENGTH & CONDITIONING (add-on 4), PROGRESS (with either). A tab whose
// pop-up would have only one choice skips the pop-up. MESSAGES stays on the bar for now (Sam).
// Each tab: { id, label, icon, built, menu? }. A pop-up choice: { id, label, built }.
export function navSections(addons) {
  const on = (id) => !!(addons && addons[id]);
  const list = [{ id: 'notice', label: 'NOTICE BOARD', icon: 'notice', built: true }];   // Step 4 (30 Nov): built
  if (on('messages')) list.push({ id: 'messages', label: 'MESSAGES', icon: 'messages', built: true });   // Step 5 (30 Nov): built
  if (on('bookings')) list.push({ id: 'bookings', label: 'BOOKINGS', icon: 'bookings', built: false, menu: [
    { id: 'my-bookings', label: 'MY BOOKINGS', built: false },
    { id: 'classes', label: 'CLASSES', built: false },
    { id: 'wellness', label: 'WELLNESS', built: false },
  ] });
  const wk = [];
  if (on('personal_workouts')) wk.push({ id: 'personal-workouts', label: 'PERSONAL WORKOUTS', built: false });
  if (on('strength_conditioning')) wk.push({ id: 'sc', label: 'STRENGTH & CONDITIONING', built: false });
  if (wk.length) wk.push({ id: 'progress', label: 'PROGRESS', built: false });
  if (wk.length) list.push({ id: 'workouts', label: 'WORKOUTS', icon: 'workouts', built: false, menu: wk });
  if (on('challenge')) list.push({ id: 'challenge', label: 'CHALLENGE', icon: 'challenge', built: false });
  if (on('subscriptions_details')) list.push({ id: 'details', label: 'DETAILS', icon: 'details', built: false });
  return list.map((t) => (t.menu && t.menu.length < 2 ? { ...t, menu: undefined, id: t.menu[0] ? t.menu[0].id : t.id, label: t.menu[0] ? t.menu[0].label : t.label } : t));
}
// What's on screen: a tab, or a choice inside a tab's pop-up. Returns { tab, page } (page = the tab or the choice).
export function findPage(tabs, id) {
  for (const t of tabs) {
    if (t.id === id) return { tab: t, page: t.menu ? t.menu[0] : t };
    const c = t.menu && t.menu.find((m) => m.id === id);
    if (c) return { tab: t, page: c };
  }
  return { tab: tabs[0], page: tabs[0] };
}
