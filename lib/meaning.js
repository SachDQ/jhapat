/* Jhapat meanings: the prompt that gets ChatGPT to work through a song, or a few at once, and the code that reads its answer.
   The study page copies prompt() for a batch of songs, Sachin pastes it into ChatGPT and pastes the answer back. Every song goes out with its ID
   and comes back with it: read() takes an answer apart, which() finds the song each part is about, and fit() turns that part into notes by line:
   what each line says, each word as it's used there, and a note where there's something to know. Kept in his browser, and in the database for
   editors only; never in the repo. Works in the page and in Node (the tests). */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./words.js')); else root.JMeaning = make(root.JWords);
})(typeof self !== 'undefined' ? self : this, function (W) {
'use strict';
const words = x => W.tokens(x);

const OPEN = 'I’m learning Nepali by studying songs,', END = 'Now the JSON, with every line I asked for.', ABOUT = 'two or three sentences on what the whole song says';
/* list: the songs to ask about, each { song: { id, title, artist }, U, order, need }.
   U: the lines to study (W.unique), each { x, times }; order: how they're sung, as places in U; need: only these places still want a meaning */
function prompt(list) {
  const many = list.length > 1, block = ({ song, U, order, need }, k) => {
    const few = need && need.length && need.length < U.length ? need.map(i => i + 1) : null, n = x => { const c = words(x).length; return c + (c === 1 ? ' word' : ' words'); };
    return '=== ' + (many ? 'Song ' + (k + 1) + ' of ' + list.length : 'The song') + ' ===\nID: ' + song.id + '\n“' + song.title + '”' + (song.artist ? ' by ' + song.artist : '') + '\n' +
      (few ? 'Answer only ' + (few.length === 1 ? 'line ' : 'lines ') + few.join(', ') + '. The others are done; they’re here so you know the story.\n' : 'All ' + U.length + ' lines need an answer.\n') +
      U.map((u, i) => (i + 1) + ' [' + n(u.x) + (u.times > 1 ? ', sung ' + u.times + ' times' : '') + '] ' + u.x).join('\n') +
      (order && order.length > U.length ? '\nThe order they’re sung in: ' + order.map(u => u + 1).join(' ') : '');
  };
  return OPEN + ' and I want to really understand ' + (many ? 'these ' + list.length + ' songs' : 'this one') + ': what every line is saying.\n\n' +
    (many ? 'Take them one at a time. Read the whole song first' : 'First read the whole song') + ' and work out its story: who is singing, to whom, what has happened between them, and what each of them wants. In a dohori two singers answer each other, so notice who is speaking. Then explain every line in the light of that story.\n\n' +
    'For each numbered line give:\n' +
    '- "m": what the line is saying in plain everyday English, the way a Nepali friend would explain it. Your own words, not word for word. Under 16 words.\n' +
    '- "w": what each word means as it’s used in this line, in order, one entry for each word (the number of words is in the brackets). One to four words each. Match the form that’s written: he, she, they, I or you; before, now or later; one or many. For a small word with no meaning of its own, say what it does, like "(stress)" or "(you know)".\n' +
    '- "n": only where there’s something a learner would miss: an image or a saying, a place, food or custom, a double meaning, or who’s talking. One short sentence.\n' +
    '- "fix": only where a word looks mistyped, or its form doesn’t fit what a singer would say there. The word’s number and how you’d expect it, in the same script, like {"2": "राम्री"}.\n\n' +
    'If you’re not sure of a word, give your best reading with a ? after it. Don’t add anything the words don’t support, and don’t copy the Nepali lines into your answer.\n\n' +
    'Answer with JSON only, in one code block, straight in the chat (not in a canvas or a file). ' + (many ? 'Do every song and every line' : 'Do every line') + ', however long it gets, with nothing skipped or shortened. Keep each "song" ID exactly as it’s written here, because that’s how each answer finds its song:\n' +
    '{"songs": [' + list.map(({ song }, k) => '{"song": "' + song.id + '", "about": "' + (k ? '…' : ABOUT) + '", "who": "' + (k ? '…' : 'who is singing to whom') + '", "lines": {"1": {"m": "…", "w": ["…", "…"], "n": "…"}}}').join(', ') + ']}\n\n' +
    'Each different line is here once, in the order they’re first heard.\n\n' + list.map(block).join('\n\n') + '\n\n' + END + '\n';
}

const str = (x, n) => (typeof x === 'string' || typeof x === 'number' ? String(x).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const real = m => /[\p{L}\p{N}]/u.test(m), some = (x, n) => { const s = str(x, n); return real(s) ? s : ''; }; // the prompt's own example has only … in it
const tryJson = t => { try { return JSON.parse(t); } catch (e) { return null; } };
const tidy = x => (x.includes('"') ? x : x.replace(/[“”]/g, '"')).replace(/,\s*([}\]])/g, '$1'); // curly quotes for straight ones, a comma too many
const isObj = x => !!x && typeof x === 'object', says = x => some(isObj(x) ? x.m : x, 300);

/* The pieces of JSON in a text, each from its first bracket to the one that closes it; the last may be cut off. */
function pieces(t) {
  const out = []; let from = -1, depth = 0, quoted = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') { if (depth) quoted = true; }
    else if (c === '{' || c === '[') { if (!depth++) from = i; }
    else if ((c === '}' || c === ']') && depth && !--depth) { out.push(t.slice(from, i + 1)); from = -1; } }
  if (from > -1) out.push(t.slice(from)); return out;
}
/* The songs in a piece that isn't whole JSON (cut off part way, or a quote mark out of place): song by song, line by line, whatever is there. */
function salvage(s) {
  const marks = [...s.matchAll(/"song"\s*:\s*"((?:[^"\\]|\\.)*)"/g)], text = (x, k) => { const m = x.match(new RegExp('"' + k + '"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")')); return m ? tryJson(m[1]) || '' : ''; };
  const loose = x => { const f = k => { const m = x.match(new RegExp('"' + k + '"\\s*:\\s*"([\\s\\S]*?)"\\s*(?=,\\s*"(?:m|w|n|fix)"\\s*:|\\}\\s*$)')); return m ? m[1].replace(/\\"/g, '"') : ''; }, w = x.match(/"w"\s*:\s*(\[[^\]]*\])/); return { m: f('m'), n: f('n'), w: (w && tryJson(tidy(w[1]))) || [] }; };
  return (marks.length ? marks.map((m, i) => [m[1], s.slice(i ? m.index : 0, marks[i + 1] ? marks[i + 1].index : undefined)]) : [['', s]]).map(([song, x]) => {
    const lines = {}; for (const m of x.matchAll(/"(\d+)"\s*:\s*(\{\s*"(?:[^{}]|\{[^{}]*\})*\})/g)) { const o = tryJson(tidy(m[2])) || loose(m[2]); if (o && o.m) lines[m[1]] = o; }
    return { song, about: text(x, 'about'), who: text(x, 'who'), lines };
  });
}
/* An answer, however it was copied: in a code block or several, with words round it, cut off part way, or as a whole chat with a few prompts and
   their answers in it (the prompts are skipped, the answers all count).
   → { songs: [{ song, about, who, lines }] } or { error }: 'question' (the prompt was pasted, not the answer) or 'shape' (not an answer) */
function read(text) {
  let t = String(text || '').replace(/\u00a0/g, ' '); const asked = t.includes(OPEN), out = [];
  if (asked) t = t.split(OPEN).map((x, i) => { const e = i ? x.indexOf(END) : -1; return e < 0 ? x : x.slice(e + END.length); }).join('\n'); // a prompt whose end is missing stays in: its example says nothing but …
  if (!t.includes('"')) t = tidy(t);
  const add = x => { if (!isObj(x)) return; if (Array.isArray(x)) { x.forEach(add); return; } if (isObj(x.lines)) { out.push(x); return; } if (isObj(x.songs)) { add(x.songs); return; }
    for (const k in x) if (isObj(x[k]) && isObj(x[k].lines)) out.push(Object.assign({ song: k }, x[k])); };
  pieces(t).forEach(p => { const x = tryJson(p) || tryJson(tidy(p)); if (x) add(x); else out.push(...salvage(p)); });
  const songs = out.filter(o => Object.values(o.lines).some(says)); return songs.length ? { songs } : { error: asked ? 'question' : 'shape' };
}
/* Which of these songs a part of an answer is about: by its ID, or by its title where the ID didn't survive. null: none, or it can't be told. */
function which(o, songs) {
  const flat = x => String(x || '').toLowerCase().replace(/^\s*id\s*:/, '').replace(/[^a-z0-9]+/g, ''), only = f => { const L = songs.filter(f); return L.length === 1 ? L[0] : null; };
  const id = String(o.song || '').trim(), k = flat(id), ti = flat(o.title);
  return songs.find(s => s.id === id) || (k && (only(s => flat(s.id) === k) || only(s => flat(s.title) === k))) || (ti && only(s => flat(s.title) === ti)) || null;
}
/* One song's part of an answer as notes for its lines: { notes: { about, who, lines: { lineKey: { m, n, w, fix } } }, got, of }. Only what fits the
   song is kept; null when nothing does. */
function fit(o, U) {
  const L = o.lines, list = {}, lines = {}; let got = 0;
  if (Array.isArray(L)) L.forEach((x, i) => { list[String((isObj(x) && (x.line || x.i || x.number)) || i + 1)] = x; }); else for (const k in L) list[(k.match(/\d+/) || [''])[0]] = L[k];
  U.forEach((u, i) => {
    const x = list[String(i + 1)], m = says(x); if (!m) return; const ws = words(u.x), r = { m };
    if (isObj(x)) {
      const w = (Array.isArray(x.w) ? x.w : typeof x.w === 'string' ? x.w.split(/\s*[|·]\s*/) : []).map(y => str(y, 60)), n = some(x.n, 400), fix = {}; if (n) r.n = n; if (w.length === ws.length) r.w = w;
      if (isObj(x.fix)) for (const k in x.fix) { const j = Number(k) - 1, f = str(x.fix[k], 60), was = ws[j]; if (was && f && !/\s/.test(f) && W.isDev(f) === W.isDev(was) && W.norm(f) !== W.norm(W.bare(was))) fix[j] = f; }
      if (Object.keys(fix).length) r.fix = fix;
    }
    lines[u.key] = r; got++;
  });
  return got ? { notes: { about: some(o.about, 900), who: some(o.who, 300), lines }, got, of: U.length } : null;
}
return { prompt, read, which, fit };
});
