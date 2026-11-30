// STUDIO LOOK (the owner only; the master too): the studio's colour (pick a swatch or type a colour code), its
// background image and its circle logo. Saved in studio_settings (accent_color, background, background_y, logo).
// Sam, 30 Nov: the background can be REMOVED, and moved up or down (background_y, 0 = top … 100 = bottom; none = middle).
// A new background or REMOVE deletes the old file from storage straight away.
import { useEffect, useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { cleanHex, applyAccent } from '../lib/theme.js';
import { uploadImage, removeImage, imageUrl } from '../lib/images.js';
import { Circle, Icon } from '../components/bits.jsx';
import ColourPick from '../components/ColourPick.jsx';

export const bgY = (v) => { const n = Number(v); return isFinite(n) && v !== null && v !== '' ? Math.min(100, Math.max(0, Math.round(n))) : 50; };

export default function StudioLook({ studio, settings, onBack, onSaved }) {
  const [colour, setColour] = useState(cleanHex(settings.accent_color) || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [bgUrl, setBgUrl] = useState('');
  const [y, setY] = useState(bgY(settings.background_y));
  const savedY = bgY(settings.background_y);

  useEffect(() => {
    let live = true; setBgUrl('');
    if (settings.background) imageUrl(settings.background).then((u) => { if (live) setBgUrl(u); });
    return () => { live = false; };
  }, [settings.background]);
  useEffect(() => { setY(bgY(settings.background_y)); }, [settings.background_y]);

  async function put(key, value) {
    const { error } = await call(sb.from('studio_settings').upsert({ key, value }, { onConflict: 'studio_id,key' }));
    if (error) throw new Error(error);
  }
  async function drop(keys) {
    const { error } = await call(sb.from('studio_settings').delete().in('key', keys));
    if (error) throw new Error(error);
  }
  async function saveColour(hex) {
    const c = cleanHex(hex);
    if (!c) { setMsg('That isn’t a colour code. Use 6 characters like #9C7A3C.'); return; }
    setBusy(true); setMsg('');
    try { await put('accent_color', c); setColour(c); applyAccent(c); setMsg('Colour saved ✓'); await onSaved(); }
    catch (e) { setMsg(e.message || 'Not saved'); }
    setBusy(false);
  }
  async function pickImage(e, key, maxSide) {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    setBusy(true); setMsg('');
    try {
      const old = settings[key];
      const path = await uploadImage(`studios/${studio.id}`, key, f, maxSide);
      await put(key, path);
      if (key === 'background' && settings.background_y != null) await drop(['background_y']);   // a new picture starts in the middle
      if (old && old !== path) removeImage(old);
      setMsg((key === 'logo' ? 'Logo' : 'Background') + ' saved ✓');
      await onSaved();
    } catch (err) { setMsg(err.message || 'Upload failed'); }
    setBusy(false);
  }
  async function removeBackground() {
    if (!window.confirm('Remove the background?\n\nThe header goes back to plain. You can add a new one any time.')) return;
    setBusy(true); setMsg('');
    try {
      const old = settings.background;
      await drop(['background', 'background_y']);
      if (old) removeImage(old);
      setMsg('Background removed ✓');
      await onSaved();
    } catch (err) { setMsg(err.message || 'Not removed'); }
    setBusy(false);
  }
  async function savePosition() {
    setBusy(true); setMsg('');
    try { await put('background_y', y); setMsg('Position saved ✓'); await onSaved(); }
    catch (err) { setMsg(err.message || 'Not saved'); }
    setBusy(false);
  }

  return (
    <section className="card" data-screen="studio-look">
      <button className="back" onClick={onBack} data-action="back"><Icon name="back" /> BACK</button>
      <h2 className="section-title">STUDIO LOOK</h2>

      <h3 className="sub-title">COLOUR</h3>
      <ColourPick value={colour} busy={busy} onPick={saveColour} ids={{ swatch: 'data-swatch', input: 'hex', action: 'save-hex' }} />

      <h3 className="sub-title">BACKGROUND IMAGE</h3>
      {settings.background && (
        <>
          <div className="bg-preview" data-bg-preview="1" data-bg-y={y}
            style={bgUrl ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.25), rgba(0,0,0,.85)), url("${bgUrl}")`, backgroundPosition: `center ${y}%` } : undefined}>
            <Circle path={settings.logo} name={studio.name} size={40} attr="bg-preview-logo" /><span className="studio-name">{studio.name}</span>
          </div>
          <label className="field bg-move"><span>MOVE IT UP OR DOWN</span>
            <input type="range" min="0" max="100" step="1" value={y} disabled={busy} onChange={(e) => setY(Number(e.target.value))} data-input="background-y" /></label>
          <div className="bg-move-ends muted small"><span>TOP</span><span>BOTTOM</span></div>
        </>
      )}
      <div className="look-actions">
        <label className="btn btn-ghost">{settings.background ? 'CHANGE BACKGROUND' : 'ADD BACKGROUND'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pickImage(e, 'background', 1600)} data-input="background" /></label>
        {settings.background && y !== savedY && <button className="btn" disabled={busy} onClick={savePosition} data-action="save-background-y">SAVE POSITION</button>}
        {settings.background && <button className="btn btn-ghost" disabled={busy} onClick={removeBackground} data-action="remove-background">REMOVE</button>}
      </div>

      <h3 className="sub-title">STUDIO LOGO (CIRCLE)</h3>
      <div className="profile-photo">
        <Circle path={settings.logo} name={studio.name} size={72} attr="look-logo" />
        <label className="btn btn-ghost">CHANGE LOGO<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pickImage(e, 'logo', 600)} data-input="logo" /></label>
      </div>
      {msg && <p className="form-msg" role="status" data-look-msg="1">{msg}</p>}
    </section>
  );
}
