// The one Supabase connection. Every DATABASE request (/rest/v1/) carries the chosen studio in the x-studio-id header;
// the database only honours it if you really belong to that studio (current_studio_id(), Step 1). Storage and sign-in
// requests don't get the header (they don't need it, and the storage rules check membership themselves).
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { getStudioId } from './studio.js';

function studioFetch(input, init) {
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  const id = getStudioId();
  if (id && url.indexOf('/rest/v1/') !== -1) {
    const headers = new Headers((init && init.headers) || (typeof input !== 'string' && input.headers) || undefined);
    headers.set('x-studio-id', id);
    return fetch(input, { ...(init || {}), headers });
  }
  return fetch(input, init);
}

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'tp-auth' },
  global: { fetch: studioFetch },
});

// A database call that never throws: returns { data, error } with a plain message.
export async function call(promise) {
  try {
    const { data, error } = await promise;
    return { data, error: error ? (error.message || 'Something went wrong') : null };
  } catch (e) {
    return { data: null, error: (e && e.message) || 'No connection' };
  }
}
