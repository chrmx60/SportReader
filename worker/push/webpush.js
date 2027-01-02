/** Web Push ohne Bibliothek: Verschlüsselung nach RFC 8291, Absender nach RFC 8292. Läuft in Cloudflare Workers und in Node. */
const bytes = (s) => new TextEncoder().encode(s);
export const encode = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const decode = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const EC = (name) => ({ name, namedCurve: 'P-256' });
const hkdf = async (salt, secret, info, length) =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), length * 8));

/** Text für genau ein Gerät verschlüsseln. `own` und `salt` gibt nur der Test vor. */
export async function seal(text, { p256dh, auth }, own, salt = crypto.getRandomValues(new Uint8Array(16))) {
  own ??= await crypto.subtle.generateKey(EC('ECDH'), true, ['deriveBits']);
  const theirs = decode(p256dh);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', own.publicKey));
  const peer = await crypto.subtle.importKey('raw', theirs, EC('ECDH'), false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, own.privateKey, 256));
  const secret = await hkdf(decode(auth), shared, join(bytes('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, bytes('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, secret, bytes('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(bytes(text), [2])));
  return join(salt, [0, 0, 16, 0, ours.length], ours, body);
}

/** Schlüsselpaar des Absenders, als Text speicherbar */
export async function newKeys() {
  const pair = await crypto.subtle.generateKey(EC('ECDSA'), true, ['sign', 'verify']);
  return { publicKey: encode(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}

/** Ausweis gegenüber dem Push-Dienst, zwölf Stunden gültig */
export async function authorize(endpoint, keys, subject, now = Date.now()) {
  const part = (o) => encode(bytes(JSON.stringify(o)));
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, EC('ECDSA'), false, ['sign']);
  return `vapid t=${text}.${encode(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(text)))}, k=${keys.publicKey}`;
}
