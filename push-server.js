// NaijaOpportunity Web Push server code (concatenated into worker.js by build-worker.py).
// Subscriptions live in the PUSH_KV namespace. The VAPID private key is a Worker
// secret named VAPID_PRIVATE_JWK and is never included in this file.
const PUSH_SITE = 'https://naija-opportunity.islamicdailydrive.workers.dev';
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com'
];
const PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  '.notify.windows.com',
  '.push.apple.com'
];
let vapidKeyPromise = null;

function pushJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json;charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    }
  });
}
function b64url(bytes) {
  let binary = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, view.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function b64urlBytes(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url value');
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function concatBytes(parts) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
function validPushEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    return PUSH_HOSTS.includes(url.hostname) || PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
  } catch (e) { return false; }
}
function cleanPushPrefs(prefs) {
  prefs = prefs && typeof prefs === 'object' ? prefs : {};
  return {
    new: prefs.new !== false,
    closing: prefs.closing !== false,
    cats: String(prefs.cats || '').slice(0, 300)
  };
}
function validateSubscription(subscription) {
  if (!subscription || typeof subscription !== 'object') return null;
  const endpoint = String(subscription.endpoint || '');
  if (endpoint.length > 2048 || !validPushEndpoint(endpoint)) return null;
  try {
    const p256dh = b64urlBytes(subscription.keys && subscription.keys.p256dh);
    const auth = b64urlBytes(subscription.keys && subscription.keys.auth);
    if (p256dh.length !== 65 || p256dh[0] !== 4 || auth.length < 16 || auth.length > 64) return null;
  } catch (e) { return null; }
  return {
    endpoint,
    expirationTime: subscription.expirationTime || null,
    keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth }
  };
}
async function readPushJson(request) {
  const text = await request.text();
  if (text.length > 12000) throw new Error('Request too large');
  return text ? JSON.parse(text) : {};
}
function sameOriginRequest(request, url) {
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return false;
  const fetchSite = request.headers.get('sec-fetch-site');
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'same-site' || fetchSite === 'none';
}
async function handlePushApi(request, env, url) {
  if (!env.PUSH_KV) return pushJson({ ok: false, error: 'Phone notifications are not configured yet.' }, 503);
  if (request.method === 'GET' && url.pathname === '/api/push/health') {
    return pushJson({ ok: true, push: true, listings: PUSH_LISTINGS.length, vapidPublicKey: VAPID_PUBLIC_KEY });
  }
  if (request.method !== 'POST') return pushJson({ ok: false, error: 'Method not allowed.' }, 405);
  if (!sameOriginRequest(request, url)) return pushJson({ ok: false, error: 'Cross-site request rejected.' }, 403);
  let body;
  try { body = await readPushJson(request); }
  catch (e) { return pushJson({ ok: false, error: 'Invalid request.' }, 400); }

  if (url.pathname === '/api/push/subscribe') {
    const subscription = validateSubscription(body.subscription);
    if (!subscription) return pushJson({ ok: false, error: 'This browser gave an unsupported push subscription.' }, 400);
    const key = 'sub:' + await sha256Hex(subscription.endpoint);
    let existing = null;
    try { existing = JSON.parse(await env.PUSH_KV.get(key) || 'null'); } catch (e) {}
    const now = new Date().toISOString();
    const record = {
      subscription,
      prefs: cleanPushPrefs(body.prefs),
      createdAt: existing && existing.createdAt || now,
      updatedAt: now,
      lastTestAt: existing && existing.lastTestAt || null,
      sent: existing && Array.isArray(existing.sent) ? existing.sent.slice(-100) : []
    };
    await env.PUSH_KV.put(key, JSON.stringify(record));
    return pushJson({ ok: true, subscribed: true, prefs: record.prefs });
  }

  if (url.pathname === '/api/push/unsubscribe') {
    const endpoint = String(body.endpoint || '');
    if (!validPushEndpoint(endpoint)) return pushJson({ ok: false, error: 'Invalid subscription.' }, 400);
    await env.PUSH_KV.delete('sub:' + await sha256Hex(endpoint));
    return pushJson({ ok: true, subscribed: false });
  }

  if (url.pathname === '/api/push/test') {
    const endpoint = String(body.endpoint || '');
    if (!validPushEndpoint(endpoint)) return pushJson({ ok: false, error: 'Invalid subscription.' }, 400);
    const key = 'sub:' + await sha256Hex(endpoint);
    let record = null;
    try { record = JSON.parse(await env.PUSH_KV.get(key) || 'null'); } catch (e) {}
    if (!record) return pushJson({ ok: false, error: 'Turn phone notifications on first.' }, 404);
    const last = record.lastTestAt ? Date.parse(record.lastTestAt) : 0;
    if (Date.now() - last < 60000) return pushJson({ ok: false, error: 'Please wait one minute before another test.' }, 429);
    record.lastTestAt = new Date().toISOString();
    await env.PUSH_KV.put(key, JSON.stringify(record));
    const result = await sendPush(record, {
      title: 'Naija Opportunity notifications are on',
      body: 'You will get phone alerts for new verified opportunities and closing deadlines.',
      url: '/#alerts',
      tag: 'naija-push-test'
    }, env, 'high');
    if (result.status === 404 || result.status === 410) {
      await env.PUSH_KV.delete(key);
      return pushJson({ ok: false, error: 'This subscription has expired. Turn notifications on again.' }, 410);
    }
    if (!result.ok) return pushJson({ ok: false, error: 'The push service did not accept the test yet.', status: result.status }, 502);
    return pushJson({ ok: true, sent: true, status: result.status });
  }

  return pushJson({ ok: false, error: 'Not found.' }, 404);
}

