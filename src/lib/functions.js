export function netlifyFunctionUrl(name) {
  const base = import.meta.env.VITE_FUNCTIONS_BASE_URL;
  if (base) return `${String(base).replace(/\/$/, '')}/${name}`;
  return `/.netlify/functions/${name}`;
}
