const crypto = require('crypto');
const { Buffer } = require('buffer');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (m) => new HttpError(400, m);
const forbidden = (m = 'Forbidden') => new HttpError(403, m);
const notFound = (m = 'Not found') => new HttpError(404, m);
const conflict = (m) => new HttpError(409, m);

// per-key async mutex (single-process safety for balance check -> post sequences)
const chains = new Map();
function withLock(key, fn) {
  const prev = chains.get(key) || Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  chains.set(key, tail);
  tail.then(() => {
    if (chains.get(key) === tail) chains.delete(key);
  });
  return run;
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// tiny TTL cache
function ttlCache(ms) {
  const m = new Map();
  return {
    get(k) {
      const e = m.get(k);
      if (e && e.exp > Date.now()) return e.v;
      m.delete(k);
      return undefined;
    },
    set(k, v) {
      m.set(k, { v, exp: Date.now() + ms });
      if (m.size > 500) m.delete(m.keys().next().value);
      return v;
    },
  };
}

async function fetchJson(url, opts = {}, timeoutMs = 12000) {
  const r = await fetchText(url, opts, timeoutMs, true);
  return JSON.parse(r);
}
async function fetchText(url, opts = {}, timeoutMs = 12000, throwOnHttp = true) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (!r.ok && throwOnHttp) throw new Error(`HTTP ${r.status} for ${url}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

function seal(plaintext, secret) {
  if (!plaintext) return '';
  const key = crypto.createHash('sha256').update(String(secret) + ':tm-seal').digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64url');
}

function unseal(token, secret) {
  if (!token) return '';
  const buf = Buffer.from(String(token), 'base64url');
  if (buf.length < 28) return '';
  const key = crypto.createHash('sha256').update(String(secret) + ':tm-seal').digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
}

module.exports = { HttpError, bad, forbidden, notFound, conflict, withLock, wrap, ttlCache, fetchJson, fetchText, seal, unseal };
