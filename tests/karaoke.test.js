/* The karaoke page: picking a song, words lighting up, gaps, meanings, settings, and tapping the words in (each different line once, missed words,
   timing shared with the study page, saving). Its parts run at the same time, each on a page of its own: node tests/karaoke.test.js tap */
// parts: sing tap share save odd
const { open, makeDb, sbOf, rd } = require('./pages.js');
const W = require('../lib/words.js'), k = W.lineKey;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const kept = (p, what) => JSON.parse(p.w.localStorage.getItem('jhapat.' + (what || 'taps')) || '{}');
const near = (a, b) => Math.abs(a - b) < 0.012;
/* Tapping along: tap(p) presses the big button; line(p, t0, at) plays up to a line that starts at t0 (video time) and taps at those seconds into it. */
const tap = p => p.d.querySelector('#tapBtn').dispatchEvent(new p.w.Event('pointerdown', { bubbles: true, cancelable: true }));
const key = (p, x) => p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: x, bubbles: true }));
const says = p => p.d.querySelector('#tapper').textContent;
const asks = async (p, first) => p.until(() => { const s = p.d.querySelector('#tapper .tws b'); return s && s.textContent === first; }); // that line is up next
async function line(p, t0, at) { p.yt.t = t0 - 0.2; await p.until(() => p.d.querySelector('#tapper .want')); at.forEach((a, i) => { p.yt.t = t0 + a; if (i % 2) key(p, ' '); else tap(p); }); }
const startTap = async p => { p.click('[data-act="settings"]'); p.click('[data-act="tapOn"]'); await p.sleep(720); };