async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, dataBytes));
}
async function hkdfExpand(prk, info, length) {
  const blocks = [];
  let previous = new Uint8Array(0);
  let produced = 0;
  for (let counter = 1; produced < length; counter++) {
    previous = await hmacSha256(prk, concatBytes([previous, info, new Uint8Array([counter])]));
    blocks.push(previous);
    produced += previous.length;
  }
  return concatBytes(blocks).slice(0, length);
}
async function encryptPushPayload(subscription, payloadText) {
  const uaPublic = b64urlBytes(subscription.keys.p256dh);
  const authSecret = b64urlBytes(subscription.keys.auth);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ephemeral = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey }, ephemeral.privateKey, 256
  ));
  const encoder = new TextEncoder();
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concatBytes([encoder.encode('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmacSha256(salt, ikm);
  const cek = await hkdfExpand(prk, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfExpand(prk, encoder.encode('Content-Encoding: nonce\0'), 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const plaintext = concatBytes([encoder.encode(payloadText), new Uint8Array([2])]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, plaintext
  ));
  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  return concatBytes([salt, recordSize, new Uint8Array([asPublic.length]), asPublic, ciphertext]);
}
async function vapidAuthorization(endpoint, env) {
  if (!env.VAPID_PRIVATE_JWK) throw new Error('VAPID secret missing');
  if (!vapidKeyPromise) {
    vapidKeyPromise = crypto.subtle.importKey(
      'jwk', JSON.parse(env.VAPID_PRIVATE_JWK),
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
    );
  }
  const key = await vapidKeyPromise;
  const header = b64url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(new TextEncoder().encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: PUSH_SITE + '/'
  })));
  const unsigned = header + '.' + claims;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned)
  );
  return 'vapid t=' + unsigned + '.' + b64url(signature) + ', k=' + VAPID_PUBLIC_KEY;
}
async function sendPush(record, payload, env, urgency = 'normal') {
  const body = await encryptPushPayload(record.subscription, JSON.stringify(payload));
  const topic = String(payload.tag || 'naija-opportunity').replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 32);
  const response = await fetch(record.subscription.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuthorization(record.subscription.endpoint, env),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: '86400',
      urgency,
      topic
    },
    body
  });
  return { ok: response.status >= 200 && response.status < 300, status: response.status };
}

function lagosToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + '-' + values.month + '-' + values.day;
}
function daysUntil(dateText, todayText) {
  if (!dateText) return null;
  return Math.round((Date.parse(dateText + 'T00:00:00Z') - Date.parse(todayText + 'T00:00:00Z')) / 86400000);
}
function listingId(listing) {
  return (listing.t + '|' + listing.u).toLowerCase();
}
function categoryMatches(listing, cats) {
  const terms = String(cats || '').split(',').map((term) => term.trim().toLowerCase()).filter(Boolean);
  if (!terms.length) return true;
  const haystack = (listing.c + ' ' + listing.t).toLowerCase();
  return terms.some((term) => haystack.includes(term) || term.includes(listing.c.toLowerCase()));
}
async function runPushCron(env) {
  if (!env.PUSH_KV || !env.VAPID_PRIVATE_JWK) return { ok: false, error: 'Push not configured' };
  const today = lagosToday();
  const currentIds = PUSH_LISTINGS.map(listingId);
  let seen = null;
  try { seen = JSON.parse(await env.PUSH_KV.get('state:seen-listings') || 'null'); } catch (e) {}
  const firstRun = !Array.isArray(seen);
  const seenSet = new Set(firstRun ? currentIds : seen);
  const events = [];

  if (!firstRun) {
    for (const listing of PUSH_LISTINGS) {
      if (!seenSet.has(listingId(listing))) {
        events.push({
          id: 'new:' + listingId(listing),
          kind: 'new',
          listing,
          payload: {
            title: 'New verified opportunity',
            body: listing.t + ' — ' + listing.dl,
            url: '/?opp=' + encodeURIComponent(listing.t) + '#opportunities',
            tag: 'naija-new-' + await sha256Hex(listingId(listing)).then((hex) => hex.slice(0, 16))
          }
        });
      }
    }
  }
  for (const listing of PUSH_LISTINGS) {
    const days = daysUntil(listing.deadline, today);
    if ([7, 3, 1, 0].includes(days)) {
      events.push({
        id: 'closing:' + listingId(listing) + ':' + listing.deadline + ':' + days,
        kind: 'closing',
        listing,
        payload: {
          title: days === 0 ? 'Closing today' : 'Closing in ' + days + (days === 1 ? ' day' : ' days'),
          body: listing.t + ' — ' + listing.dl + '. Apply only on the official link.',
          url: '/?opp=' + encodeURIComponent(listing.t) + '#opportunities',
          tag: 'naija-closing-' + await sha256Hex(listingId(listing)).then((hex) => hex.slice(0, 16))
        }
      });
    }
  }

  let cursor;
  let subscribers = 0;
  let sent = 0;
  let removed = 0;
  do {
    const page = await env.PUSH_KV.list({ prefix: 'sub:', cursor, limit: 1000 });
    cursor = page.list_complete ? undefined : page.cursor;
    for (const item of page.keys) {
      let record = null;
      try { record = JSON.parse(await env.PUSH_KV.get(item.name) || 'null'); } catch (e) {}
      if (!record || !validateSubscription(record.subscription)) continue;
      subscribers++;
      const prefs = cleanPushPrefs(record.prefs);
      const already = new Set(Array.isArray(record.sent) ? record.sent : []);
      const due = events.filter((event) =>
        !already.has(event.id) &&
        ((event.kind === 'new' && prefs.new) || (event.kind === 'closing' && prefs.closing)) &&
        categoryMatches(event.listing, prefs.cats)
      ).slice(0, 3);
      let changed = false;
      for (const event of due) {
        try {
          const result = await sendPush(record, event.payload, env, event.kind === 'closing' ? 'high' : 'normal');
          if (result.status === 404 || result.status === 410) {
            await env.PUSH_KV.delete(item.name);
            removed++;
            changed = false;
            break;
          }
          if (result.ok) {
            already.add(event.id);
            sent++;
            changed = true;
          }
        } catch (e) {
          // Leave the event unsent so a later run can retry.
        }
      }
      if (changed) {
        record.sent = Array.from(already).slice(-100);
        record.updatedAt = new Date().toISOString();
        await env.PUSH_KV.put(item.name, JSON.stringify(record));
      }
    }
  } while (cursor);

  await env.PUSH_KV.put('state:seen-listings', JSON.stringify(Array.from(new Set([...seenSet, ...currentIds]))));
  return { ok: true, today, firstRun, events: events.length, subscribers, sent, removed };
}
