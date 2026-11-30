// Images live in the PRIVATE bucket studio-images:
//   studios/<studio id>/...  the studio's logo and background (the owner uploads; its approved people see them)
//   people/<user id>/...     a person's circle photo (they upload their own)
// The page gets a short-lived signed link to show each one.
import { sb } from './sb.js';
import { IMAGE_BUCKET } from '../config.js';

const cache = new Map();

export async function imageUrl(path) {
  if (!path) return '';
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  try {
    const { data, error } = await sb.storage.from(IMAGE_BUCKET).createSignedUrl(path, 3600);
    if (error || !data) return '';
    cache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
    return data.signedUrl;
  } catch (e) { return ''; }
}

// Shrink a picked photo in the browser before upload (phones take huge photos), always as JPEG.
export function shrink(file, maxSide) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(new Error('Pick a photo (JPG, PNG or WebP)')); return; }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that photo'))), 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo')); };
    img.src = url;
  });
}

// Upload to folder/name-<time>.jpg (a new name each time, so phones never show an old copy). Returns the path.
export async function uploadImage(folder, name, file, maxSide) {
  const blob = await shrink(file, maxSide);
  const path = `${folder}/${name}-${Date.now()}.jpg`;
  const { error } = await sb.storage.from(IMAGE_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message || 'Upload failed');
  return path;
}

export async function removeImage(path) {
  if (!path) return;
  try { await sb.storage.from(IMAGE_BUCKET).remove([path]); cache.delete(path); } catch (e) { /* an old file left behind is harmless */ }
}
