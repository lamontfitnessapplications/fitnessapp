// The studio's colour → CSS variables. Text on top of the colour is black or white, whichever reads better.
const HEX = /^#[0-9a-f]{6}$/i;

export const isHex = (v) => HEX.test(String(v || '').trim());
export const cleanHex = (v) => {
  let s = String(v || '').trim();
  if (s && s[0] !== '#') s = '#' + s;
  if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return isHex(s) ? s.toUpperCase() : '';
};

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export const textOn = (hex) => (luminance(hex) > 0.35 ? '#000000' : '#FFFFFF');

// The MASTER's own fixed colour (Sam, 30 Nov: platform_settings.master_accent). Empty = follow the studio he's in.
// While it is set, every applyAccent call shows the master's colour instead; the colour the screen asked for is
// remembered so switching back to "follow" puts it straight back.
let fixed = '';
let wanted = '#9C7A3C';
function paint(c) {
  const r = document.documentElement.style;
  r.setProperty('--accent', c);
  r.setProperty('--on-accent', textOn(c));
  r.setProperty('--accent-soft', c + '33');
}
export function applyAccent(hex) {
  wanted = cleanHex(hex) || '#9C7A3C';
  paint(fixed || wanted);
  return wanted;
}
export function setFixedAccent(hex) {
  fixed = cleanHex(hex) || '';
  paint(fixed || wanted);
}
export const fixedAccent = () => fixed;

// The swatches an owner can pick from (they can also type any colour code).
export const SWATCHES = ['#9C7A3C', '#1D9BF0', '#8CC63E', '#E0A63A', '#CC3542', '#7B5CD6', '#1FB89A', '#F2F0EA', '#FF6B9A', '#3A7BD5'];
