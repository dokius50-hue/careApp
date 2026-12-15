import { createClient } from '@neon/neon-js/supabase';
import { debugLog } from './debugLog.js';

const AUTH_URL = import.meta.env.VITE_NEON_AUTH_BASE_URL;
const DATA_API_URL = import.meta.env.VITE_NEON_DATA_API_URL;

debugLog('supabase.js:env', 'env_check', { hasAuth: !!AUTH_URL, hasDataApi: !!DATA_API_URL }, 'H1');

if (!AUTH_URL || !DATA_API_URL) {
  // eslint-disable-next-line no-console
  console.warn('Neon Auth or Data API URL missing. Set VITE_NEON_AUTH_BASE_URL and VITE_NEON_DATA_API_URL in .env.');
}

// Kept as `supabase` so existing .from() / .auth / .rpc() call sites stay the same.
export const supabase = createClient({
  auth: { url: AUTH_URL || 'https://invalid.local/auth' },
  dataApi: { url: DATA_API_URL || 'https://invalid.local/rest/v1' }
});

debugLog('supabase.js:init', 'neon_client_created', {}, 'H2');

export function getBetterAuth() {
  return typeof supabase.auth.getBetterAuthInstance === 'function'
    ? supabase.auth.getBetterAuthInstance()
    : null;
}
