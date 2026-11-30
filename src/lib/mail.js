// The email server function (platform-mail, Step 3b). It checks who's calling itself; this just sends the request
// with the signed-in person's login (or none) and turns any failure into a plain message.
import { sb } from './sb.js';

export async function mail(action, body = {}) {
  try {
    const { data, error } = await sb.functions.invoke('platform-mail', { body: { action, ...body } });
    if (error) {
      let m = 'The email server didn’t answer. Try again.';
      try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) { /* keep the plain message */ }
      return { ok: false, error: m };
    }
    return data || { ok: false, error: 'No answer' };
  } catch (e) {
    return { ok: false, error: 'No connection. Check your internet and try again.' };
  }
}
