/* The study page: today's song, the five steps, the word quiz, songs coming back, and progress kept and moved. */
const { open, rd } = require('./pages.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const state = p => JSON.parse(p.w.localStorage.getItem('jhapat.study') || '{}');
const NOW = '2027-01-05T09:00:00';
(async () => {
  const notes = JSON.stringify({ one: { title: 'Rain', gist: 'About rain.', song: 'The story.', who: 'Band A', artist: 'They sing.', sources: [['A paper', 'https://example.com/a']] } });
  const p = open('study', { now: NOW, notes }), { w, d, yt, click, type, sleep } = p; await sleep(60);

  // today
  ok(/Test Rain/.test(d.querySelector('.today h1').textContent) && /1 of 2/.test(d.querySelector('.today .kicker').textContent), 'today’s song is the first on the dohori list');
  ok(d.querySelector('.today .btn.primary').textContent === 'Start' && d.querySelectorAll('.dots i').length === 5 && !d.querySelector('.dots i.on'), 'with Start and five empty steps');
  ok(/noindex/.test(d.querySelector('meta[name=robots]').content) && !/study\//.test(rd('sitemap.xml') + rd('index.html')), 'the page stays out of search and isn’t linked from the game');

  // the song: listen
  click('.today .btn.primary'); await sleep(60);
  ok(!d.querySelector('#songview').hidden && d.querySelector('#home').hidden && w.location.hash === '#song=one/listen', 'Start opens the song on Listen');
  ok(yt.vid === 'AAAAAAAAAAA' && yt.st === 5 && yt.loads.length === 0, 'the first-ranked upload waits, ready to play, without starting by itself');
  ok(d.querySelectorAll('.ln').length === 6 && d.querySelectorAll('.pause').length === 1 && /yo chithi aaja/.test(d.querySelector('.ln .r').textContent), 'every line shows, with roman letters under it: ' + d.querySelector('.ln .r').textContent);
  click('[data-act="roman"]'); ok(!d.querySelector('.ln .r') && state(p).roman === false, 'roman letters switch off, and that’s remembered'); click('[data-act="roman"]');
  yt.play(); yt.t = 14.2 + 1.5; await sleep(60);
  ok(d.querySelector('.ln.on').dataset.i === '1' && d.querySelector('.ln.on .w.now'), 'the line and the word being sung light up, allowing for the upload’s offset');
  ok(d.querySelector('#playBtn').textContent.includes('Pause'), 'Play turns into Pause');
  click(d.querySelectorAll('.ln')[1].querySelector('.w')); // आकाशमा
  ok(!d.querySelector('#sheet').hidden && /in sky/.test(d.querySelector('#sheet .mean').textContent) && /\+ मा/.test(d.querySelector('.parts').textContent), 'a tapped word says what it means and shows its ending: ' + d.querySelector('#sheet .mean').textContent);
  click('#sheet [data-act="mark"][data-arg="0"]'); await sleep(5);
  ok(state(p).words['आकाश'].due === '2027-01-06' && d.querySelector('.ln .w.learn'), 'Learn it puts it in tomorrow’s quiz and underlines it');
  click('[data-act="done"][data-arg="listen"]');
  ok(w.location.hash === '#song=one/words' && d.querySelector('[data-act="step"][data-arg="listen"]').classList.contains('done') && !d.querySelector('#streak').hidden, 'finishing a step ticks it, moves on and starts the streak');

  // words
  const main = () => d.querySelector('.deck .nw').textContent;
  const deckWords = []; let guard = 0; while (d.querySelector('.deck') && guard++ < 30) { deckWords.push(main()); click('[data-act="judge"][data-arg="' + (deckWords.length % 2) + '"]'); }
  ok(deckWords.length >= 8 && !deckWords.includes('आकाश') && !deckWords.includes('यो') && !deckWords.includes('baby') && deckWords.includes('लेख्नु') && deckWords.includes('पर्नु') && deckWords.filter(x => x === 'पानी').length === 1, 'each word comes up once by its dictionary form, without the small words, English or ones already sorted: ' + deckWords.join(' '));
  ok(deckWords.includes('ठ्याङठुङ'), 'a word the bank doesn’t have is there too');
  ok(/\d+ words/.test(d.querySelector('.head2').textContent) && /Small words/.test(d.querySelector('#step details').textContent), 'then the whole list, with the small words folded away');
  click('[data-act="word"][data-arg="ठ्याङठुङ"]'); type('#sheet #mine', 'a made-up sound'); await sleep(400);
  ok(state(p).words['ठ्याङठुङ'].mine === 'a made-up sound' && /claude\.ai\/new\?q=/.test(d.querySelector('#sheet a').href), 'you can write its meaning in, or ask Claude'); d.querySelector('#sheet a').addEventListener('click', e => e.preventDefault()); click('#sheet a'); await sleep(10); ok(/ठ्याङठुङ/.test(p.db.copied) && /Test Rain/.test(p.db.copied), 'the question is copied as well, in case Claude opens empty'); click('[data-act="hide"]');
  click('[data-act="done"][data-arg="words"]');

  // lines
  ok(/Line 1 of 5/.test(p.text()) && d.querySelectorAll('#gloss .gl').length === 4 && /write/.test(d.querySelectorAll('#gloss .me')[3].textContent), 'line by line: four words with their English, a repeated line only once');
  type('#mean', 'I will write this letter today'); await sleep(400);
  click('[data-act="ln"][data-arg="1"]'); ok(/Line 2 of 5/.test(p.text()) && d.querySelector('#mean').value === '', 'Next goes to the next line');
  click('[data-act="ln"][data-arg="1"]'); ok(/sung 2 times/.test(p.text()), 'a chorus says how often it’s sung');
  click('.head2 [data-act="hear"]'); ok(Math.abs(yt.seeks[yt.seeks.length - 1] - (18 + 1.5 - 0.4)) < 0.01 && yt.st === 1 && d.querySelector('#loopBtn').getAttribute('aria-pressed') === 'true', 'Hear it plays just that line, round and round');
  await sleep(750); const n = yt.seeks.length; yt.t = 22.4 + 1.5; await sleep(80); ok(yt.seeks.length === n + 1 && yt.seeks[n] < 20, 'back to its start when it ends');
  click('#loopBtn'); ok(d.querySelector('#loopBtn').getAttribute('aria-pressed') === 'false', 'Loop turns off');
  click('[data-act="ln"][data-arg="1"]'); click('[data-act="ln"][data-arg="1"]'); ok(/a made-up sound/.test(d.querySelector('#gloss').textContent), 'your own meaning shows under the word');
  click('[data-act="done"][data-arg="lines"]');

  // story
  ok(/About rain/.test(p.text()) && /The story/.test(p.text()) && d.querySelector('a[href="https://example.com/a"]') && /I will write this letter today/.test(d.querySelector('#step details').textContent), 'the story step has your lines, the notes and their sources');
  type('#whole', 'Someone writes a letter in the rain'); await sleep(400); ok(state(p).songs.one.say === 'Someone writes a letter in the rain', 'what you write is kept');
  click('[data-act="done"][data-arg="story"]');

  // by heart
  ok(d.querySelectorAll('.lv .btn').length === 4 && !d.querySelector('.w.gap'), 'by heart starts with every word showing');
  click('.lv [data-arg="1"]'); const some = d.querySelectorAll('.w.gap').length; click('.lv [data-arg="2"]'); const first = d.querySelectorAll('.w.gap').length;
  ok(some > 0 && some < first && /^पा…$/.test([...d.querySelectorAll('.w.gap')].find(x => /^पा/.test(x.textContent)).textContent), 'some gaps, then only first letters: ' + some + ' and ' + first);
  click('.lv [data-arg="3"]'); ok(d.querySelectorAll('.w.gap').length === first && !/[\u0900-\u097f]/.test([...d.querySelectorAll('.w.gap')].map(x => x.textContent).join('')), 'then nothing to read');
  const gap = d.querySelector('.w.gap'); click(gap); ok(gap.textContent === 'यो' && gap.classList.contains('shown'), 'a tap on a gap peeks');
  yt.play(); yt.t = 19 + 1.5; await sleep(60); yt.t = 23 + 1.5; await sleep(80); ok([...d.querySelectorAll('.ln[data-i="2"] .w')].every(x => !x.classList.contains('gap')), 'words show once they’ve been sung');
  click('[data-act="sang"][data-arg="1"]'); await sleep(40);
  ok(state(p).songs.one.done === '2027-01-05' && state(p).songs.one.due === '2027-01-08' && w.location.hash === '#today' && yt.st === 2, 'all five done: the song comes back in three days, and the video stops');
  ok(/Done for today/.test(p.text()) && /Tomorrow: Test Sun/.test(p.text()), 'today is done, and tomorrow’s song is named');

  // songs and words tabs
  click('[data-act="tab"][data-arg="songs"]'); await sleep(20); ok(d.querySelectorAll('.songrow').length === 2 && /By heart/.test(d.querySelector('.songrow').textContent), 'Songs lists the dohori playlist, with what’s known by heart');
  click('[data-act="scope"][data-arg="all"]'); type('#q', 'oter'); ok(d.querySelectorAll('.songrow').length === 1 && /Other Song/.test(p.text()), 'all of Jhapat can be searched, by how it sounds');
  click('[data-act="tab"][data-arg="words"]'); await sleep(20); ok(/known/.test(p.text()) && d.querySelectorAll('.wrow').length >= 9, 'Words collects every word sorted');
  click('[data-act="scan"]'); await sleep(40); ok(/of the words sung have a meaning/.test(p.text()), 'it can check the list for words the bank lacks'); click('[data-act="copyMissing"]'); await sleep(10);
  ok(/ठ्याङठुङ · 1 · Test Rain/.test(p.db.copied) && /a made-up sound/.test(p.db.copied) && !/चिठी/.test(p.db.copied), 'and copies single words with counts, and the meanings you wrote');

  // the next day: a new song and a quiz
  const saved = p.w.localStorage.getItem('jhapat.study'), p2 = open('study', { now: '2027-01-06T08:00:00', store: { 'jhapat.study': saved } }); await sleep(60);
  ok(/Test Sun/.test(p2.d.querySelector('.today h1').textContent) && /1 day/.test(p2.d.querySelector('#streak').textContent), 'the next day brings the next song, and the streak holds');
  p2.click('[data-act="quiz"]'); const total = Number(p2.text().match(/(\d+) to go/)[1]); ok(total >= 4 && !p2.d.querySelector('.deck .mean').textContent, 'the quiz shows a word without its meaning: ' + total);
  const k0 = p2.d.querySelector('.deck .nw').textContent; p2.click('[data-act="reveal"]'); ok(p2.d.querySelector('.deck .mean').textContent.length > 1, 'Show meaning shows it'); p2.click('[data-act="ans"][data-arg="0"]');
  let g = 0; while (p2.d.querySelector('[data-act="reveal"]') && g++ < 40) { p2.click('[data-act="reveal"]'); p2.click('[data-act="ans"][data-arg="1"]'); }
  const S2 = state(p2); ok(g === total && S2.words[k0].due === '2027-01-07' && Object.values(S2.words).filter(x => x.b === 1).length === total - 1, 'a missed word comes round again the same day and is asked tomorrow; the rest wait: ' + g);
  ok(/first time/.test(p2.text()), 'and it says how it went');
  const p3 = open('study', { now: '2027-01-08T08:00:00', store: { 'jhapat.study': p2.w.localStorage.getItem('jhapat.study') } }); await sleep(60);
  ok(/Sing again/.test(p3.text()), 'three days on, the finished song is back'); p3.click([...p3.d.querySelectorAll('.songrow')].find(x => /Test Rain/.test(x.textContent))); await sleep(60);
  ok(p3.w.location.hash === '#song=one/heart' && p3.d.querySelector('.lv [data-arg="3"]').getAttribute('aria-pressed') === 'true', 'straight to singing it from memory'); p3.click('[data-act="sang"][data-arg="1"]'); await sleep(30);
  ok(state(p3).songs.one.due === '2027-01-15', 'still known: it waits a week');

  // moving progress, no connection, roman lyrics, the version check
  p3.click('[data-act="copyAll"]'); await sleep(10); const p4 = open('study', { now: '2027-01-08T09:00:00' }); await sleep(60); p4.type('#paste', p3.db.copied); p4.click('[data-act="putAll"]'); ok(state(p4).songs.one.done === '2027-01-05' && Object.keys(state(p4).words).length === Object.keys(state(p3).words).length, 'progress copied from one device goes into another');
  p4.type('#paste', 'nonsense'); p4.click('[data-act="putAll"]'); ok(/isn’t copied progress/.test(p4.d.querySelector('#toast').textContent), 'anything else is refused');
  const p5 = open('study', { now: NOW, hash: '#song=two/lines' }); await sleep(80); ok(p5.d.querySelectorAll('#gloss .gl').length === 3 && /sunshine/.test(p5.d.querySelector('#gloss').textContent) && /today/.test(p5.d.querySelector('#gloss').textContent), 'lyrics in roman letters get their meanings too');
  const db = require('./pages.js').makeDb(); db.down = true; const p6 = open('study', { now: NOW, db, hash: '#song=one' }); await sleep(80); ok(/Couldn’t reach/.test(p6.text()) && p6.d.querySelector('[data-act="retry"]'), 'without the database it says so'); db.down = false; p6.click('[data-act="retry"]'); await sleep(60); ok(p6.d.querySelectorAll('.ln').length === 6, 'and Try again works');
  const V = JSON.parse(rd('version.json')).v, src = rd('study/index.html'); ok(new RegExp('const VERSION = ' + V + ';').test(src) && [...src.matchAll(/lib\/[\w.]+\?v=(\d+)/g)].length === 3 && [...src.matchAll(/lib\/[\w.]+\?v=(\d+)/g)].every(m => Number(m[1]) === V), 'its version and its lib files match version.json: v' + V);
  const p7 = open('study', { now: NOW, ver: V + 1 }); await sleep(80); ok(!p7.d.querySelector('#update').hidden, 'a newer version offers a reload');
  const n1 = JSON.parse(rd('study/notes.json')); ok(Object.values(n1).every(x => x.title && x.gist && x.song && x.artist && x.sources.length && x.sources.every(s => /^https:\/\//.test(s[1]))), 'every researched song note names its sources: ' + Object.keys(n1).length);

  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