const parts = {
async sing() {
  const p = open('karaoke'), { w, d, yt, click, type, until } = p; await p.up();
  ok(d.querySelectorAll('.sg').length === 3 && !d.querySelector('#pick').hidden && d.querySelector('#show').hidden, 'it opens on every song');
  ok([...d.querySelectorAll('#lists .btn')].map(b => b.textContent).join('|') === 'All songs|Nepali Dohori|Nepali Party Mix', 'with Jhapat’s playlists to choose from');
  click('#lists [data-arg="party-mix"]'); ok(d.querySelectorAll('.sg').length === 1, 'a playlist shows its songs'); type('#q', 'rain'); ok(d.querySelectorAll('.sg').length === 1 && /Test Rain/.test(d.querySelector('.sg').textContent), 'searching looks through all of them'); click('#lists [data-arg="all"]');
  ok(/noindex/.test(d.querySelector('meta[name=robots]').content) && !/karaoke\//.test(rd('index.html') + rd('sitemap.xml')), 'unlisted for now: not in search, not linked from the game');

  click('.sg[data-arg="one"]'); await until(() => yt.st === 1);
  ok(w.location.hash === '#song=one' && !d.querySelector('#show').hidden && yt.loads[0] === 'AAAAAAAAAAA' && yt.st === 1, 'a tapped song opens and starts, on its first upload');
  yt.t = 1.5 + 5; await until(() => d.querySelector('.gapnote')); ok(d.querySelector('.gapnote') && d.querySelectorAll('.line.next .kw').length === 4 && !d.querySelector('.count .on'), 'before the singing: the band, and the first line waiting');
  yt.t = 1.5 + 8.2; await until(() => d.querySelector('.count .on')); ok(d.querySelectorAll('.count .on').length === 2, 'then a count-in');
  const now = () => [...d.querySelectorAll('.line.now .kw')], first = () => (now()[0] ? now()[0].querySelector('.d').textContent : '');
  yt.t = 1.5 + 11.9; await until(() => now().some(x => x.classList.contains('hit')) && now()[0].classList.contains('done'));
  ok(now().length === 4 && d.querySelector('.line.next .d').textContent === 'आकाशमा' && now()[0].classList.contains('done') && now()[0].querySelector('.d').style.getPropertyValue('--p') === '100%', 'the line being sung is out front, the next under it, and sung words stay lit');
  ok(now().filter(x => x.classList.contains('hit')).length >= 1 && now()[1].querySelector('.e').textContent === '✉️' && now()[1].querySelector('.rm').textContent === 'chithi', 'words pop as they’re sung, with their emoji and roman letters');
  yt.t = 1.5 + 15; await until(() => first() === 'आकाशमा' && d.querySelector('.fly')); ok(d.querySelector('.fly') && first() === 'आकाशमा', 'and their emoji float up');
  click('.line.now .kw'); ok(/in sky/.test(d.querySelector('#sheet .mean').textContent) && /आकाश/.test(d.querySelector('.parts').textContent) && yt.st === 1, 'tapping a word gives its English while the music plays on');
  click('#sheet [data-act="hear"]'); ok(near(yt.seeks[yt.seeks.length - 1], 14 + 1.5 - 0.8) && d.querySelector('#sheet').hidden, 'Sing that line again goes back to it');
  yt.t = 1.5 + 19; await until(() => first() === 'पानी'); click(now()[1]); ok(/rain|fell/.test(d.querySelector('#sheet .mean').textContent) && /from पर्नु/.test(d.querySelector('#sheet').textContent), 'a verb is shown as it’s sung, with the word it comes from: ' + d.querySelector('#sheet .mean').textContent); click('[data-act="hide"]');
  yt.t = 1.5 + 23.5; await until(() => first() === 'हावा'); const eng = now()[2]; click(eng); ok(eng.textContent.includes('baby') && /English word/.test(d.querySelector('#sheet .mean').textContent), 'English in a Nepali line is called English'); click('[data-act="hide"]');
  yt.t = 1.5 + 33; await until(() => d.querySelector('.gapnote')); ok(d.querySelector('.gapnote'), 'a long gap brings the band back');
  click('[data-act="next"]'); ok(near(yt.seeks[yt.seeks.length - 1], 40 + 1.5 - 0.8), 'next skips over the gap to the next line'); yt.t = 1.5 + 19; click('[data-act="prev"]'); ok([14, 18].some(t => near(yt.seeks[yt.seeks.length - 1], t + 1.5 - 0.8)), 'and back goes to a line before');
  click('#slowBtn'); ok(yt.rate === 0.75 && d.querySelector('#slowBtn').getAttribute('aria-pressed') === 'true', 'Slow plays at three-quarter speed'); click('#slowBtn');

  /* A small screen (jsdom draws nothing, so the heights are made up): letters get smaller, then the next line loses its extras, then this line stands alone. */
  { let room = 0; const H = w.HTMLElement.prototype, box = d.querySelector('#lines'), fs = x => parseFloat(x.style.getPropertyValue('--fs')), lines = () => [...box.querySelectorAll('.line')];
    const tall = () => lines().reduce((a, x) => a + (x.matches('.next') ? (box.classList.contains('only') ? 0 : fs(x) * (box.classList.contains('lean') ? 1 : 3)) : fs(x) * 5), 0), was = ['offsetHeight', 'clientHeight'].map(k => Object.getOwnPropertyDescriptor(H, k) || Object.getOwnPropertyDescriptor(w.Element.prototype, k));
    Object.defineProperty(H, 'offsetHeight', { configurable: true, get() { return this.id === 'lines' ? tall() : 0; } }); Object.defineProperty(H, 'clientHeight', { configurable: true, get() { return this.id === 'stage' ? room : 0; } });
    yt.t = 1.5 + 15; await until(() => first() === 'आकाशमा'); click('[data-act="settings"]'); const got = [600, 400, 150, 100].map(r => { room = r; click('[data-act="script"][data-arg="dev"]'); click('[data-act="script"][data-arg="both"]'); return [tall() <= r, box.className.replace('lines', '').trim(), fs(lines()[0])]; });
    ok(got.every(g => g[0]) && got.map(g => g[1]).join('|') === '||lean|lean only' && got[0][2] > got[1][2] && got[1][2] > got[2][2], 'the words fit the screen they’re on: ' + JSON.stringify(got));
    delete H.offsetHeight; delete H.clientHeight; was.forEach((x, n) => { if (x && !['offsetHeight', 'clientHeight'][n] in H) Object.defineProperty(H, ['offsetHeight', 'clientHeight'][n], x); }); click('[data-act="script"][data-arg="both"]'); click('[data-act="hide"]'); }

  yt.t = 1.5 + 15; await until(() => first() === 'आकाशमा'); click('[data-act="settings"]'); click('[data-act="script"][data-arg="roman"]'); ok(first() === 'aakashma' && !d.querySelector('.line.now .rm'), 'roman letters only: ' + first());
  click('[data-act="script"][data-arg="dev"]'); ok(first() === 'आकाशमा' && !d.querySelector('.line.now .rm'), 'or Nepali only'); click('[data-act="script"][data-arg="both"]');
  click('[data-act="en"][data-arg="1"]'); ok(d.querySelector('.line.now .en').textContent === 'in sky', 'or English under every word'); click('[data-act="en"][data-arg="0"]');
  click('[data-act="nudge"][data-arg="0.1"]'); click('[data-act="nudge"][data-arg="0.1"]'); ok(/0\.2 s later/.test(d.querySelector('#sheet output').textContent) && kept(p, 'karaoke').nudge.one === 0.2, 'words can be moved later for a song, and that’s kept'); click('[data-act="nudge"][data-arg="-0.1"]'); click('[data-act="nudge"][data-arg="-0.1"]');
  yt.set(0); ok(/स्याबास/.test(p.text()) && d.querySelector('[data-act="again"]'), 'at the end: well done, sing it again or another'); click('[data-act="again"]'); await until(() => !/स्याबास/.test(d.querySelector('#lines').textContent)); ok(yt.t === 0 && yt.st === 1 && d.querySelector('.gapnote') && !/स्याबास/.test(d.querySelector('#lines').textContent), 'Again starts over');
  click('[data-act="songs"]'); await until(() => !d.querySelector('#pick').hidden); ok(!d.querySelector('#pick').hidden && yt.st === 2 && /Sung lately/.test(d.querySelector('#lists').textContent), 'leaving stops the video, and the song is under Sung lately');
},

async tap() {
  const p = open('karaoke', { hash: '#song=one' }), { d, yt, click, until, sleep } = p; await p.up(); yt.play();
  click('[data-act="settings"]'); ok(/Estimated/.test(d.querySelector('#sheet').textContent) && /Tap the words in/.test(d.querySelector('#sheet').textContent), 'settings say the timing is estimated'); click('[data-act="tapOn"]'); await sleep(720);
  ok(!d.querySelector('#tapper').hidden && d.querySelector('#keys').hidden && yt.rate === 0.75 && /0 of 5 lines/.test(says(p)), 'tap mode: slowed down, five different lines to do');
  await until(() => d.querySelector('#tapper .tws i')); ok(d.querySelectorAll('#tapper .tws span').length === 4 && d.querySelector('#tapper .tws i').textContent === 'yo', 'the next line’s words wait there, with their roman letters');
  await line(p, 11.5, [0.2, 0.8, 1.7, 2.3]); ok(/1 of 5 lines/.test(says(p)), 'a tap or the space bar for each word finishes a line');
  await line(p, 15.5, [0.1, 1.1, 2]); await line(p, 19.5, [0.3, 1, 1.9]); ok(/3 of 5 lines/.test(says(p)), 'line after line');
  yt.t = 23.3; await until(() => d.querySelector('#tapper .want')); yt.t = 23.7; tap(p); yt.t = 27.9; await until(() => /4 of 5 lines/.test(says(p))); ok(/4 of 5 lines/.test(says(p)), 'a line left unfinished moves on');
  await until(() => near(yt.seeks[yt.seeks.length - 1], 40 + 1.5 - 2.2)); ok(near(yt.seeks[yt.seeks.length - 1], 40 + 1.5 - 2.2), 'the chorus isn’t asked for twice: it skips to the last line'); await sleep(720);
  await line(p, 41.5, [0.2, 1.2]); await until(() => /tapped in/.test(says(p)));
  ok(/5 lines tapped in/.test(says(p)) && /1 line has missed words/.test(says(p)) && yt.st === 2 && yt.rate === 1, 'done: five lines, one to look at again');
  const t = kept(p).one, rain = t[k('पानी पर्यो आज')], wind = t[k('हावा चल्यो baby')];
  ok(rain.length === 3 && near(rain[0], 0.3 - 0.12 * 0.75) && Object.keys(t).length === 5, 'kept in this browser, less the reaction time');
  ok(wind.length === 3 && near(wind[0], 0.2 - 0.12 * 0.75) && wind[1] > wind[0] && wind[2] > wind[1] && wind[2] < 4, 'missed words are worked out inside the line: ' + wind.join(' '));
  click('[data-act="tapRough"]'); await sleep(720); ok(/0 of 1 line$|0 of 1 line[^s]/.test(says(p)), 'Do those again asks only for the missed line'); await line(p, 23.5, [0.2, 0.9, 1.8]); await until(() => /tapped in/.test(says(p))); ok(!/missed/.test(says(p)) && near(kept(p).one[k('हावा चल्यो baby')][2], 1.8 - 0.12), 'and then it’s whole');
  click('[data-act="tapSing"]'); const now = () => [...d.querySelectorAll('.line.now .kw')]; yt.t = 1.5 + 26.6; await until(() => now()[0] && now()[0].querySelector('.d').textContent === 'पानी' && parseFloat(now()[0].querySelector('.d').style.getPropertyValue('--p')) > 0);
  ok(!now()[0].classList.contains('done') && now().length === 3 && parseFloat(now()[0].querySelector('.d').style.getPropertyValue('--p')) > 0, 'singing uses the tapped timing, in the repeat too');
  click('[data-act="settings"]'); ok(/Every line of this song is tapped in/.test(d.querySelector('#sheet').textContent) && /Tap it again/.test(d.querySelector('#sheet').textContent), 'and settings say so');
},

async share() { // the study page's timing and corrected words are the same ones
  const taps = { one: { [k('पानी पर्यो आज') + '@1']: [0.4, 1.4, 2.4], [k('यो चिठी आज लेख्छु')]: [0, 1, 2, 3] } }, fixes = { one: { [k('पानी पर्यो आज')]: { 1: 'पर्‍यी' }, [k('हावा चल्यो baby')]: { 1: 'चली' } } };
  const p = open('karaoke', { hash: '#song=one', store: { 'jhapat.taps': JSON.stringify(taps), 'jhapat.fixes': JSON.stringify(fixes) } }), { d, yt, click, until, sleep } = p; await p.up(); yt.play();
  const now = () => [...d.querySelectorAll('.line.now .kw')], p1 = () => parseFloat((now()[1] || d.body).querySelector('.d').style.getPropertyValue('--p')) || 0;
  yt.t = 1.5 + 23; await until(() => now().length === 3 && now()[0].querySelector('.d').textContent === 'हावा'); ok(now()[1].querySelector('.d').textContent === 'चली', 'a word put right on the study page is sung that way here'); click(now()[1]); ok(/^she /.test(d.querySelector('#sheet .mean').textContent) && /from चल्नु/.test(d.querySelector('#sheet').textContent), 'and means what that form means: ' + d.querySelector('#sheet .mean').textContent); click('[data-act="hide"]');
  yt.t = 1.5 + 19.9; await until(() => now().length === 3 && now()[0].querySelector('.d').textContent === 'पानी' && p1() > 0); ok(p1() > 0 && p1() < 100, 'a line tapped there at its second time is timed at its first here too');
  click('[data-act="settings"]'); ok(/2 of its 5 lines are tapped in/.test(d.querySelector('#sheet').textContent) && /Tap the rest in/.test(d.querySelector('#sheet').textContent), 'settings count what’s been tapped on either page');
  click('[data-act="tapOn"]'); await sleep(720); ok(/0 of 3 lines/.test(says(p)) && await asks(p, 'आकाशमा'), 'and tapping asks only for the rest');
  // the words themselves can be tapped, one can be skipped, and a line can be done again
  const press = j => d.querySelectorAll('#tapper [data-tap]')[j].dispatchEvent(new p.w.Event('pointerdown', { bubbles: true, cancelable: true }));
  yt.t = 15.3; await until(() => d.querySelector('#tapper .want')); yt.t = 15.6; press(0); yt.t = 17.6; press(2); ok(/1 of 3 lines/.test(says(p)), 'tapping the word itself works, also past a missed one');
  await asks(p, 'हावा'); click('[data-act="tapRedo"]'); await sleep(720); ok(/0 of 3 lines/.test(says(p)) && await asks(p, 'आकाशमा'), 'Line again goes back to it'); await line(p, 15.5, [0.1, 0.9, 1.9]); click('[data-act="tapStop"]');
  const t = kept(p).one; ok(/1 line tapped in/.test(says(p)) && !/missed/.test(says(p)) && t[k('आकाशमा बादल छ')].length === 3 && near(t[k('आकाशमा बादल छ')][1], 0.9 - 0.09) && t[k('पानी पर्यो आज') + '@1'][1] === 1.4, 'Stop keeps what’s done, next to what the study page had');
},

async save() { // for everyone: an editor signed in at the studio
  const go = async (signedIn, error) => { const tables = {}, q = open('karaoke', { hash: '#song=two', sb: sbOf(signedIn, tables, error) }); await q.up(); await startTap(q); await line(q, 5, [0.1, 1, 2]); await q.until(() => /1 of 2/.test(says(q))); await line(q, 9, [0.1, 1]); await q.until(() => q.d.querySelector('[data-act="tapSave"]')); q.click('[data-act="tapSave"]'); await q.until(() => { const m = q.d.querySelector('#tapMsg').textContent; return m && m !== 'Saving…'; }); return { q, tables, msg: q.d.querySelector('#tapMsg').textContent }; };
  const [a, b, c, e, f] = await Promise.all([go(true), go(false), go(true, { message: 'relation "public.word_times" does not exist' }), go(true, { message: 'new row violates row-level security policy' }), go(true, { message: 'Failed to fetch' })]);
  ok(/Saved\. Everyone/.test(a.msg) && Object.keys(a.tables.word_times.two.times).length === 2, 'an editor’s taps are saved for everyone');
  ok(/safe on this phone/.test(b.msg) && b.q.d.querySelector('#tapMsg a').getAttribute('href') === '../studio/' && Object.keys(kept(b.q).two).length === 2, 'signed out: kept on the phone, with a way to sign in');
  ok(/db\/schema\.sql/.test(c.msg), 'before the table exists it says what to run');
  ok(/editor list/.test(e.msg), 'someone who isn’t an editor is told so');
  ok(/safe on this phone/.test(f.msg) && /Press Save again/.test(f.msg), 'and without signal it’s kept, to save later');
},

async odd() { // timing from the database, no table yet, Safari's first tap, no lyrics, bad uploads, motion turned down, versions
  const pc = q => { const a = q.d.querySelector('.line.now .d'); return a ? parseFloat(a.style.getPropertyValue('--p')) || 0 : null; };
  await Promise.all([
    (async () => { const db = makeDb(); db.word_times.push({ song_id: 'one', times: { [k('पानी पर्यो आज')]: [0.5, 1.5, 2.5] }, fixes: { [k('हावा चल्यो baby')]: { 1: 'चली' } } }); const q = open('karaoke', { hash: '#song=one', db }); await q.up(); q.yt.play(); q.yt.t = 1.5 + 18.4; await q.until(() => pc(q) != null); await q.sleep(60); ok(pc(q) === 0, 'the database’s word timing is used');
      q.yt.t = 1.5 + 23; await q.until(() => /चली/.test(q.d.querySelector('.line.now').textContent)); ok(/चली/.test(q.d.querySelector('.line.now').textContent), 'and its corrected words'); })(),
    (async () => { const db = makeDb(); db.noTable = true; const q = open('karaoke', { hash: '#song=one', db }); await q.up(); await q.until(() => q.yt.st === 5); ok(q.yt.st === 5 && q.d.querySelector('.line.next'), 'without the table everything still works; a shared link waits for a tap to start'); })(),
    (async () => { const q = open('karaoke', { blocked: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 Version/26.4 Mobile/15E148 Safari/604.1' }); await q.up(); q.click('.sg[data-arg="one"]'); await q.until(() => !q.d.querySelector('#hint').hidden); ok(/Tap ▶/.test(q.d.querySelector('#hint').textContent) && !q.d.querySelector('#ring').hidden && q.yt.st === 5, 'on an iPhone the first song points at the video’s ▶'); q.yt.set(1); ok(q.d.querySelector('#hint').hidden, 'and the pointer goes once it plays'); })(),
    (async () => { const q = open('karaoke', { hash: '#song=three' }); await q.until(() => /no timed lyrics/.test(q.text())); ok(/no timed lyrics/.test(q.text()), 'a song without lyrics says so'); })(),
    (async () => { const q = open('karaoke', { hash: '#song=one' }); await q.up(); await q.until(() => q.yt.vid); q.yt.on.onError({ data: 150 }); ok(q.yt.vid === 'BBBBBBBBBBB', 'an upload that won’t play switches to the next one'); })(),
    (async () => { const q = open('karaoke', { hash: '#song=one', still: true }); await q.up(); q.yt.play(); q.yt.t = 1.5 + 15; await q.until(() => q.d.querySelector('.line.now .kw.hit')); ok(!q.d.querySelector('.fly') && q.d.querySelector('.line.now'), 'with motion turned down nothing flies'); })(),
  ]);
  const V = JSON.parse(rd('version.json')).v, src = rd('karaoke/index.html'); ok(new RegExp('const VERSION = ' + V + ';').test(src) && [...src.matchAll(/lib\/[\w.]+\?v=(\d+)/g)].every(m => Number(m[1]) === V), 'its version and its lib files match version.json: v' + V);
  ok(!/diyo|garland|temple|🪔/i.test(src), 'the look stays cultural, nothing religious');
  const sql = rd('db/schema.sql'); ok(/create table if not exists public\.word_times/.test(sql) && /alter table public\.word_times enable row level security/.test(sql) && /"edit word times"[^;]*is_editor\(\)\) with check \(public\.is_editor\(\)\)/.test(sql), 'the timing table is in the schema: anyone reads, only editors write');
  const notes = sql.slice(sql.indexOf('create table if not exists public.song_notes')); ok(/word_times add column if not exists fixes jsonb/.test(sql) && /alter table public\.song_notes enable row level security/.test(notes) && /revoke all on public\.song_notes from anon/.test(notes) && (notes.match(/create policy/g) || []).length === 1 && /for all to authenticated using \(public\.is_editor\(\)\) with check \(public\.is_editor\(\)\)/.test(notes), 'corrected words sit with it, and a song’s line meanings are for editors only');
} };

(async () => {
  const only = process.argv[2]; if (only && !parts[only]) throw new Error('No part ' + only);
  for (const x of only ? [only] : Object.keys(parts)) await parts[x]();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
