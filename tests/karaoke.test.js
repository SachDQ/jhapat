/* The karaoke page: picking a song, words lighting up, gaps, meanings, settings, and tapping the words in (chorus once, missed words, saving). */
const { open, makeDb, rd } = require('./pages.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const kept = p => JSON.parse(p.w.localStorage.getItem('jhapat.taps') || '{}');
const W = require('../lib/words.js');
const sbOf = (signedIn, db, error) => ({ auth: { getSession: async () => ({ data: { session: signedIn ? { user: { id: 'u1' } } : null } }) }, from: t => ({ upsert: async row => { if (error) return { error }; db.saved = [t, row]; return { error: null }; } }) });
(async () => {
  const p = open('karaoke'), { w, d, yt, click, type, sleep } = p; await sleep(60);

  // picking
  ok(d.querySelectorAll('.sg').length === 3 && !d.querySelector('#pick').hidden && d.querySelector('#show').hidden, 'it opens on every song');
  ok([...d.querySelectorAll('#lists .btn')].map(b => b.textContent).join('|') === 'All songs|Nepali Dohori|Nepali Party Mix', 'with Jhapat’s playlists to choose from');
  click('#lists [data-arg="party-mix"]'); ok(d.querySelectorAll('.sg').length === 1, 'a playlist shows its songs'); type('#q', 'rain'); ok(d.querySelectorAll('.sg').length === 1 && /Test Rain/.test(d.querySelector('.sg').textContent), 'searching looks through all of them'); click('#lists [data-arg="all"]');
  ok(/noindex/.test(d.querySelector('meta[name=robots]').content) && !/karaoke\//.test(rd('index.html') + rd('sitemap.xml')), 'unlisted for now: not in search, not linked from the game');

  // singing
  click('.sg[data-arg="one"]'); await sleep(60);
  ok(w.location.hash === '#song=one' && !d.querySelector('#show').hidden && yt.loads[0] === 'AAAAAAAAAAA' && yt.st === 1, 'a tapped song opens and starts, on its first upload');
  yt.t = 1.5 + 5; await sleep(60); ok(d.querySelector('.gapnote') && d.querySelectorAll('.line.next .kw').length === 4 && !d.querySelector('.count .on'), 'before the singing: the band, and the first line waiting');
  yt.t = 1.5 + 8.2; await sleep(60); ok(d.querySelectorAll('.count .on').length === 2, 'then a count-in');
  yt.t = 1.5 + 11.9; await sleep(80); const now = () => [...d.querySelectorAll('.line.now .kw')];
  ok(now().length === 4 && d.querySelector('.line.next .d').textContent === 'आकाशमा' && now()[0].classList.contains('done') && now()[0].querySelector('.d').style.getPropertyValue('--p') === '100%', 'the line being sung is out front, the next under it, and sung words stay lit');
  ok(now().filter(x => x.classList.contains('hit')).length >= 1 && now()[1].querySelector('.e').textContent === '✉️' && now()[1].querySelector('.rm').textContent === 'chithi', 'words pop as they’re sung, with their emoji and roman letters');
  yt.t = 1.5 + 15; await sleep(60); ok(d.querySelector('.fly') && d.querySelector('.line.now .d').textContent === 'आकाशमा', 'and their emoji float up');
  click('.line.now .kw'); ok(/in sky/.test(d.querySelector('#sheet .mean').textContent) && /आकाश/.test(d.querySelector('.parts').textContent) && yt.st === 1, 'tapping a word gives its English while the music plays on');
  click('#sheet [data-act="hear"]'); ok(Math.abs(yt.seeks[yt.seeks.length - 1] - (14 + 1.5 - 0.8)) < 0.01 && d.querySelector('#sheet').hidden, 'Sing that line again goes back to it');
  yt.t = 1.5 + 23.5; await sleep(60); const eng = now()[2]; click(eng); ok(eng.textContent.includes('baby') && /English word/.test(d.querySelector('#sheet .mean').textContent), 'English in a Nepali line is called English'); click('[data-act="hide"]');
  yt.t = 1.5 + 33; await sleep(60); ok(d.querySelector('.gapnote'), 'a long gap brings the band back');
  click('[data-act="next"]'); ok(Math.abs(yt.seeks[yt.seeks.length - 1] - (40 + 1.5 - 0.8)) < 0.01, 'next skips over the gap to the next line'); yt.t = 1.5 + 19; click('[data-act="prev"]'); ok(Math.abs(yt.seeks[yt.seeks.length - 1] - (14 + 1.5 - 0.8)) < 0.01 || Math.abs(yt.seeks[yt.seeks.length - 1] - (18 + 1.5 - 0.8)) < 0.01, 'and back goes to a line before');
  click('#slowBtn'); ok(yt.rate === 0.75 && d.querySelector('#slowBtn').getAttribute('aria-pressed') === 'true', 'Slow plays at three-quarter speed'); click('#slowBtn');

  // settings
  yt.t = 1.5 + 15; await sleep(60); click('[data-act="settings"]'); click('[data-act="script"][data-arg="roman"]'); ok(d.querySelector('.line.now .d').textContent === 'aakashma' && !d.querySelector('.line.now .rm'), 'roman letters only: ' + d.querySelector('.line.now .d').textContent);
  click('[data-act="script"][data-arg="dev"]'); ok(d.querySelector('.line.now .d').textContent === 'आकाशमा' && !d.querySelector('.line.now .rm'), 'or Nepali only'); click('[data-act="script"][data-arg="both"]');
  click('[data-act="en"][data-arg="1"]'); ok(d.querySelector('.line.now .en').textContent === 'in sky', 'or English under every word'); click('[data-act="en"][data-arg="0"]');
  click('[data-act="nudge"][data-arg="0.1"]'); click('[data-act="nudge"][data-arg="0.1"]'); ok(/0\.2 s later/.test(d.querySelector('#sheet output').textContent) && JSON.parse(w.localStorage.getItem('jhapat.karaoke')).nudge.one === 0.2, 'words can be moved later for a song, and that’s kept'); click('[data-act="nudge"][data-arg="-0.1"]'); click('[data-act="nudge"][data-arg="-0.1"]');
  yt.set(0); await sleep(60); ok(/स्याबास/.test(p.text()) && d.querySelector('[data-act="again"]'), 'at the end: well done, sing it again or another'); click('[data-act="again"]'); await sleep(60); ok(yt.t === 0 && yt.st === 1 && d.querySelector('.gapnote') && !/स्याबास/.test(d.querySelector('#lines').textContent), 'Again starts over');

  // tapping the words in
  click('[data-act="settings"]'); ok(/Estimated/.test(d.querySelector('#sheet').textContent), 'settings say the timing is estimated'); click('[data-act="tapOn"]'); await sleep(760);
  ok(!d.querySelector('#tapper').hidden && d.querySelector('#keys').hidden && yt.rate === 0.75 && /0 of 5 lines/.test(d.querySelector('#tapper').textContent), 'tap mode: slowed down, five different lines to do');
  const tap = () => d.querySelector('#tapBtn').dispatchEvent(new w.Event('pointerdown', { bubbles: true, cancelable: true })), key = k => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  const line = async (t0, at) => { yt.t = 1.5 + t0 - 0.2; await sleep(50); for (const a of at) { yt.t = 1.5 + t0 + a; if (a === at[0]) tap(); else key(' '); } await sleep(30); };
  await line(10, [0.2, 0.8, 1.7, 2.3]); ok(/1 of 5 lines/.test(d.querySelector('#tapper').textContent), 'a tap or the space bar for each word finishes a line');
  await line(14, [0.1, 1.1, 2]); await line(18, [0.3, 1, 1.9]); ok(/3 of 5 lines/.test(d.querySelector('#tapper').textContent), 'line after line');
  yt.t = 1.5 + 22 - 0.2; await sleep(50); yt.t = 1.5 + 22.2; tap(); yt.t = 1.5 + 26.4; await sleep(60); ok(/4 of 5 lines/.test(d.querySelector('#tapper').textContent), 'a line left unfinished moves on');
  await sleep(120); const s0 = yt.seeks[yt.seeks.length - 1]; ok(Math.abs(s0 - (40 + 1.5 - 2.2)) < 0.01, 'the chorus isn’t asked for twice: it skips to the last line'); await sleep(720);
  await line(40, [0.2, 1.2]); await sleep(700);
  ok(/5 lines tapped in/.test(d.querySelector('#tapper').textContent) && /1 line has missed words/.test(d.querySelector('#tapper').textContent) && yt.st === 2 && yt.rate === 1, 'done: five lines, one to look at again');
  const t = kept(p).one, k = W.lineKey('पानी पर्यो आज'); ok(t[k].length === 3 && Math.abs(t[k][0] - (0.3 - 0.12 * 0.75)) < 0.011 && t[W.lineKey('हावा चल्यो baby')].length === 3 && t[W.lineKey('हावा चल्यो baby')].every((x, i, a) => !i || x > a[i - 1]), 'kept on this phone, less the reaction time; missed words are spread over the rest of the line');
  click('[data-act="tapRough"]'); await sleep(760); ok(/0 of 1 lines/.test(d.querySelector('#tapper').textContent), 'Do those again asks only for the missed line'); await line(22, [0.2, 0.9, 1.8]); await sleep(700); ok(!/missed/.test(d.querySelector('#tapper').textContent), 'and then it’s whole');
  click('[data-act="tapSing"]'); yt.t = 1.5 + 26.6; await sleep(60); ok(now()[0].classList.contains('done') === false && now().length === 3 && Number(parseFloat(now()[0].querySelector('.d').style.getPropertyValue('--p'))) > 0, 'singing uses the tapped timing, in the repeat too');
  click('[data-act="settings"]'); ok(/Every line of this song is tapped in/.test(d.querySelector('#sheet').textContent), 'and settings say so');

  // saving for everyone
  const save = async (opts, sb) => { const db = opts.db || makeDb(), q = open('karaoke', { hash: '#song=two', db, sb: sb(db), store: { 'jhapat.taps': JSON.stringify({}) } }); await sleep(150); q.click('[data-act="settings"]'); q.click('[data-act="tapOn"]'); await sleep(760);
    const tp = () => q.d.querySelector('#tapBtn').dispatchEvent(new q.w.Event('pointerdown', { bubbles: true, cancelable: true })); q.yt.t = 4.8; await sleep(50); for (const a of [5.1, 6, 7]) { q.yt.t = a; tp(); } q.yt.t = 8.8; await sleep(50); for (const a of [9.1, 10]) { q.yt.t = a; tp(); } await sleep(700); q.click('[data-act="tapSave"]'); await sleep(30); return { q, db, msg: q.d.querySelector('#tapMsg').textContent }; };
  { const r = await save({}, db => sbOf(true, db)); ok(/Saved\. Everyone/.test(r.msg) && r.db.saved[0] === 'word_times' && r.db.saved[1].song_id === 'two' && Object.keys(r.db.saved[1].times).length === 2, 'an editor’s taps are saved for everyone'); }
  { const r = await save({}, db => sbOf(false, db)); ok(/safe on this phone/.test(r.msg) && r.q.d.querySelector('#tapMsg a').getAttribute('href') === '../studio/' && Object.keys(kept(r.q).two).length === 2, 'signed out: kept on the phone, with a way to sign in'); }
  { const r = await save({}, db => sbOf(true, db, { message: 'relation "public.word_times" does not exist' })); ok(/db\/schema\.sql/.test(r.msg), 'before the table exists it says what to run'); }
  { const r = await save({}, db => sbOf(true, db, { message: 'new row violates row-level security policy' })); ok(/editor list/.test(r.msg), 'someone who isn’t an editor is told so'); }

  // saved timing, no table yet, Safari's first tap, a song without lyrics, bad uploads, motion turned down
  { const db = makeDb(); db.word_times.push({ song_id: 'one', times: { [k]: [0.5, 1.5, 2.5] } }); const q = open('karaoke', { hash: '#song=one', db }); await sleep(80); q.yt.play(); q.yt.t = 1.5 + 18.4; await sleep(60); const a = q.d.querySelector('.line.now .d').style.getPropertyValue('--p'); ok(!a || a === '0%', 'the database’s word timing is used'); }
  { const db = makeDb(); db.noTable = true; const q = open('karaoke', { hash: '#song=one', db }); await sleep(80); ok(q.yt.st === 5 && q.d.querySelector('.line.next'), 'without the table everything still works; a shared link waits for a tap to start'); }
  { const q = open('karaoke', { blocked: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 Version/26.4 Mobile/15E148 Safari/604.1' }); await sleep(60); q.click('.sg[data-arg="one"]'); await sleep(3100); ok(!q.d.querySelector('#hint').hidden && /Tap ▶/.test(q.d.querySelector('#hint').textContent) && !q.d.querySelector('#ring').hidden && q.yt.st === 5, 'on an iPhone the first song points at the video’s ▶'); q.yt.set(1); ok(q.d.querySelector('#hint').hidden, 'and the pointer goes once it plays'); }
  { const q = open('karaoke', { hash: '#song=three' }); await sleep(80); ok(/no timed lyrics/.test(q.text()), 'a song without lyrics says so'); }
  { const q = open('karaoke', { hash: '#song=one' }); await sleep(80); q.yt.on.onError({ data: 150 }); ok(q.yt.vid === 'BBBBBBBBBBB', 'an upload that won’t play switches to the next one'); }
  { const q = open('karaoke', { hash: '#song=one', still: true }); await sleep(80); q.yt.play(); q.yt.t = 1.5 + 15; await sleep(60); ok(!q.d.querySelector('.fly') && q.d.querySelector('.line.now'), 'with motion turned down nothing flies'); }
  { click('[data-act="songs"]'); await sleep(30); ok(!d.querySelector('#pick').hidden && yt.st === 2 && /Sung lately/.test(d.querySelector('#lists').textContent), 'leaving stops the video, and the song is under Sung lately'); }
  const V = JSON.parse(rd('version.json')).v, src = rd('karaoke/index.html'); ok(new RegExp('const VERSION = ' + V + ';').test(src) && [...src.matchAll(/lib\/[\w.]+\?v=(\d+)/g)].every(m => Number(m[1]) === V), 'its version and its lib files match version.json: v' + V);
  ok(!/diyo|garland|temple|🪔/i.test(src), 'the look stays cultural, nothing religious');
  const sql = rd('db/schema.sql'); ok(/create table if not exists public\.word_times/.test(sql) && /alter table public\.word_times enable row level security/.test(sql) && /"edit word times"[^;]*is_editor\(\)\) with check \(public\.is_editor\(\)\)/.test(sql), 'the timing table is in the schema: anyone reads, only editors write');

  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
