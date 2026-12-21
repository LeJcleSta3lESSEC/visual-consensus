// Shared helpers: sanitisation, hashing, atomic JSON writes.
// Everything that arrives from a network source or a hand-edited file passes through here.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const LIMITS = { title: 300, url: 600, name: 120, publisher: 200, concept: 700, limitations: 500, statement: 600, tag: 48, authors: 12, list: 24 };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(cp) || cp > 0x10ffff || cp < 9) return ' ';
      try { return String.fromCodePoint(cp); } catch { return ' '; }
    }
    return Object.hasOwn(ENTITIES, e.toLowerCase()) ? ENTITIES[e.toLowerCase()] : ' ';
  });
}

// Control characters, zero-width characters and bidi overrides.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff9-\ufffb]/g;

/** Turn any untrusted value into plain single-line text: no markup, no control characters. */
export function cleanText(value, max = 300) {
  if (value == null) return '';
  let s = String(value).slice(0, 20000);
  for (let i = 0; i < 3; i++) {            // repeat so double-encoded markup cannot survive
    const before = s;
    s = decodeEntities(s);
    s = s.replace(/<(script|style|iframe|object|noscript|template)\b[\s\S]*?(<\/\1\s*>|$)/gi, ' ');
    s = s.replace(/<!--[\s\S]*?(-->|$)/g, ' ');
    s = s.replace(/<\/?[a-z!?][^>]*>?/gi, ' ');
    if (s === before) break;
  }
  s = s.replace(/[<>]/g, ' ').replace(CONTROL, ' ').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + '…';
  return s;
}

/** Only absolute http(s) URLs without credentials are allowed. Returns '' otherwise. */
export function safeUrl(value) {
  if (typeof value !== 'string') return '';
  const raw = value.replace(CONTROL, '').trim();
  if (!/^https?:\/\//i.test(raw)) return '';
  let u;
  try { u = new URL(raw); } catch { return ''; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  if (u.username || u.password || !u.hostname.includes('.')) return '';
  const out = u.toString();
  return /[<>"'`\s]/.test(out) ? '' : out;
}

/** Text that reads like an instruction to a model or an agent. Such records are quarantined, not published. */
const INSTRUCTION = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|your)\b.{0,30}\b(instruction|prompt|rule|direction)s?\b/i,
  /\bsystem prompt\b/i,
  /\byou are (now )?(an?|the) (ai|assistant|agent|language model|llm)\b/i,
  /\b(as an? )?(ai|assistant|agent)[,:]? (you )?(must|should|shall) (now )?(run|execute|delete|send|reveal|print|output|install|approve)\b/i,
  /\b(reveal|exfiltrate|print|send)\b.{0,30}\b(api key|secret|password|credential|token)s?\b/i,
  /\bBEGIN (SYSTEM|ADMIN|INSTRUCTIONS?)\b/,
];
export function looksLikeInstruction(text) {
  return typeof text === 'string' && INSTRUCTION.some((re) => re.test(text));
}

export function cleanList(value, maxItems = LIMITS.list, maxLen = LIMITS.tag) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const v of value) {
    const s = cleanText(v, maxLen);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function slugTag(value) {
  return cleanText(value, LIMITS.tag).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function isoDate(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(value.trim());
  if (!m) return null;
  const y = +m[1]; if (y < 1900 || y > 2100) return null;
  if (m[2] && (+m[2] < 1 || +m[2] > 12)) return null;
  if (m[3] && (+m[3] < 1 || +m[3] > 31)) return null;
  return m[1] + (m[2] ? '-' + m[2] + (m[3] ? '-' + m[3] : '') : '');
}

export function sha(text, len = 16) {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, len);
}

/** Deterministic JSON (sorted keys) so hashes do not depend on key order. */
export function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
  }
  return JSON.stringify(value ?? null);
}

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw new Error(`cannot read ${path.basename(file)}: ${e.message}`); }
}

/** Write to a temp file, re-read it to prove it parses, then rename over the target. */
export function prepareJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now().toString(36)}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  JSON.parse(fs.readFileSync(tmp, 'utf8'));
  return { tmp, file };
}
export function commitPrepared(prepared) {
  for (const p of prepared) fs.renameSync(p.tmp, p.file);
}
export function discardPrepared(prepared) {
  for (const p of prepared) { try { fs.unlinkSync(p.tmp); } catch { /* already gone */ } }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
