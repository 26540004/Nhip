// Generate VAPID keys for web push (run once, keep the private key secret):
//   node scripts/vapid-keys.mjs
// Then: npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=https://<your-web-app>
// and put the PUBLIC key in the web app env: EXPO_PUBLIC_VAPID_PUBLIC_KEY=…
const b64u = (u) => Buffer.from(u).toString('base64url');
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
const { d } = await crypto.subtle.exportKey('jwk', kp.privateKey);
console.log(`VAPID_PUBLIC_KEY=${b64u(pub)}`);
console.log(`VAPID_PRIVATE_KEY=${d}`);
console.log('\nPublic key also goes in the app: EXPO_PUBLIC_VAPID_PUBLIC_KEY (public by design).');
console.log('Never put VAPID_PRIVATE_KEY in the app, .env for Expo, or git.');
