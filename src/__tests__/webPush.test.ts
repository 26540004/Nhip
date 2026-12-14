import {
  b64u,
  encryptPayload,
  fromB64u,
  generateVapidKeys,
  isPushEndpoint,
  sendWebPush,
  vapidAuthorization,
} from '../../supabase/functions/_shared/web-push.ts';

// RFC 8291, Appendix A.
const RFC = {
  plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  header: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  ciphertext: '8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ',
};

describe('web push (RFC 8291 / 8292)', () => {
  it('encrypts exactly like the RFC 8291 test vector', async () => {
    const out = await encryptPayload(
      fromB64u(RFC.plaintext),
      { p256dh: RFC.uaPublic, auth: RFC.auth },
      { serverPublic: fromB64u(RFC.asPublic), serverPrivate: fromB64u(RFC.asPrivate), salt: fromB64u(RFC.salt) },
    );
    const header = fromB64u(RFC.header);
    expect(header.length).toBe(86);
    expect(b64u(out.slice(0, 86))).toBe(RFC.header);
    expect(b64u(out.slice(86))).toBe(RFC.ciphertext);
  });

  it('uses a fresh key and salt for every real message', async () => {
    const a = await encryptPayload(new Uint8Array([1, 2, 3]), { p256dh: RFC.uaPublic, auth: RFC.auth });
    const b = await encryptPayload(new Uint8Array([1, 2, 3]), { p256dh: RFC.uaPublic, auth: RFC.auth });
    expect(b64u(a.slice(0, 16))).not.toBe(b64u(b.slice(0, 16)));
    expect(a.length).toBe(16 + 4 + 1 + 65 + 3 + 1 + 16); // header + data + delimiter + GCM tag
  });

  it('signs a VAPID JWT the push service can verify', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    const vapid = { publicKey: b64u(pub), privateKey: jwk.d!, subject: 'https://nhip.example' };
    const h = await vapidAuthorization('https://web.push.apple.com/QGuQyavXutnMH', vapid, Date.parse('2026-11-29T00:00:00Z'));
    const [, t, k] = h.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(k).toBe(vapid.publicKey);
    const [hd, cl, sig] = t!.split('.');
    const claims = JSON.parse(new TextDecoder().decode(fromB64u(cl!)));
    expect(claims).toEqual({
      aud: 'https://web.push.apple.com',
      exp: Date.parse('2026-11-29T12:00:00Z') / 1000,
      sub: 'https://nhip.example',
    });
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      kp.publicKey,
      fromB64u(sig!) as Uint8Array<ArrayBuffer>,
      new TextEncoder().encode(`${hd}.${cl}`),
    );
    expect(ok).toBe(true);
  });

  it('makes its own VAPID key pair that signs tokens the push service can verify', async () => {
    const made = await generateVapidKeys();
    expect(fromB64u(made.publicKey)).toHaveLength(65);
    expect(fromB64u(made.privateKey)).toHaveLength(32);
    expect((await generateVapidKeys()).publicKey).not.toBe(made.publicKey);
    const h = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', { ...made, subject: 'https://nhip.example' }, Date.now());
    const [, t] = h.match(/^vapid t=([^,]+), k=(.+)$/)!;
    const [hd, cl, sig] = t!.split('.');
    const key = await crypto.subtle.importKey(
      'raw',
      fromB64u(made.publicKey) as Uint8Array<ArrayBuffer>,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      fromB64u(sig!) as Uint8Array<ArrayBuffer>,
      new TextEncoder().encode(`${hd}.${cl}`),
    );
    expect(ok).toBe(true);
  });

  it('posts the encrypted message and reports expired subscriptions', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
    const vapid = {
      publicKey: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))),
      privateKey: (await crypto.subtle.exportKey('jwk', kp.privateKey)).d!,
      subject: 'https://nhip.example',
    };
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: calls.length === 1 ? 201 : 410 });
    }) as unknown as typeof fetch;
    const sub = { endpoint: 'https://web.push.apple.com/abc', p256dh: RFC.uaPublic, auth: RFC.auth };
    expect(await sendWebPush(sub, { title: 'T', body: 'B', url: 'nhip://brief' }, vapid, { fetchFn })).toEqual({
      ok: true,
      gone: false,
      status: 201,
    });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(headers.Authorization).toMatch(/^vapid t=/);
    expect(await sendWebPush(sub, { title: 'T', body: 'B', url: '/' }, vapid, { fetchFn })).toMatchObject({ gone: true });
    expect(
      await sendWebPush({ ...sub, endpoint: 'http://evil.local/x' }, { title: 'T', body: 'B', url: '/' }, vapid, { fetchFn }),
    ).toMatchObject({ ok: false, gone: true });
    expect(calls).toHaveLength(2);
    expect(
      await sendWebPush({ ...sub, endpoint: 'https://attacker.example/x' }, { title: 'T', body: 'B', url: '/' }, vapid, { fetchFn }),
    ).toMatchObject({ ok: false });
    expect(calls).toHaveLength(2); // never posted
  });

  it('only accepts real push services as endpoints', () => {
    expect(isPushEndpoint('https://web.push.apple.com/QG')).toBe(true);
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com.evil.io/x')).toBe(false);
    expect(isPushEndpoint('http://web.push.apple.com/x')).toBe(false);
    expect(isPushEndpoint('http://127.0.0.1:8099/wp/1', ['http://127.0.0.1:8099'])).toBe(true);
  });
});
