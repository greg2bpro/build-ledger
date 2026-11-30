// Only the owner's Google account may use this app.
//
// The allowed account is stored here as a one-way scrambled fingerprint (SHA-256),
// not as the email address itself, because this code is public.
// To allow another account, run in a terminal:
//   node -e "console.log(require('crypto').createHash('sha256').update('build-ledger-owner:'+process.argv[1].trim().toLowerCase()).digest('hex'))" you@gmail.com
// and add the output to the list below.
export const ALLOWED = [
  'eb42d3752b65d96f04defee473409a2ff863646062b185095a16917fe39b09ec',
];

export async function fingerprint(email) {
  const data = new TextEncoder().encode('build-ledger-owner:' + String(email).trim().toLowerCase());
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function isAllowed(email) {
  if (!ALLOWED.length) return true; // no owner set yet
  return ALLOWED.includes(await fingerprint(email));
}
