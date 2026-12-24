/**
 * Spots things in free text that should not be published: addresses, hostnames,
 * e-mail addresses, ports, keys and passwords. The forms and the mock service
 * share it. It errs towards warning, and only blocks what looks like a secret.
 *
 * It runs in the browser on every save, so it stays small and every pattern is
 * either tried against one short word or cannot backtrack.
 */
export interface Finding {
  kind: 'ip-address' | 'domain' | 'email' | 'port' | 'token' | 'password';
  severity: 'warn' | 'block';
  match: string;
}

type Kind = Finding['kind'];
type Add = (kind: Kind, match: string) => void;

const MAX_FINDINGS = 20;

/** Endings that make `word.word` read as an address. `js`, `sh`, `md` and `py` are left out. */
const TOP_LEVEL = new Set(
  (
    'com net org io dev app me uk ie de fr nl eu co info xyz cloud online site tech local lan home internal ' +
    'arpa localdomain intranet private ts gg tv cc us ca au nz se no fi dk pl cz ch at es it pt be ru jp cn ' +
    'kr in br ar mx za gr hu ro bg hr sk si lt lv ee is tr ua il hk sg tw th vn id my ph pro biz name link ' +
    'page host space network systems duckdns ddns onion test example'
  ).split(' '),
);

/** Product names that happen to look like addresses. */
const NOT_ADDRESSES = new Set([
  'asp.net',
  'vb.net',
  'ado.net',
  'socket.io',
  'draw.io',
  'paint.net',
  'changedetection.io',
]);

/** Fixed beginnings of common keys. Each pattern is open-ended, so none can backtrack. */
const KNOWN_KEYS = [
  /-----BEGIN [A-Z0-9 ]{2,40}-----/g,
  /(?<![A-Za-z0-9])gh[pousr]_[A-Za-z0-9]{16,}/g,
  /(?<![A-Za-z0-9])github_pat_\w{20,}/g,
  /(?<![A-Za-z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}/g,
  /(?<![A-Za-z0-9])xox[abposr]-[A-Za-z0-9-]{10,}/g,
  /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}/g,
  /(?<![A-Za-z0-9])(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /(?<![A-Za-z0-9])AIza[A-Za-z0-9_-]{30,}/g,
  /(?<![A-Za-z0-9])(?:glpat|tskey)-[A-Za-z0-9_-]{16,}/g,
];

const ASSIGNMENT =
  /(?<![a-z])(?:password|passwd|pwd|passphrase|api[ _-]?key|secret(?:[ _-]?key)?|token|access[ _-]?key|auth[ _-]?key|private[ _-]?key)(?![a-z])["']?[ \t]{0,5}(:|=|\bis\b)[ \t]{0,5}["']?([^\s"']{1,200})/gi;

const MAC = /(?<![0-9a-f:-])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![0-9a-f:-])/gi;
const IPV4 = /(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/\d{1,2})?(?!\d|\.\d)/g;
const SPOKEN_PORT = /\bports?[ \t]{1,3}(\d{2,5})(?![\d.])/gi;
const WORD_BREAKS = /[\s"'`<>()[\]{},;|]+/;
const TRAILING = new Set(['.', '!', '?', ':', '-', '*', '_']);

function trimEnd(word: string): string {
  let end = word.length;
  while (end > 0 && TRAILING.has(word.charAt(end - 1))) end -= 1;
  // A leading or trailing `::` belongs to an IPv6 address.
  return word.slice(0, word.startsWith('::') || word.slice(end, end + 2) === '::' ? end + 2 : end);
}

function isHostname(host: string): boolean {
  if (host.length > 253 || NOT_ADDRESSES.has(host.toLowerCase())) return false;
  const labels = host.split('.');
  const last = labels.at(-1) ?? '';
  // "works.It" is a missing space, not an address.
  if (labels.length < 2 || !/^(?:[a-z]+|[A-Z]+)$/.test(last) || !TOP_LEVEL.has(last.toLowerCase()))
    return false;
  return labels.every((label) => /^[A-Za-z0-9_-]{1,63}$/.test(label));
}

function isIpv6(word: string): boolean {
  const address = word.split(/[%/]/, 1)[0] ?? '';
  if (address.length > 45 || !/^[0-9a-f:.]+$/i.test(address) || !/[0-9a-f]/i.test(address)) return false;
  const halves = address.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half ? half.split(':') : []));
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/i.test(group) || group.includes('.'))) return false;
  return halves.length === 2 ? groups.length >= 1 && groups.length <= 7 : groups.length === 8;
}

