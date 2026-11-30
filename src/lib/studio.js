// Which studio this phone is in. Saved on the device (like TCP's team), sent with every database request.
const KEY = 'tp-studio';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let current = '';
try { const v = localStorage.getItem(KEY) || ''; if (UUID.test(v)) current = v; } catch (e) { /* private mode */ }

export const getStudioId = () => current;

export function setStudioId(id) {
  current = UUID.test(id || '') ? id : '';
  try { if (current) localStorage.setItem(KEY, current); else localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

// Switching studio: save it and start the app again, so nothing from the last studio is left on screen.
export function switchStudio(id) {
  setStudioId(id);
  window.location.reload();
}
