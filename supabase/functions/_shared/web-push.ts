/**
 * Web Push for the installed web app (iPhone Home Screen, Chrome/Edge), WebCrypto only so it runs
 * in Deno (Edge Functions) and Node/Jest alike. No Apple Developer Program needed.
 *  - Payload encryption: RFC 8291 (aes128gcm, RFC 8188), verified against RFC 8291 Appendix A.
 *  - Sender identity: VAPID, RFC 8292 (ES256 JWT).
 * Keys: VAPID public key (65-byte uncompressed point) and private key (32-byte scalar), both
 * base64url. push-dispatch makes them on its first run (`generateVapidKeys`, private key kept in
 * Vault); VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY secrets, when set, are used instead.
 */
const enc = new TextEncoder();

export function b64u(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64u(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
// TS 5.7+/6: WebCrypto wants ArrayBuffer-backed views.
const buf = (u: Uint8Array) => u as Uint8Array<ArrayBuffer>;

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', buf(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, buf(data)));
}

/** A fresh VAPID key pair (P-256): public = raw 65-byte point, private = 32-byte scalar (base64url). */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const { d } = await crypto.subtle.exportKey('jwk', kp.privateKey);
  if (!d) throw new Error('vapid: no private scalar');
  return { publicKey: b64u(pub), privateKey: d };
}

/** JWK for a P-256 key from its raw public point (65 bytes) and, optionally, private scalar. */
function p256Jwk(pub: Uint8Array, d?: Uint8Array): JsonWebKey {
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('bad P-256 public key');
  return { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ...(d ? { d: b64u(d) } : {}), ext: true };
}

export interface Subscription {
  endpoint: string;
  p256dh: string; // user agent public key, base64url
  auth: string; // auth secret, base64url
}

/**
 * Encrypt one push message (single record). `serverKeys`/`salt` are only for the RFC test
 * vector; normally a fresh ephemeral key pair and random salt are used for every message.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  sub: Pick<Subscription, 'p256dh' | 'auth'>,
  testing?: { serverPublic: Uint8Array; serverPrivate: Uint8Array; salt: Uint8Array },
): Promise<Uint8Array> {
  const uaPublic = fromB64u(sub.p256dh);
  const authSecret = fromB64u(sub.auth);
  let asPublic: Uint8Array;
  let asPrivate: CryptoKey;
  if (testing) {
    asPublic = testing.serverPublic;
    asPrivate = await crypto.subtle.importKey(
      'jwk',
      p256Jwk(testing.serverPublic, testing.serverPrivate),
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      ['deriveBits'],
    );
  } else {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    asPrivate = kp.privateKey;
  }
  const salt = testing?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const uaKey = await crypto.subtle.importKey('jwk', p256Jwk(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPrivate, 256));

  const prkKey = await hmac(authSecret, ecdh);
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt']);
  const padded = concat(plaintext, new Uint8Array([2])); // last (only) record delimiter
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce) }, key, buf(padded)));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ct);
}

/** VAPID Authorization header for an endpoint (RFC 8292). `subject` is a URL or mailto:. */
export async function vapidAuthorization(
  endpoint: string,
  vapid: { publicKey: string; privateKey: string; subject: string },
  now = Date.now(),
): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })));
  const pub = fromB64u(vapid.publicKey);
  const key = await crypto.subtle.importKey(
    'jwk',
    p256Jwk(pub, fromB64u(vapid.privateKey)),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  // WebCrypto ECDSA signatures are raw r‖s (64 bytes) — exactly what JWS ES256 wants.
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(enc.encode(`${header}.${claims}`))));
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`;
}

/** Push services browsers actually use. The endpoint comes from the client, so never post elsewhere. */
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[\w-]+\.notify\.windows\.com$/,
];

export function isPushEndpoint(endpoint: string, extraOrigins: readonly string[] = []): boolean {
  try {
    const u = new URL(endpoint);
    if (extraOrigins.includes(u.origin)) return true;
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export interface WebPushMessage {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/** Send one notification. `gone` = the subscription no longer exists (delete it). */
export async function sendWebPush(
  sub: Subscription,
  msg: WebPushMessage,
  vapid: { publicKey: string; privateKey: string; subject: string },
  opts: { ttlSeconds?: number; fetchFn?: typeof fetch; extraOrigins?: readonly string[] } = {},
): Promise<{ ok: boolean; gone: boolean; status: number }> {
  // Only real push services (Apple, Google, Mozilla, Microsoft); anything else is dropped.
  if (!isPushEndpoint(sub.endpoint, opts.extraOrigins)) return { ok: false, gone: true, status: 0 };
  const body = await encryptPayload(enc.encode(JSON.stringify(msg)), sub);
  const res = await (opts.fetchFn ?? fetch)(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(opts.ttlSeconds ?? 3600),
      Urgency: 'high',
    },
    body: buf(body),
  });
  return { ok: res.ok, gone: res.status === 404 || res.status === 410, status: res.status };
}
