// The POWERED BY footer. Sam, 30 Nov: ONE fixed website, no rotating, POWERED BY and the website centred and in the
// same colour, sitting on the black just above the nav bar. The website is the master's setting: the FIRST entry of
// platform_settings.footer_links (readable signed out, so the sign-in page has it too). Studios can't change it.
// Also the ↻ refresh button on the right, like Team 365 / The Complete Player (pull-down doesn't always refresh on
// iPhones, especially from the home screen).
import { useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';

export const DEFAULT_SITE = { name: 'WWW.LAMONTCOLLECTIVE.COM', url: 'https://www.lamontcollective.com' };
export const okUrl = (u) => /^https?:\/\/[^\s/?#.]+\.[^\s/?#]{2,}($|[/?#])/i.test(String(u || ''));

// ONE read per page load, shared by everything that needs it (footer, starting colour). `links` = the whole saved list
// (the master's editor keeps entries 2+ as they are); `site` = the one shown.
let loading = null;
const listeners = new Set();
function loadFooter() {
  if (!loading) {
    loading = (async () => {
      const { data } = await call(sb.from('platform_settings').select('key,value').in('key', ['footer_links', 'default_accent']));
      const m = {}; (data || []).forEach((r) => { m[r.key] = r.value; });
      const links = Array.isArray(m.footer_links) ? m.footer_links : [];
      const first = links[0];
      const site = first && first.name && okUrl(first.url) ? { name: String(first.name), url: String(first.url) } : DEFAULT_SITE;
      return { links, site, accent: typeof m.default_accent === 'string' ? m.default_accent : '' };
    })();
  }
  return loading;
}
export const footerSettings = loadFooter;

// MASTER: change the website. Saves it as the first entry of footer_links and updates every footer on screen.
export async function saveFooterSite(name, url) {
  const cfg = await loadFooter();
  const site = { name: String(name).trim().toUpperCase(), url: String(url).trim() };
  const links = [{ ...(cfg.links[0] || {}), ...site, after: '', on: true }, ...cfg.links.slice(1)];
  const r = await call(sb.from('platform_settings').update({ value: links, updated_at: new Date().toISOString() }).eq('key', 'footer_links').select('key'));
  if (r.error || !r.data || !r.data.length) return r.error || 'Not saved. Try again.';
  loading = Promise.resolve({ ...cfg, links, site });
  listeners.forEach((f) => f(site));
  return '';
}

function Refresh() {
  const [spin, setSpin] = useState(false);
  return (
    <button type="button" className={'refresh-btn' + (spin ? ' spin' : '')} aria-label="Refresh" title="Refresh" data-action="refresh"
      onClick={() => { if (spin) return; setSpin(true); setTimeout(() => { try { window.location.reload(); } catch (e) { setSpin(false); } }, 250); }}>
      <span>{'↻'}</span>
    </button>
  );
}

// left = what sits on the LEFT of the line (the page's (i) guide), matching the ↻ on the right.
export default function Footer({ left }) {
  const [site, setSite] = useState(null);
  useEffect(() => {
    let live = true;
    loadFooter().then((c) => { if (live) setSite(c.site); });
    const f = (s) => setSite(s); listeners.add(f);
    return () => { live = false; listeners.delete(f); };
  }, []);
  const s = site || DEFAULT_SITE;
  return (
    <footer className="app-footer" data-powered-by="1">
      {left && <span className="foot-left">{left}</span>}
      <span className="pb-line" data-footer-row="1">POWERED BY <a href={s.url} target="_blank" rel="noopener noreferrer" data-footer-link={s.name}>{s.name}</a></span>
      <Refresh />
    </footer>
  );
}
