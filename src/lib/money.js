// Prices on screen. The DATABASE works out the real totals when a form is sent (_quote in 0004); this only shows
// the same sums while someone is filling the form in. All prices EXCLUDE GST; GST is added on top.
export const ADDON_LABELS = {
  messages: 'Private messages',
  bookings: 'Bookings (classes, wellness, my bookings, calendar)',
  personal_workouts: 'Personal workouts',
  strength_conditioning: 'Strength & conditioning',
  challenge: 'Challenge',
};
export const cur = (c) => (String(c || '').toUpperCase() === 'AUD' ? 'A$' : 'NZ$');
export const money = (n, c) => cur(c) + Number(n || 0).toFixed(2);

const utc = (d) => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const addDays = (d, n) => new Date(utc(d) + n * 864e5).toISOString().slice(0, 10);
const addMonths = (d, n) => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); const x = new Date(Date.UTC(y, m - 1 + n, dd)); return x.toISOString().slice(0, 10); };

// "5 April 2027"
export function day(d) {
  if (!d) return '';
  try { return new Date(utc(d) + 12 * 36e5).toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  catch (e) { return String(d); }
}

// Same sums as the database's _quote(): weekly price, weeks, total, GST, payment schedule.
export function quote(prices, addons, start, end, freq) {
  if (!prices || !start || !end || utc(end) < utc(start)) return null;
  let weeklyC = Math.round(Number(prices.base || 0) * 100);
  const lines = [{ item: 'base', weekly: Number(prices.base || 0) }];
  for (const a of addons || []) {
    const p = prices.addons && prices.addons[a];
    if (p == null) continue;
    weeklyC += Math.round(Number(p) * 100); lines.push({ item: a, weekly: Number(p) });
  }
  const days = Math.round((utc(end) - utc(start)) / 864e5) + 1;
  const weeks = Math.ceil(days / 7);
  const [y1, m1, d1] = start.split('-').map(Number), [y2, m2, d2] = end.split('-').map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0) + 1;
  const totalC = weeklyC * weeks, rate = Number(prices.gst || 0), gstC = Math.round(totalC * rate / 100);
  const n = freq === 'weekly' ? weeks : freq === 'fortnightly' ? Math.ceil(days / 14) : freq === 'monthly' ? months : 1;
  const instC = Math.floor(totalC / n), lastC = totalC - instC * (n - 1);
  const schedule = [];
  for (let i = 0; i < n; i++) {
    const d = freq === 'weekly' ? addDays(start, 7 * i) : freq === 'fortnightly' ? addDays(start, 14 * i) : freq === 'monthly' ? addMonths(start, i) : start;
    schedule.push({ n: i + 1, date: d, amount: (i === n - 1 ? lastC : instC) / 100 });
  }
  return { currency: prices.currency, gst_rate: rate, lines, weekly: weeklyC / 100, weeks, total: totalC / 100, gst: gstC / 100,
    total_incl: (totalC + gstC) / 100, frequency: freq, instalments: n, instalment: instC / 100, last: lastC / 100, schedule };
}

export const todayIn = (country) => {
  try { return new Date().toLocaleDateString('en-CA', { timeZone: country === 'au' ? 'Australia/Sydney' : 'Pacific/Auckland' }); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
};
export { addDays };
