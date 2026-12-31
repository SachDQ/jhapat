/* The study page's Meanings tab: ready-made prompts for ChatGPT, a few songs at a time, and answers that find their songs by ID, in any order.
   Also what was put in while the database couldn't take it, saved once it can. Invented lines only. */
const { open, makeDb, sbOf } = require('./pages.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const kept = (p, k) => JSON.parse(p.w.localStorage.getItem('jhapat.' + k) || '{}'), NOW = '2027-01-05T09:00:00';
const IDS = ['rain', 'sun', 'long-hill-road', 'bird', 'river', 'moon', 'tea'], X = ['यो चिठी आज लेख्छु', 'पानी पर्यो आज', 'हावा चल्यो'];
const db = () => { const d = makeDb(); d.songs = IDS.map((id, i) => ({ id, title: 'Test ' + id.split('-').pop(), artist: 'Band ' + i, duration: 60, lines: id === 'tea' ? [] : X.slice(0, i === 1 ? 2 : 3).concat(X[1]).map((x, j) => ({ t: 5 + j * 4, x })), plain_lyrics: id === 'tea' ? X.join('\n') : null, videos: [{ id: i + 1, yt: String.fromCharCode(65 + i).repeat(11), offset_s: 0, synced: true, embeddable: true, rank: 0 }] })); return d; };
const part = (song, n) => ({ song, about: 'About ' + song, who: 'Someone', lines: Object.fromEntries(['I’m writing you this today', 'It rained today', 'The wind blew'].slice(0, song === 'sun' ? 2 : n || 3).map((m, i) => [i + 1, { m, w: [] }])) }), answer = (...L) => '```json\n' + JSON.stringify({ songs: L.map(x => (typeof x === 'string' ? part(x) : x)) }) + '\n```';
(async () => {
  const D = db(), p = open('study', { now: NOW, db: D, list: IDS, hash: '#meanings' }), { d, w, click, sleep } = p; await p.up(); await p.until(() => d.querySelector('.brow'));
  const rows = () => [...d.querySelectorAll('.brow')].map(x => x.textContent), chips = () => [...d.querySelectorAll('.strip.wrap button')], ask = async () => { const a = d.querySelector('[data-act="askBatch"]'); a.addEventListener('click', e => e.preventDefault()); click(a); await sleep(90); return D.copied; }, paste = async t => { D.clip = t; click('[data-act="pasteAll"]'); await sleep(30); };
  ok(d.querySelector('.tabs [aria-selected="true"]').textContent === 'Meanings' && /0 of 7 songs/.test(p.text()) && /Batch 1 of 3/.test(p.text()) && chips().length === 3, 'Meanings has the whole list in batches of three');
  ok(rows().length === 3 && /^Test rain3 lines$/.test(rows()[0]) && /^Test sun2 lines$/.test(rows()[1]), 'with the first batch’s songs and how many different lines each has: ' + rows().join(' | '));
  const a = d.querySelector('[data-act="askBatch"]'); ok(a.href === 'https://chatgpt.com/' && a.target === '_blank' && a.classList.contains('primary'), 'step 1 opens ChatGPT');
  const one = await ask(); ok(/these 3 songs/.test(one) && ['rain', 'sun', 'long-hill-road'].every((id, i) => one.includes('=== Song ' + (i + 1) + ' of 3 ===\nID: ' + id + '\n')) && !/ID: bird/.test(one), 'and copies one prompt with the batch’s songs, each with its ID');
  ok(chips()[0].classList.contains('wait') && /waiting for its answer/.test(p.text()) && d.querySelector('[data-act="pasteAll"]').classList.contains('primary') && kept(p, 'study').sent.sun === 1, 'the batch waits for its answer, and that’s remembered');
  click(chips()[1]); const two = await ask(); ok(/ID: bird\n/.test(two) && /ID: moon\n/.test(two) && !/ID: rain\n/.test(two) && chips()[1].classList.contains('wait'), 'the next batch can go out meanwhile');

  // answers in any order
  await paste(answer('moon', 'bird', 'river')); ok(['bird', 'river', 'moon'].every(id => kept(p, 'notes')[id].about === 'About ' + id && Object.keys(kept(p, 'notes')[id].lines).length === 3) && /3 of 7 songs/.test(p.text()), 'its answer first, songs in any order: each finds its own');
  ok(/✓ Test moon, Test bird and Test river have their meanings\./.test(d.querySelector('.got').textContent) && chips()[1].classList.contains('ok') && /Batch 1 of 3 · waiting/.test(p.text()) && !kept(p, 'study').sent.bird, 'it says which songs, ticks the batch, and goes back to the one still waiting');
  await paste(answer('rain', 'sun', part('long-hill-road', 1))); ok(/Test rain and Test sun have their meanings\. Test road still needs 2 lines\./.test(d.querySelector('.got').textContent) && /✓ 3 lines/.test(rows()[0]) && /1 of 3 lines/.test(rows()[2]), 'an answer that stopped part way keeps what came: ' + rows()[2]);
  const rest = await ask(); ok(/ID: long-hill-road\n/.test(rest) && /Answer only lines 2, 3\./.test(rest) && !/ID: rain/.test(rest), 'and asking again asks only for what’s missing');
  const mid = JSON.stringify({ songs: [part('long-hill-road')] }), ev = new w.Event('paste', { bubbles: true, cancelable: true }); ev.clipboardData = { getData: () => mid }; d.body.dispatchEvent(ev); await sleep(30); ok(/6 of 7 songs/.test(p.text()) && /Batch 3 of 3/.test(p.text()) && ev.defaultPrevented, 'an answer pasted straight onto the page works too, and the next unfinished batch comes up');
  ok(/^Test tea3 lines$/.test(rows()[0]), 'a song whose lyrics have no times is there as well');

  // what goes wrong
  const said = () => d.querySelector('#toast').textContent; D.clip = null; click('[data-act="pasteAll"]'); await sleep(20); ok(d.querySelector('#answer'), 'where the clipboard can’t be read there’s a box'); { const el = d.querySelector('#answer'), e = new w.Event('input', { bubbles: true }); el.value = rest; e.inputType = 'insertFromPaste'; el.dispatchEvent(e); } await sleep(20); ok(/That’s the prompt/.test(said()), 'the prompt pasted back by mistake says so');
  p.type('#answer', 'I can’t help with that one, sorry about it. {}'); await sleep(20); await paste('Sorry, I can’t do that.'); ok(/isn’t ChatGPT’s answer/.test(said()) && /6 of 7/.test(p.text()), 'so does something that isn’t an answer');
  await paste(answer('nope')); ok(/No song in Jhapat has the ID/.test(said()) && !kept(p, 'notes').nope, 'and an ID nobody has'); await paste(answer('tea', 'nope')); ok(/Test tea has its meanings\. No song here has the ID “nope”\./.test(d.querySelector('.got').textContent) && /7 of 7 songs/.test(p.text()) && chips().every(x => x.classList.contains('ok')), 'beside one that is, that one still counts');
  click(chips()[0]); ok(/Batch 1 of 3 · done/.test(p.text()) && /Ask ChatGPT again/.test(p.text())); const again = await ask(); ok(/All 3 lines need an answer/.test(again) && /these 3 songs/.test(again) && chips()[0].classList.contains('ok'), 'a finished batch can be asked again from the start');

  // batch sizes, and into the song
  click('[data-act="size"][data-arg="1"]'); ok(chips().length === 7 && rows().length === 1 && kept(p, 'study').batch === 1, 'one song at a time'); click(chips()[2]); await ask(); ok(/this one: what every line/.test(D.copied) && /ID: long-hill-road\n/.test(D.copied) && !/these \d songs/.test(D.copied), 'has a prompt for each song'); click('[data-act="size"][data-arg="5"]'); ok(chips().length === 2 && rows().length === 5, 'or five');
  click(d.querySelectorAll('.brow')[1]); await p.until(() => d.querySelector('.says')); ok(w.location.hash === '#song=sun/lines' && /writing you this today/.test(d.querySelector('.says').textContent), 'a song opens on its lines, with the meaning there');

  // signed in at the studio: into the database too, and there on another device
  const T = {}, u = open('study', { now: NOW, db: db(), list: IDS, hash: '#meanings', sb: sbOf(true, T) }); await u.up(); await u.until(() => u.d.querySelector('.brow')); u.db.clip = answer('rain', 'sun', part('bird', 2)); u.click('[data-act="pasteAll"]'); await sleep(1650);
  ok(T.song_notes && ['rain', 'sun', 'bird'].every(id => T.song_notes[id] && T.song_notes[id].notes.about === 'About ' + id) && Object.keys(kept(u, 'unsent').notes).length === 0, 'every song’s meanings go to the database, for editors only');
  const v = open('study', { now: NOW, db: db(), list: IDS, hash: '#meanings', sb: sbOf(true, T) }); await v.up(); await v.until(() => /2 of 7 songs/.test(v.text())); ok(/2 of 7 songs/.test(v.text()) && !Object.keys(kept(v, 'notes')).length, 'another device knows those are done, and that a half-answered one isn’t');
  // two devices, each with some of a song's lines
  v.db.clip = answer({ song: 'bird', about: '', who: '', lines: { 3: { m: 'The wind blew' } } }); v.click('[data-act="pasteAll"]'); await sleep(1650); ok(Object.keys(T.song_notes.bird.notes.lines).length === 3 && T.song_notes.bird.notes.about === 'About bird', 'lines put in on two devices end up together');

  // put in before the database had a place for it, or signed out: saved by itself later
  const old = { 'jhapat.notes': JSON.stringify({ rain: { at: '2027-01-01T00:00:00Z', about: 'Kept here', who: '', lines: { k: { m: 'Kept' } } } }), 'jhapat.taps': JSON.stringify({ sun: { key: [0.1, 0.8] } }) }, T2 = {}, x = open('study', { now: NOW, db: db(), list: IDS, store: old, sb: sbOf(true, T2), soon: 60 }); await x.up(); await x.until(() => T2.word_times && T2.song_notes);
  await sleep(30); ok(T2.song_notes.rain.notes.about === 'Kept here' && T2.word_times.sun.times.key[1] === 0.8 && /2 songs are saved to Jhapat now/.test(x.d.querySelector('#toast').textContent), 'what this browser held goes to the database on the next visit');
  const y = open('study', { now: NOW, db: db(), list: IDS, store: Object.assign({ 'jhapat.unsent': x.w.localStorage.getItem('jhapat.unsent') }, old), sb: sbOf(true, T2), soon: 30 }); let writes = 0; const from = y.w.__fakeSb.from; y.w.__fakeSb.from = t => { writes++; return from(t); }; await y.up(); await sleep(120); ok(writes === 0, 'once');
  const z = open('study', { now: NOW, db: db(), list: IDS, store: old, soon: 30 }); await z.up(); await sleep(80); ok(!/saved to Jhapat/.test(z.text()) && !z.w.localStorage.getItem('jhapat.unsent'), 'signed out, nothing is sent and nothing is lost');

  // the database out of reach
  const E = db(); E.down = true; const o = open('study', { now: NOW, db: E, list: IDS, hash: '#meanings' }); await o.until(() => /Couldn’t reach/.test(o.text())); ok(o.d.querySelector('[data-act="lyAgain"]'), 'without the database it says so'); E.down = false; o.click('[data-act="lyAgain"]'); await o.until(() => o.d.querySelector('.brow')); ok(/Batch 1 of 3/.test(o.text()), 'and Try again gets them');
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
