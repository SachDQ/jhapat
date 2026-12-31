/* Jhapat meanings: the question that gets Claude to work through a whole song, and the code that reads its answer.
   The study page copies prompt() for a song, Sachin pastes it into Claude and pastes the answer back, and read() turns it into notes by line:
   what each line says, each word as it's used there, and a note where there's something to know. Kept in his browser, and in the database for
   editors only; never in the repo. Works in the page and in Node (the tests). */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./words.js')); else root.JMeaning = make(root.JWords);
})(typeof self !== 'undefined' ? self : this, function (W) {
'use strict';
const words = x => W.tokens(x);

const OPEN = 'I’m learning Nepali by studying one song at a time.', ABOUT = 'two or three sentences on what the whole song says';
/* song: { id, title, artist }; U: the lines to study (W.unique), each { x, times, idx }; order: how they're sung, as places in U;
   need: only these places still want a meaning (an answer that stopped part way) */
function prompt(song, U, order, need) {
  const few = need && need.length && need.length < U.length ? need : null;
  const L = U.map((u, i) => (i + 1) + ' [' + words(u.x).length + (words(u.x).length === 1 ? ' word' : ' words') + (u.times > 1 ? ', sung ' + u.times + ' times' : '') + '] ' + u.x);
  return OPEN + ' Help me really understand this one: “' + song.title + '”' + (song.artist ? ' by ' + song.artist : '') + '.\n\n' +
    'First read the whole song and work out its story: who is singing, to whom, what has happened between them, and what each of them wants. In a dohori two singers answer each other, so notice who is speaking. Then explain every line in the light of that story.\n\n' +
    'For each numbered line give:\n' +
    '- "m": what the line is saying in plain everyday English, the way a Nepali friend would explain it. Your own words, not word for word. Under 16 words.\n' +
    '- "w": what each word means as it’s used in this line, in order, one entry for each word (the number of words is in the brackets). One to four words each. Match the form that’s written: he, she, they, I or you; before, now or later; one or many. For a small word with no meaning of its own, say what it does, like "(stress)" or "(you know)".\n' +
    '- "n": only where there’s something a learner would miss: an image or a saying, a place, food or custom, a double meaning, or who’s talking. One short sentence.\n' +
    '- "fix": only where a word looks mistyped, or its form doesn’t fit what a singer would say there. The word’s number and how you’d expect it, in the same script, like {"2": "राम्री"}.\n\n' +
    'If you’re not sure of a word, give your best reading with a ? after it. Don’t add anything the words don’t support, and don’t copy the Nepali lines into your answer.\n\n' +
    'Answer with this JSON only, in one code block, ' + (few ? 'for these lines only, the others are done: ' + few.map(i => i + 1).join(', ') : 'with all ' + U.length + ' lines in it') + ':\n' +
    '{"song": "' + song.id + '", "about": "' + ABOUT + '", "who": "who is singing to whom", "lines": {"1": {"m": "…", "w": ["…", "…"], "n": "…"}}}\n\n' +
    'The lines, each different one once, in the order they’re first heard:\n' + L.join('\n') + (order && order.length > U.length ? '\n\nThe order they’re sung in: ' + order.map(u => u + 1).join(' ') : '') + '\n';
}

const str = (x, n) => (typeof x === 'string' || typeof x === 'number' ? String(x).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const tryJson = t => { try { return JSON.parse(t); } catch (e) { return null; } };
/* The JSON in what was pasted, however it was copied: in a code block, with words round it, with the question above it, with curly quotes or a comma
   too many, or cut off part way. */
function dig(text) {
  let t = String(text || '').replace(/\u00a0/g, ' '); if (t.includes(OPEN)) { const k = t.lastIndexOf('"about"'), o = k < 0 ? -1 : t.lastIndexOf('{', k); if (o < 0 || t.slice(k).includes(ABOUT)) return { asked: true }; t = t.slice(o); }
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0) return null;
  const body = t.slice(a, b > a ? b + 1 : undefined), tidy = x => (x.includes('"') ? x : x.replace(/[“”]/g, '"')).replace(/,\s*([}\]])/g, '$1');
  const whole = tryJson(body) || tryJson(tidy(body)); if (whole) return whole;
  const s = tidy(t.slice(a)), lines = {}, one = k => { const m = s.match(new RegExp('"' + k + '"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")')); return m ? tryJson(m[1]) || '' : ''; };
  for (const m of s.matchAll(/"(\d+)"\s*:\s*(\{(?:[^{}]|\{[^{}]*\})*\})/g)) { const o = tryJson(tidy(m[2])); if (o && o.m) lines[m[1]] = o; }
  return Object.keys(lines).length ? { song: one('song'), about: one('about'), who: one('who'), lines } : null;
}
/* → { notes: { about, who, lines: { lineKey: { m, n, w, fix } } }, got, of } or { error }: 'question' (the question was pasted, not the answer),
   'song' (it's about another one) or 'shape' (not an answer). Only what fits the song is kept. */
function read(text, U, songId) {
  const o = dig(text); if (o && o.asked) return { error: 'question' }; if (!o || typeof o !== 'object' || !o.lines) return { error: 'shape' };
  if (o.song && songId && String(o.song) !== songId) return { error: 'song', song: String(o.song) };
  const list = Array.isArray(o.lines) ? Object.fromEntries(o.lines.map((x, i) => [x && (x.line || x.i || x.number) ? String(x.line || x.i || x.number) : String(i + 1), x])) : o.lines, lines = {}; let got = 0;
  U.forEach((u, i) => {
    const x = list[String(i + 1)]; if (!x) return; const m = str(typeof x === 'string' ? x : x.m, 300); if (!/[\p{L}\p{N}]/u.test(m)) return;
    const ws = words(u.x), w = (Array.isArray(x.w) ? x.w : typeof x.w === 'string' ? x.w.split(/\s*[|·]\s*/) : []).map(y => str(y, 60)), r = { m }, n = str(x.n, 400), fix = {};
    if (n) r.n = n; if (w.length === ws.length) r.w = w;
    if (x.fix && typeof x.fix === 'object') for (const k in x.fix) { const j = Number(k) - 1, f = str(x.fix[k], 60), was = ws[j]; if (was && f && !/\s/.test(f) && W.isDev(f) === W.isDev(was) && W.norm(f) !== W.norm(W.bare(was))) fix[j] = f; }
    if (Object.keys(fix).length) r.fix = fix; lines[u.key] = r; got++;
  });
  return got ? { notes: { about: str(o.about, 900), who: str(o.who, 300), lines }, got, of: U.length } : { error: 'shape' };
}
return { prompt, read };
});
