// PROFILE: your own name, phone and circle photo. Your email is your login, so it shows but can't be changed here.
import { useState } from 'react';
import { sb, call } from '../lib/sb.js';
import { uploadImage, removeImage } from '../lib/images.js';
import { Circle, Icon } from '../components/bits.jsx';
import MyForm from './MyForm.jsx';

export default function Profile({ profile, onBack, onSaved }) {
  const [name, setName] = useState(profile.name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function save(changes) {
    setBusy(true); setMsg('');
    const { data, error } = await call(sb.from('profiles').update(changes).eq('id', profile.id).select('id,email,name,phone,photo').maybeSingle());
    setBusy(false);
    if (error || !data) { setMsg(error || 'Not saved. Try again.'); return null; }
    onSaved(data); setMsg('Saved ✓');
    return data;
  }
  async function pickPhoto(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    setBusy(true); setMsg('');
    try {
      const old = profile.photo;
      const path = await uploadImage(`people/${profile.id}`, 'photo', f, 600);
      const saved = await save({ photo: path });
      if (saved && old && old !== path) removeImage(old);
    } catch (err) { setMsg(err.message || 'Upload failed'); setBusy(false); }
  }

  return (
    <section className="card" data-screen="profile">
      <button className="back" onClick={onBack} data-action="back"><Icon name="back" /> BACK</button>
      <h2 className="section-title">PROFILE</h2>
      <div className="profile-photo">
        <Circle path={profile.photo} name={name || profile.email} size={96} attr="profile-photo" />
        <label className="btn btn-ghost">CHANGE PHOTO<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pickPhoto} data-input="photo" /></label>
      </div>
      <label className="field"><span>NAME</span><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} data-input="name" /></label>
      <label className="field"><span>PHONE</span><input value={phone} maxLength={40} inputMode="tel" onChange={(e) => setPhone(e.target.value)} data-input="phone" /></label>
      <label className="field"><span>EMAIL (YOUR LOGIN)</span><input value={profile.email} readOnly disabled /></label>
      {msg && <p className="form-msg" role="status" data-profile-msg="1">{msg}</p>}
      <button className="btn btn-wide" disabled={busy} onClick={() => save({ name: name.trim().slice(0, 120), phone: phone.trim().slice(0, 40) })} data-action="save-profile">SAVE</button>
      <MyForm />
    </section>
  );
}