function entropy(word: string): number {
  const counts = new Map<string, number>();
  for (const char of word) counts.set(char, (counts.get(char) ?? 0) + 1);
  let bits = 0;
  for (const count of counts.values()) bits -= (count / word.length) * Math.log2(count / word.length);
  return bits;
}

/** A long run of characters that nobody would type as a word. */
function looksRandom(word: string): boolean {
  if (word.length < 24 || !/^[A-Za-z0-9+/_=-]+$/.test(word)) return false;
  const digits = word.replace(/\D/g, '').length;
  const bare = word.replaceAll('-', '');
  if (bare.length >= 32 && /^[0-9a-f]+$/i.test(bare)) return digits >= 4 && /[a-f]/i.test(bare);
  if (digits < 2 || entropy(word) < 3.5) return false;
  if (/[a-z]/.test(word) && /[A-Z]/.test(word)) return digits >= 3;
  return word.length >= 32 && digits >= 6 && !word.includes('-') && !word.includes('/');
}

function checkWord(word: string, add: Add): void {
  const parts = word.split('.');
  const isJwt = parts.some(
    (part, index) => part.startsWith('eyJ') && part.length >= 8 && (parts[index + 1]?.length ?? 0) >= 5,
  );
  if (isJwt && parts.length >= 3) {
    add('token', word);
    return;
  }

  const scheme = word.indexOf('://');
  const rest = scheme >= 0 ? word.slice(scheme + 3) : word;
  const authority = rest.split(/[/?#]/, 1)[0] ?? '';

  const at = authority.lastIndexOf('@');
  if (at > 0 && scheme < 0 && isHostname(authority.slice(at + 1))) {
    add('email', word);
    return;
  }
  if (at > 0 && scheme >= 0 && authority.slice(0, at).includes(':')) {
    add('password', word);
  }
  if (scheme >= 0) {
    add('domain', word);
    return;
  }
  if (isIpv6(word)) {
    add('ip-address', word);
    return;
  }

  const hostPort = /^([A-Za-z][A-Za-z0-9.-]{0,252})?:(\d{2,5})$/.exec(authority);
  if (hostPort) add('port', word);
  const host = hostPort ? (hostPort[1] ?? '') : (authority.split(':', 1)[0] ?? '');
  if (isHostname(host)) add('domain', host);
  else if (looksRandom(word)) add('token', word);
}

export function checkText(text: string): Finding[] {
  const found = new Map<string, Finding>();
  const add: Add = (kind, match) => {
    const key = `${kind}\n${match}`;
    if (found.size >= MAX_FINDINGS || found.has(key)) return;
    const severity = kind === 'token' || kind === 'password' ? 'block' : 'warn';
    found.set(key, { kind, severity, match });
  };

  for (const pattern of KNOWN_KEYS) for (const match of text.matchAll(pattern)) add('token', match[0]);

  for (const match of text.matchAll(ASSIGNMENT)) {
    const [whole, separator = '', raw = ''] = match;
    const value = trimEnd(raw);
    if (value.length < 4) continue;
    // "token: something" in a sentence is prose; a secret has digits or symbols, or ends the line.
    const odd = /[^A-Za-z-]|[a-z][A-Z]/.test(value);
    const endsLine = /^["'.!]?[ \t]*(?:$|[\r\n])/.test(
      text.slice(match.index + whole.length, match.index + whole.length + 40),
    );
    if (odd || separator === '=' || (separator === ':' && endsLine)) add('password', whole);
  }

  for (const match of text.matchAll(MAC)) add('ip-address', match[0]);
  for (const match of text.matchAll(IPV4)) {
    if (match.slice(1, 5).every((octet) => Number(octet) <= 255)) add('ip-address', match[0]);
  }
  for (const match of text.matchAll(SPOKEN_PORT)) add('port', match[0]);

  for (const raw of text.split(WORD_BREAKS)) {
    const word = trimEnd(raw);
    if (word.length > 2) checkWord(word, add);
  }

  return [...found.values()];
}
