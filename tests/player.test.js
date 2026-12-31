// Smoke test: load the page in jsdom with fake YouTube players and drive the main flows.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.pages.dev/', pretendToBeVisual: true });
const w = dom.window, d = w.document;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// fake YT: every player keeps its own video, time, state and mute
const calls = [], fakes = [];
let autoplayBlocked = false, fakeMuted = false, refuseUnmute = false, seeks = [], fakeDur = 0;
const boxOf = f => d.getElementById('box' + f.id.slice(2));
const front = () => fakes.find(f => boxOf(f).classList.contains('front'));
w.YT = { Player: function (id, opts) {
  const me = this; me.id = id; me.events = opts.events; me.cur = { vid: null, t: 0, st: -1 }; me.muted = false;
  fakes.push(me);
  const fire = st => setTimeout(() => me.events.onStateChange({ data: st, target: me }), 5);
  me.loadVideoById = o => {
    calls.push(Object.assign({ p: me, front: boxOf(me).classList.contains('front') }, o));
    me.cur = { vid: o.videoId, t: o.startSeconds, st: autoplayBlocked && !me.muted ? -1 : 1 };
    if (me.cur.st === 1) fire(1);
  };
  me.isMuted = () => fakeMuted || me.muted;
  me.mute = () => { me.muted = true; };
  me.unMute = () => { if (!refuseUnmute) me.muted = false; };
  me.getDuration = () => fakeDur;
  me.getCurrentTime = () => me.cur.t;
  me.getPlayerState = () => me.cur.st;
  me.getVideoData = () => ({ video_id: me.cur.vid });
  me.pauseVideo = () => { if (me.cur.st !== 2) { me.cur.st = 2; fire(2); } };
  me.playVideo = () => { me.cur.st = 1; fire(1); };
  me.stopVideo = () => { me.cur.st = 5; };
  me.seekTo = s => { seeks.push(s); me.cur.t = s; };
  setTimeout(() => opts.events.onReady({ target: me }), 0);
} };
w.onYouTubeIframeAPIReady();

const click = sel => { const el = d.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
const change = (sel, on) => { const el = d.querySelector(sel); el.checked = on; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const mainCalls = () => calls.filter(c => c.front);
const lastMain = () => mainCalls().slice(-1)[0];
const state = () => JSON.parse(w.localStorage.getItem('jhapat.v1'));
const songOf = c => state().songs.find(x => x.videos[x.vi] === c.videoId);
const onSet = () => new Set(state().items.filter(i => i.on).map(i => i.id));
const tableTimes = s => { const on = onSet(); return s.tags.filter(t => on.has(t.item)).map(t => ({ at: t.t + (s.offset || 0), item: t.item })).sort((a, b) => a.at - b.at); };


// The database's catalog() from playlists in their old bundle shape: every song once, each playlist as a list of its songs
const catOf = (...bs) => { const songs = new Map(); bs.forEach(b => b.songs.forEach(x => songs.set(x.id, x)));
  return { items: bs[0].items, songs: [...songs.values()], playlists: bs.map(b => ({ id: b.id, name: b.name, description: b.description || null, songs: b.songs.map(x => x.id) })) }; };
const mkSong = (id, tags) => ({ id, title: 'Song ' + id, artist: 'A', status: 'tagged', videos: [{ yt: (id + 'xxxxxxxxxxx').slice(0, 11), offset: 0, synced: true }], tags });
// Item balance: Maya is in all 14 songs, Paani in 4, Chithi in 2
const IT9 = [{ id: 'maya', name: 'Maya', dev: 'माया' }, { id: 'paani', name: 'Paani', dev: 'पानी' }, { id: 'chithi', name: 'Chithi', dev: 'चिठी' }];
const S9 = [];
for (let k = 0; k < 14; k++) { const tg = [['maya', 30], ['maya', 95]]; if (k < 4) tg.push(['paani', 60]); if (k >= 12) tg.push(['chithi', 140]); S9.push(mkSong('e' + k, tg)); }
const B9 = { id: 'party-mix', name: 'Nepali Party Mix', items: IT9, songs: S9 };

// The sections come in parts that don't need each other, so `npm test` runs them at the same time: node tests/player.test.js a (or b, c, d, e; none: all)
// parts: a b c d e
const part = process.argv[2], want = x => !part || part === x;

(async () => {
  await sleep(30);
  ok(fakes.length === 2, 'desktop gets two players: one in front, one getting the next song ready');

  if (want('a')) {
  // 1. Start a round
  ok(d.querySelector('.now .title').textContent.includes('Start'), 'idle card shows before first drop');
  ok(d.querySelector('.now .meta').textContent.includes('7–10 seconds'), 'idle card says the 7–10s run-up');
  click('[data-act="next"]');
  ok(mainCalls().length === 1, 'Start loads a video');
  const S = state();
  ok(S.songs.length === 16 && S.seedV === 4 && S.settings.minLead === 7 && S.settings.maxLead === 10, 'fresh state: 16 songs, run-up 7–10s');
  const song = songOf(lastMain());
  ok(!!song && song.tags.length > 0, 'picked a song that has tags: ' + (song && song.title));
  ok(d.querySelector('.now .title').textContent === song.title, 'now-playing card shows the song');

  // 2. Many drops: the first table word after the drop arrives 7–10s later when there is room,
  //    and the drop never lands on the tail of an earlier table word
  let bad = 0, long = 0, close = 0, n = 0; const seen = new Set();
  for (let k = 0; k < 400; k++) {
    click('[data-act="next"]');
    const c = lastMain(), s = songOf(c);
    seen.add(s.id);
    const ts = tableTimes(s).map(x => x.at);
    const nextWord = ts.find(t => t > c.startSeconds), prevWord = [...ts].reverse().find(t => t <= c.startSeconds);
    const lead = nextWord - c.startSeconds;
    n++;
    if (!(lead > 0.9 && lead <= 10.05)) { bad++; if (bad < 4) console.log('  odd lead', s.id, c.startSeconds.toFixed(2), nextWord, lead); }
    if (lead >= 6.95) long++;
    if (prevWord !== undefined && c.startSeconds - prevWord < 1.15) { close++; if (close < 4) console.log('  close to previous word', s.id, prevWord, c.startSeconds.toFixed(2)); }
  }
  ok(bad === 0, `400 drops: first table word arrives 1–10s after the drop (bad=${bad})`);
  // every line drops once a round now, short ones (4.5–7 s) too, full ones first: these packed seed songs give about 77% full run-ups, the real songs 92–96%
  ok(long / n >= 0.72, `most drops get the full 7–10s run-up: ${long}/${n}`);
  ok(close === 0, `no drop starts within 1.2s after an earlier table word (close=${close})`);
  ok(![...seen].some(id => ['chiyabari', 'gurasai', 'bistarai', 'mayaraicha'].includes(id)), 'never picks untagged or Maya-only songs');
  ok(seen.size >= 10, 'picks across ' + seen.size + ' songs: ' + [...seen].join(','));

  // 3. No repeats until the list is used up
  click('[data-act="reset"]');
  const order = [];
  for (let k = 0; k < 3; k++) { click('[data-act="next"]'); order.push(lastMain().videoId); }
  ok(new Set(order).size === 3, 'three drops in a row hit three different songs');

  // 3b. Replay the drop jumps back to the drop point in the video that's playing: no reload, so the video box doesn't go black
  const vid3 = front().cur.vid, start3 = front().cur.t, loads3 = mainCalls().length;
  click('[data-act="reveal"]');
  front().cur.t = start3 + 25; front().cur.st = 0; front().events.onStateChange({ data: 0, target: front() }); // the song played on and ended
  const ending3 = d.querySelector('.now').textContent.includes('Next song in a moment');
  click('[data-act="replay"]');
  ok(mainCalls().length === loads3 && front().cur.vid === vid3 && front().cur.t === start3 && front().cur.st === 1 && seeks[seeks.length - 1] === start3,
    'Replay the drop seeks back to the drop point and plays, without loading the video again');
  ok(ending3 && !!d.querySelector('.now [data-act="reveal"]') && !d.querySelector('.now').textContent.includes('Next song in a moment'),
    'after the song ended, Replay hides the word again and stops it rolling on to the next song');
  front().cur.vid = 'XXXXXXXXXXX'; // something else is in the player now
  click('[data-act="replay"]');
  ok(mainCalls().length === loads3 + 1 && lastMain().videoId === vid3 && lastMain().startSeconds === start3, 'with another video in the player, Replay loads the song again at the drop point');

  // 4. Tagging a new song
  click('[data-act="tab"][data-arg="songs"]');
  ok(d.querySelectorAll('.songbtn').length === 16, 'songs tab lists 16 songs: ' + d.querySelectorAll('.songbtn').length);
  click('[data-act="open"][data-arg="chiyabari"]');
  click('[data-act="tap"][data-arg="chiya"]');
  let F = state().songs.find(s => s.id === 'chiyabari');
  ok(F.tags.length === 0, 'tapping before pressing Play does not tag the wrong video');
  click('[data-act="tstart"]');
  ok(lastMain().videoId === '1mdiDuh-bUI' && lastMain().startSeconds === 0, 'Play from start loads this song at 0');
  front().cur.t = 12.5;
  click('[data-act="tap"][data-arg="chiya"]');
  F = state().songs.find(s => s.id === 'chiyabari');
  ok(F.tags.length === 1 && Math.abs(F.tags[0].t - 12.2) < 0.001, 'tap saves current time minus 0.3s delay: ' + JSON.stringify(F.tags[0]));
  click('[data-act="undo"]');
  F = state().songs.find(s => s.id === 'chiyabari');
  ok(F.tags.length === 0, 'undo removes the tap');

  // 5. Tap-sync on Phoolko Aankhama
  click('[data-act="back"]');
  click('[data-act="open"][data-arg="phoolko"]');
  ok(d.body.textContent.includes('Check sync'), 'Phoolko shows Check sync');
  click('[data-act="sync"]');
  front().cur.t = 33.0;
  click('[data-act="synctap"]');
  const P = state().songs.find(s => s.id === 'phoolko');
  ok(Math.abs(P.offset - 2.96) < 0.001 && P.sync === 'ok', 'sync sets offset from the first phool (29.74 → heard 32.70): ' + P.offset);
  ok(d.querySelector('.tagrow .time').textContent === '0:32.7', 'tag list shows synced time');

  // 6. Embedding blocked → falls back to the next upload
  click('[data-act="back"]');
  click('[data-act="open"][data-arg="simsime"]');
  click('[data-act="tstart"]');
  front().events.onError({ data: 150, target: front() });
  const Q = state().songs.find(s => s.id === 'simsime');
  ok(Q.vi === 1 && lastMain().videoId === 'kfAh1zSTgPI', 'blocked upload switches to the backup upload');

  // 7. Items: turning everything off leaves nothing to play
  click('[data-act="tab"][data-arg="play"]');
  ['paani', 'phool', 'chiya', 'paisa', 'chithi'].forEach(id => click(`.chip[data-act="item"][data-arg="${id}"]`));
  const before7 = mainCalls().length;
  click('[data-act="next"]');
  ok(mainCalls().length === before7, 'with no items on the table, Start does nothing and explains why');
  ok(d.querySelector('#toast').textContent.includes('No song'), 'toast explains: ' + d.querySelector('#toast').textContent);

  // 8. Link parser
  click('[data-act="tab"][data-arg="songs"]');
  d.querySelector('#addLink').value = 'https://youtube.com/shorts/JTZ7jzIpe_E?si=abc';
  d.querySelector('#addTitle').value = 'Test';
  d.querySelector('#addForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  ok(state().songs.slice(-1)[0].videos[0] === 'JTZ7jzIpe_E', 'shorts link parsed');

  // 9. Phone first-tap hint (one player, as on an iPhone)
  click('[data-act="tab"][data-arg="play"]');
  ['paani', 'phool', 'chiya', 'paisa', 'chithi'].forEach(id => click(`.chip[data-act="item"][data-arg="${id}"]`));
  change('#preload', false);
  ok(state().settings.preload === false, 'preload switch saves');
  autoplayBlocked = true;
  click('[data-act="next"]');
  const drop = lastMain(), h = d.querySelector('#tapHint');
  ok(h.hidden, 'no hint straight away');
  await sleep(2600);
  ok(h.hidden, 'a computer waits longer than 2s before asking for a tap');
  await sleep(4000);
  ok(!h.hidden && h.textContent.includes('Tap ▶'), 'blocked autoplay shows the tap hint after 6s on a computer: ' + h.textContent);
  front().cur.st = 1; front().cur.t = 0; // the phone started from 0 instead of the drop point
  await sleep(600);
  ok(h.hidden, 'hint hides once it plays with sound');
  ok(drop.startSeconds < 1.5 || Math.abs(front().cur.t - drop.startSeconds) < 0.01, 'started from 0 → jumped to the drop point ' + drop.startSeconds.toFixed(2));
  autoplayBlocked = false; fakeMuted = true;
  click('[data-act="next"]');
  await sleep(2600);
  ok(!h.hidden && h.textContent.includes('sound on'), 'muted playback asks for a tap to unmute: ' + h.textContent);
  fakeMuted = false;
  await sleep(600);
  ok(h.hidden, 'unmuted → hint hides');

  // 10a. Drop past the end of a short upload → skips, but never loops forever
  fakeDur = 2; const before10 = mainCalls().length;
  click('[data-act="next"]');
  await sleep(2500);
  const skips = mainCalls().length - before10 - 1;
  ok(skips >= 1 && skips <= 3, 'drops past the video end skip to another song, capped at 3: ' + skips + ' skips');
  ok(d.querySelector('#toast').textContent.length > 0, 'skip explains itself: ' + d.querySelector('#toast').textContent);
  fakeDur = 0;
  click('[data-act="next"]');
  await sleep(500);

  } if (want('e')) {
  // 12. Background preloading
  const h = d.querySelector('#tapHint');
  change('#preload', true);
  click('[data-act="next"]');
  await sleep(500 + 3300);
  const spares = () => calls.filter(c => !c.front);
  let sc = spares().slice(-1)[0];
  ok(!!sc && sc.p.muted && sc.p.cur.st === 2, 'the player behind loads the next drop muted and holds it paused');
  ok(sc && songOf(sc).id !== songOf(lastMain()).id, 'it is a different song from the one playing');
  ok(d.querySelector('.now .meta').textContent.includes('next song ready'), 'now-playing card says the next song is ready');
  const nMain = mainCalls().length, oldFront = front();
  click('[data-act="next"]');
  ok(mainCalls().length === nMain, 'Next swaps to the ready player instead of loading');
  ok(front() === sc.p && front() !== oldFront, 'the ready player comes to the front');
  ok(Math.abs(front().cur.t - sc.startSeconds) < 0.01 && front().cur.st === 1 && !front().muted, 'it plays from the drop point with sound');
  ok(oldFront.cur.st === 2 && oldFront.muted, 'the old one is paused and muted behind');
  ok(d.querySelector('.now .title').textContent === songOf(sc).title, 'now-playing card shows the swapped-in song');
  await sleep(500 + 3300);
  sc = spares().slice(-1)[0];
  ok(sc.p === oldFront && sc.p.cur.st === 2, 'the old front player now gets the next one ready');
  // turning off the planned word's item re-plans the next song
  const plannedItem = tableTimes(songOf(sc)).find(x => x.at > sc.startSeconds).item;
  const nSpare = spares().length;
  click(`.chip[data-act="item"][data-arg="${plannedItem}"]`);
  await sleep(1500);
  const sc2 = spares().slice(-1)[0];
  const next2 = sc2 && tableTimes(songOf(sc2)).find(x => x.at > sc2.startSeconds);
  ok(spares().length === nSpare + 1 && next2 && next2.item !== plannedItem, 'turning off ' + plannedItem + ' re-plans the next song (' + (next2 && next2.item) + ')');
  click(`.chip[data-act="item"][data-arg="${plannedItem}"]`);
  await sleep(1500);
  // a browser that refuses sound after the swap → hint, then back to one player
  refuseUnmute = true;
  const nMain2 = mainCalls().length;
  click('[data-act="next"]');
  ok(mainCalls().length === nMain2, 'swapped again');
  await sleep(2600);
  ok(!h.hidden && h.textContent.includes('sound on'), 'if the swapped player stays muted, it asks for a tap: ' + h.textContent);
  refuseUnmute = false; front().muted = false;
  await sleep(600);
  click('[data-act="next"]');
  ok(mainCalls().length === nMain2 + 1, 'after a refused swap, Next loads in the front player again');
  const nSpare3 = spares().length;
  await sleep(4000);
  ok(spares().length === nSpare3, 'and stops getting songs ready behind');

  // 14. Small video
  change('#small', true);
  ok(d.querySelector('.stage').classList.contains('small') && state().settings.small === true, 'small video shrinks the box and saves');
  change('#small', false);
  ok(!d.querySelector('.stage').classList.contains('small'), 'and back');

  // 10. Embed refused (no referrer) → full cover with the web link
  front().events.onError({ data: 153, target: front() });
  const b = d.querySelector('#blocked');
  ok(!b.hidden && b.textContent.includes('jhapat.live'), 'error 153 shows the cover with the web link');
  ok(d.querySelector('#idle').hidden, 'idle text is actually hidden now');

  } if (want('b')) {
  // 11. An older save upgrades: new songs added, untagged seed songs get timings, the user's own songs and tags stay
  const oldState = { v: 1, seedV: 3, settings: { minLead: 3, maxLead: 8, autoNext: true, lag: 0.3 }, played: [], lastSong: null,
    items: [{ id: 'paani', name: 'Paani', words: 'paani', on: true }, { id: 'paisa', name: 'Paisa', words: 'paisa', on: true }],
    songs: [{ id: 'simsime', title: 'Sim Sime Panima', videos: ['7zpqYNZFdNI'], vi: 0, offset: 0, sync: 'ok', tags: [] },
            { id: 'baanma', title: 'Baan Ma Fulyo Phool', videos: ['5wxm1PAv3cE'], vi: 0, offset: 0, sync: 'ok', tags: [{ item: 'paani', t: 5, src: 'tap' }] },
            { id: 's1', title: 'My Song', videos: ['abcdefghijk'], vi: 0, offset: 0, sync: 'ok', tags: [{ item: 'paani', t: 10, src: 'tap' }] }] };
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.pages.dev/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('jhapat.v1', JSON.stringify(oldState)); } });
  const U = JSON.parse(dom2.window.localStorage.getItem('jhapat.v1'));
  ok(U.seedV === 4 && U.songs.length === 17, 'old save upgraded to 17 songs (16 seed + My Song): ' + U.songs.length);
  ok(U.settings.minLead === 7 && U.settings.maxLead === 10 && U.settings.preload === true, 'old default run-up 3–8s becomes 7–10s');
  ok(U.songs.find(x => x.id === 's1').tags.length === 1, 'user song kept');
  ok(U.songs.find(x => x.id === 'baanma').tags.length === 1, 'user-tagged seed song left alone');
  ok(U.songs.find(x => x.id === 'simsime').tags.length === 17, 'untagged seed song got the new timings');
  ok(/daam/.test(U.items.find(x => x.id === 'paisa').words) && U.items.some(x => x.id === 'chithi'), 'items upgraded');
  const kept = { ...oldState, settings: { minLead: 5, maxLead: 6, autoNext: true, lag: 0.3 } };
  const dom2b = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.pages.dev/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('jhapat.v1', JSON.stringify(kept)); } });
  const U2 = JSON.parse(dom2b.window.localStorage.getItem('jhapat.v1'));
  ok(U2.settings.minLead === 5 && U2.settings.maxLead === 6, 'a run-up someone chose themselves is kept');

  // 13. iPhone: one player only, and the preload switch explains why it's off
  const dom3 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) {
      Object.defineProperty(win.navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
      win.__made = 0; win.YT = { Player: function () { win.__made++; } };
    } });
  dom3.window.onYouTubeIframeAPIReady();
  ok(dom3.window.__made === 1, 'iPhone gets one player');
  const pl3 = dom3.window.document.querySelector('#preload');
  ok(pl3.disabled && !pl3.checked && dom3.window.document.body.textContent.includes('Not on iPhone'), 'and the preload switch is off with the reason');


  // 15. Songs from the database's catalog replace the built-in list, keep the table choices, and use each upload's offset.
  //     A phone with no room to store the catalog keeps its songs in the save, as before v30.
  const bundle = { id: 'party-mix', name: 'Nepali Party Mix', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }, { id: 'maya', name: 'Maya', dev: 'माया' }, { id: 'rumal', name: 'Rumal', dev: 'रुमाल' }],
    songs: [{ id: 'kaha', title: 'Kaha Hola Ghar', artist: 'Karma Band', status: 'tagged', videos: [{ yt: 'jU7L4KDAT6w', offset: 0, synced: true }, { yt: 'CCCCCCCCCCC', offset: 2.5, synced: true }], tags: [['paani', 96.5], ['maya', 70.1]] },
            { id: 'novid', title: 'No Upload', artist: '', status: 'tagged', videos: [], tags: [['paani', 20]] }] };
  const saved = JSON.parse(w.localStorage.getItem('jhapat.v1')); saved.items.find(i => i.id === 'maya').on = true;
  let fetched = null;
  const dom4 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('jhapat.v1', JSON.stringify(saved));
      const set = win.Storage.prototype.setItem; win.Storage.prototype.setItem = function (k, v) { if (k === 'jhapat.cat') throw new Error('quota'); return set.call(this, k, v); };
      win.fetch = async (url, o) => { if (/\/rest\/v1\//.test(url)) fetched = { url, o }; // the stamp first, GitHub's copy not made yet, then the catalog itself
        if (/catalog_stamp/.test(url)) return { ok: true, json: async () => 'aaaa1111aaaa1111aaaa1111aaaa1111' };
        if (/raw\.githubusercontent/.test(url)) return { ok: false, status: 404, json: async () => null };
        return { ok: true, json: async () => Object.assign(catOf(bundle), { stamp: 'aaaa1111aaaa1111aaaa1111aaaa1111' }) }; }; } });
  await sleep(50);
  const D4 = JSON.parse(dom4.window.localStorage.getItem('jhapat.v1')), d4 = dom4.window.document;
  ok(fetched && /rpc\/catalog$/.test(fetched.url) && !fetched.o.body && fetched.o.headers.apikey.startsWith('sb_publishable_'), 'asks the database for its catalog, in one call with the public key');
  ok(D4.source === 'db' && D4.songs.length === 1 && D4.songs[0].id === 'kaha' && !dom4.window.localStorage.getItem('jhapat.cat'),
    'database songs replace the built-in list (songs without an upload are skipped); with no room for the catalog they stay in the save');
  ok(D4.items.find(i => i.id === 'maya').on === true && D4.items.find(i => i.id === 'rumal').on === false && D4.items.find(i => i.id === 'paani').on === true, 'table choices carry over; new items start off');
  ok(d4.querySelector('.tabs').hidden && d4.querySelector('.plbar').textContent.includes('Nepali Party Mix'), 'tagging tabs step aside and the playlist is named');
  ok(D4.songs[0].offsets.join(',') === '0,2.5', 'each upload keeps its own offset');

  // 16. Playlist picker: pick a playlist → only its items, with counts → play. Items are remembered per playlist; opened playlists work offline.
  const IT = [{ id: 'paani', name: 'Paani', dev: 'पानी' }, { id: 'phool', name: 'Phool', dev: 'फूल' }, { id: 'maya', name: 'Maya', dev: 'माया' }, { id: 'chiya', name: 'Chiya', dev: 'चिया' }];
  const B = {
    'party-mix': { id: 'party-mix', name: 'Nepali Party Mix', items: IT, songs: [mkSong('p1', [['paani', 30], ['phool', 60]]), mkSong('p2', [['paani', 40], ['maya', 80]])] },
    'love': { id: 'love', name: 'Love Songs', items: IT, songs: [mkSong('l1', [['maya', 30], ['phool', 50]]), mkSong('l2', [['maya', 45]])] },
  };
  const CAT5 = { items: IT, songs: B['party-mix'].songs.concat(B.love.songs), playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', description: 'The big one', songs: ['p1', 'p2'] },
    { id: 'love', name: 'Love Songs', description: null, songs: ['l1', 'l2'] }, { id: 'empty', name: 'Empty', description: null, songs: [] }] };
  let online = true; const asked = [];
  const net = async (url, o) => { asked.push(url.replace(/^.*\/rest\/v1\//, '') + (o && o.body ? ' ' + o.body : ''));
    if (!online) throw new Error('offline');
    return { ok: true, json: async () => (/rpc\/catalog$/.test(url) ? CAT5 : null) }; };
  const dom5 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.fetch = net; } });
  const w5 = dom5.window, d5 = w5.document, st5 = () => JSON.parse(w5.localStorage.getItem('jhapat.v1'));
  const c5 = sel => { const el = d5.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w5.MouseEvent('click', { bubbles: true })); };
  const chips5 = () => [...d5.querySelectorAll('[data-act="item"]')].map(b => b.dataset.arg + (b.getAttribute('aria-pressed') === 'true' ? '+' : '-') + b.querySelector('.n').textContent);
  await sleep(60);
  ok(asked.filter(a => !/version\.json/.test(a)).join(' ') === 'https://raw.githubusercontent.com/SachDQ/jhapat/catalog/catalog.json rpc/catalog_stamp rpc/catalog',
    'a first visit tries GitHub’s copy and the stamp, and with neither, one call brings every playlist: ' + asked.join(', '));
  ok(!d5.querySelector('[data-act="pickpl"]') && !!d5.querySelector('[data-act="next"]') && st5().playlist.id === 'all' && /Playlist\s*All songs\s*4 songs\s*Switch/.test(d5.querySelector('.plbar').textContent),
    'a first visit goes straight to Play on All songs (v49), named at the top of the table with Switch: ' + d5.querySelector('.plbar').textContent);
  ok(d5.querySelector('.plbar').tagName === 'BUTTON' && d5.querySelector('.plbar').dataset.act === 'lists' && /Switch playlist/.test(d5.querySelector('.plbar').getAttribute('aria-label')) && d5.querySelectorAll('.plbar .fan img').length === 2,
    'the whole bar is the Switch button, with the playlist’s covers as its icon');
  c5('.plbar'); await sleep(10);
  const cards5 = [...d5.querySelectorAll('[data-act="pickpl"]')];
  ok(cards5.map(c => c.dataset.arg).join(' ') === 'party-mix love all' && /Playlists/.test(d5.querySelector('.pickhead').textContent) && !d5.querySelector('[data-act="next"]'),
    'Switch opens the list: Jhapat’s playlists with All songs last (the empty playlist is left out)');
  ok(d5.querySelector('.pickhead [data-act="keeppl"]') && /All songs/.test(d5.querySelector('.pickhead [data-act="keeppl"]').textContent) && d5.querySelector('.picker').firstElementChild.classList.contains('pickhead'),
    'Back to the playlist playing sits at the top, so there’s no scrolling to keep it');
  ok(cards5[2].getAttribute('aria-current') === 'true' && /Playing/.test(cards5[2].textContent) && !/Playing/.test(cards5[0].textContent), 'the one playing is marked');
  ok(cards5[0].textContent.includes('2 songs') && cards5[0].textContent.includes('💧 2') && cards5[0].textContent.includes('The big one'), 'each playlist shows its song count, its items as emoji with counts, and its description');
  ok(cards5[2].textContent.includes('All songs') && cards5[2].textContent.includes('4 songs') && cards5[2].textContent.includes('❤️ 3'), 'All songs counts every song once: ' + cards5[2].textContent);
  ok(!!d5.querySelector('#pp-yours #mkForm #mkIn') && d5.querySelector('#pp-yours').hidden && !d5.querySelector('#pp-top').hidden && !d5.querySelector('#plFind') &&
    [...d5.querySelectorAll('.pltabs [role="tab"]')].map(b => b.dataset.arg).join(',') === 'top,yours',
    'tabs (v52): Top shows, Make your own waits under Yours; the search box waits until there are more than 8');
  const fan5 = [...cards5[2].querySelectorAll('.fan img')].map(i => i.getAttribute('src'));
  ok(fan5.length === 2 && fan5[0].includes('/p1xxxxxxxxx/') && fan5[1].includes('/l1xxxxxxxxx/'), 'its covers are each playlist’s first song');
  { const its = []; for (let k = 0; k < 11; k++) its.push({ id: 'it' + k, name: 'it' + k, dev: '' }); // a playlist with 11 items lists its 8 most common, then "+3 more"
    const sg = []; for (let j = 0; j < 11; j++) sg.push(mkSong('q' + j, its.slice(0, 11 - j).map((it, k) => [it.id, 20 + k * 15]))); // it0 is in 11 songs, it1 in 10 … it10 in 1
    const C = { items: its, songs: sg.concat(mkSong('z0', [['it0', 30]])), playlists: [{ id: 'party-mix', name: 'P', songs: ['z0'] }, { id: 'love', name: 'Love Songs', songs: sg.map(x => x.id) }] };
    const d8 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) {
      win.fetch = async () => ({ ok: true, json: async () => C }); } });
    await sleep(60);
    d8.window.document.querySelector('.plbar').dispatchEvent(new d8.window.MouseEvent('click', { bubbles: true })); await sleep(10);
    const b8 = d8.window.document.querySelector('[data-act="pickpl"][data-arg="love"] .its').textContent;
    ok(b8 === '11 songs · it0 11 · it1 10 · it2 9 · it3 8 · +7', 'a card says its song count, then its 4 most common items and how many more: ' + b8); }
  c5('[data-act="pickpl"][data-arg="love"]'); await sleep(40);
  ok(st5().playlist.id === 'love' && st5().chosen === true && !!d5.querySelector('[data-act="next"]'), 'picking a playlist loads it and opens the Play screen');
  ok(chips5().join(' ') === 'maya+2 phool+1', 'only the items in that playlist, most songs first, with how many of its songs have each; Maya, in every song, starts on: ' + chips5().join(' '));
  ok(d5.querySelector('.plbar').textContent.includes('Love Songs') && !!d5.querySelector('[data-act="lists"]'), 'the Play screen names the playlist and offers Change');
  c5('[data-act="item"][data-arg="phool"]'); await sleep(10);
  ok(st5().tables.love.includes('maya') && !st5().tables.love.includes('phool') && !st5().tables['party-mix'], 'turning Phool off is remembered for Love Songs only (the party mix that loaded first wasn’t chosen)');
  c5('[data-act="next"]'); await sleep(20);
  ok(['l1', 'l2'].includes(st5().lastSong), 'Start plays a song from the chosen playlist');
  c5('[data-act="lists"]'); await sleep(10);
  ok(d5.querySelector('[data-act="pickpl"][data-arg="love"]').getAttribute('aria-current') === 'true' && !!d5.querySelector('[data-act="keeppl"]'), 'Change shows the list with the current playlist marked and a way back');
  c5('[data-act="pickpl"][data-arg="party-mix"]'); await sleep(40);
  ok(st5().playlist.id === 'party-mix' && chips5().join(' ') === 'paani+2 maya+1 phool-1', 'a playlist opened for the first time starts with what was on the table, the ones on first: ' + chips5().join(' '));
  c5('[data-act="item"][data-arg="paani"]'); await sleep(10);
  c5('[data-act="lists"]'); await sleep(10); c5('[data-act="pickpl"][data-arg="love"]'); await sleep(40);
  ok(chips5().join(' ') === 'maya+2 phool-1', 'back on Love Songs, its own table choices come back: ' + chips5().join(' '));
  online = false;
  c5('[data-act="lists"]'); await sleep(10); c5('[data-act="pickpl"][data-arg="party-mix"]'); await sleep(40);
  ok(st5().playlist.id === 'party-mix' && chips5().join(' ') === 'maya+1 paani-2 phool-1', 'offline: a playlist opened before still loads from the phone, with its table (the ones on first): ' + chips5().join(' '));
  c5('[data-act="lists"]'); await sleep(10);
  ok(d5.querySelectorAll('[data-act="pickpl"]').length === 3, 'offline: the playlist list still shows');
  c5('[data-act="pickpl"][data-arg="all"]'); await sleep(20);
  ok(st5().playlist.id === 'all' && /All songs\s*4 songs/.test(d5.querySelector('.plbar').textContent) && chips5().join(' ') === 'maya+3 paani-2 phool-2',
    'offline too, All songs opens with every song and every item they have, Maya (in 3 of them) first: ' + chips5().join(' '));
  const keep5 = w5.localStorage.getItem('jhapat.v1'), cat5 = w5.localStorage.getItem('jhapat.cat');
  ok(JSON.parse(keep5).songs.length === 0 && JSON.parse(cat5).songs.length === 4 && !JSON.parse(keep5).bundles, 'songs are left out of the save: the stored catalog has them');
  const dom6 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('jhapat.v1', keep5); win.localStorage.setItem('jhapat.cat', cat5); win.fetch = async () => { throw new Error('offline'); }; } });
  await sleep(40);
  const d6 = dom6.window.document;
  ok(!!d6.querySelector('[data-act="next"]') && /All songs\s*4 songs/.test(d6.querySelector('.plbar').textContent),
    'reopened offline: straight to Play with the last playlist, its songs rebuilt from the stored catalog');

  // 17. A repeated line counts once: its word drops in at the first repeat with room for the run-up. Emojis show on the items.
  const IT7 = [{ id: 'paani', name: 'Paani', dev: 'पानी', emoji: '💧' }, { id: 'phool', name: 'Phool', dev: 'फूल', emoji: '🌸' }, { id: 'maya', name: 'Maya', dev: 'माया', emoji: '❤️' }];
  const chorus = { id: 'ch', title: 'Chorus Song', artist: 'A', status: 'auto', videos: [{ yt: 'chxxxxxxxxx', offset: 0, synced: true }],
    // a chorus sung four times back to back (4.5 s apart, repeat group 5) after a long intro, and one verse word
    tags: [['paani', 40, 5], ['paani', 44.5, 5], ['paani', 49, 5], ['paani', 53.5, 5], ['phool', 120, 30]] };
  const twice = { id: 'tw', title: 'Twice', artist: 'B', status: 'auto', videos: [{ yt: 'twxxxxxxxxx', offset: 0, synced: true }],
    tags: [['maya', 30, 2], ['maya', 90, 2]] }; // the same line twice, both with plenty of room
  const B7 = { id: 'party-mix', name: 'Nepali Party Mix', items: IT7, songs: [chorus, twice] };
  const dom7 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => catOf(B7) }); } });
  await sleep(60);
  const w7 = dom7.window, d7 = w7.document, c7 = sel => d7.querySelector(sel).dispatchEvent(new w7.MouseEvent('click', { bubbles: true }));
  ok([...d7.querySelectorAll('[data-act="item"] .em')].map(e => e.textContent).join('') === '💧🌸❤️', 'items show their emoji');
  const maya7 = d7.querySelector('[data-act="item"][data-arg="maya"]'); if (maya7.getAttribute('aria-pressed') !== 'true') c7('[data-act="item"][data-arg="maya"]');
  const secs = s => { const m = s.match(/(\d+):(\d+(?:\.\d+)?)/); return +m[1] * 60 + +m[2]; };
  const seen7 = { paani: [], phool: [], maya: new Set() }; let crossed = 0;
  for (let k = 0; k < 240; k++) {
    c7('[data-act="next"]'); await sleep(0);
    const start = secs(d7.querySelector('.now .meta').textContent.split('dropped in at')[1]);
    c7('[data-act="reveal"]');
    const rv = d7.querySelector('.reveal').textContent, at = secs(rv.split(' at ')[1]), item = /Paani/.test(rv) ? 'paani' : /Phool/.test(rv) ? 'phool' : 'maya';
    if (item === 'maya') seen7.maya.add(at); else seen7[item].push(at);
    if (item === 'paani' && start < 30 - 0.01) crossed++; // a run-up longer than 10 s, or starting inside an earlier word
  }
  ok(seen7.paani.length > 20 && seen7.paani.every(t => t === 40), 'every Paani drop goes before the first chorus, the one with the long intro (' + seen7.paani.length + ' drops)');
  ok(seen7.phool.length > 20, 'the chorus counts once, so the verse word isn’t crowded out: Phool ' + seen7.phool.length + ', Paani ' + seen7.paani.length);
  ok(seen7.maya.has(30) && !seen7.maya.has(90), 'a line sung twice, with room before both, drops in at the first, so the rest of the song can play on');
  ok(crossed === 0 && d7.querySelector('.reveal').textContent.match(/💧|🌸|❤️/), 'run-ups stay within 7–10 s, and the revealed word has its emoji');


  // 18. Version, folded video, short item list, settings fold, playlist covers
  const VER = JSON.parse(fs.readFileSync(require('path').join(__dirname, '..', 'version.json'), 'utf8')).v;
  ok(d.querySelector('#ver').textContent === 'v' + VER, 'the version shows at the bottom and matches version.json: ' + d.querySelector('#ver').textContent);
  const IT8 = 'paani phool chiya paisa chithi maya rakshi mutu aankha sapana raat haat'.split(' ').map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), dev: '' }));
  const B8 = { id: 'party-mix', name: 'Nepali Party Mix', items: IT8, songs: [mkSong('m1', IT8.map((it, k) => [it.id, 20 + k * 15])), mkSong('m2', [['paani', 30]]), mkSong('m3', [['paani', 30]]), mkSong('m4', [['paani', 30]])] };
  const L8 = { id: 'love', name: 'Love Songs', items: IT8, songs: [mkSong('m2', [['paani', 30]])] }; // songs in both: no All songs card, since it would add nothing
  const dom8 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) {
    win.fetch = async (url) => ({ ok: true, json: async () => (/version\.json/.test(url) ? { v: VER + 1 } : catOf(B8, L8)) }); } });
  await sleep(60);
  const w8 = dom8.window, d8 = w8.document, c8 = sel => d8.querySelector(sel).dispatchEvent(new w8.MouseEvent('click', { bubbles: true }));
  ok(!d8.querySelector('#update').hidden && d8.querySelector('#update').textContent.includes('v' + (VER + 1)), 'a newer version on the site offers a reload');
  c8('.plbar'); await sleep(10); // Switch: the playlist list
  const fan = [...d8.querySelectorAll('[data-arg="party-mix"] .fan img')].map(i => i.getAttribute('src'));
  ok(fan.length === 3 && fan[0] === 'https://i.ytimg.com/vi/m1xxxxxxxxx/mqdefault.jpg' && fan[2].includes('/m3xxxxxxxxx/'), 'a playlist card fans out its first three song covers');
  ok(d8.querySelectorAll('[data-arg="love"] .fan img').length === 1 && !d8.querySelector('[data-arg="all"]'), 'a one-song playlist shows one cover, and All songs stays away when it would add no songs');
  ok(d8.querySelector('.stage').classList.contains('off') && !d8.body.textContent.includes('Step 1 of 2'), 'the video box stays folded and the list has no step text');
  c8('[data-act="pickpl"][data-arg="party-mix"]'); await sleep(40);
  const chips8 = () => [...d8.querySelectorAll('[data-act="item"]')].map(b => b.dataset.arg);
  ok(chips8().length === 8 && d8.querySelector('[data-act="moreitems"]').textContent === '+4 more', 'twelve items show eight, then “+4 more”: ' + chips8().join(' '));
  c8('[data-act="moreitems"]'); await sleep(10);
  ok(chips8().length === 12 && d8.querySelector('[data-act="moreitems"]').textContent === 'Fewer', '“+4 more” shows them all');
  c8('[data-act="item"][data-arg="haat"]'); c8('[data-act="item"][data-arg="haat"]'); c8('[data-act="moreitems"]'); await sleep(10);
  ok(chips8().length === 9 && chips8().includes('haat') && d8.querySelector('[data-act="moreitems"]').textContent === '+3 more', 'an item tapped while open stays in view when the list folds again');
  ok(d8.querySelector('.setbody').hidden && d8.querySelector('.sethead').textContent.includes('7–10'), 'settings are folded, with the run-up in the summary');
  c8('[data-act="settings"]'); await sleep(10);
  ok(!d8.querySelector('.setbody').hidden && !!d8.querySelector('#autoNext'), 'Settings opens');
  ok(!d8.querySelector('[data-act="pause"]') && d8.querySelector('.bigrow').classList.contains('solo'), 'before the first song, Start stands alone (no idle Pause)');
  w8.YT = { Player: function (id, o) { this.loadVideoById = () => {}; this.getPlayerState = () => -1; this.isMuted = () => false; this.getDuration = () => 0; this.getCurrentTime = () => 0;
    this.getVideoData = () => ({}); this.mute = () => {}; this.stopVideo = () => {}; setTimeout(() => o.events.onReady({}), 0); } };
  w8.onYouTubeIframeAPIReady(); await sleep(20);
  c8('[data-act="next"]'); await sleep(10);
  ok(!d8.querySelector('.stage').classList.contains('off') && !!d8.querySelector('[data-act="pause"]'), 'Start opens the video box and brings Pause');

  // 19. Item balance: Maya is in all 14 songs, Paani in 4, Chithi in 2
  async function run9(clicks, drops) { // clicks: presses of Item balance + (or − when negative) from the default 5
    const dom9 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
      beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => catOf(B9) }); } });
    await sleep(60);
    const w9 = dom9.window, d9 = w9.document, c9 = sel => d9.querySelector(sel).dispatchEvent(new w9.MouseEvent('click', { bubbles: true }));
    for (const id of ['maya', 'paani', 'chithi']) if (d9.querySelector(`[data-act="item"][data-arg="${id}"]`).getAttribute('aria-pressed') !== 'true') c9(`[data-act="item"][data-arg="${id}"]`);
    c9('[data-act="settings"]');
    for (let k = 0; k < Math.abs(clicks); k++) c9(`[data-act="balance"][data-arg="${clicks > 0 ? '+' : '-'}"]`);
    const shown = d9.querySelector('#balance').textContent, odds = (d9.querySelector('.odds') || {}).textContent || '';
    const got = { maya: 0, paani: 0, chithi: 0 }, last = []; let rep = 0, itRep = 0, prevIt = null;
    for (let k = 0; k < drops; k++) {
      c9('[data-act="next"]'); await sleep(0);
      c9('[data-act="reveal"]');
      const rv = d9.querySelector('.reveal').textContent, it = /Chithi/.test(rv) ? 'chithi' : /Paani/.test(rv) ? 'paani' : 'maya'; got[it]++; if (it === prevIt) itRep++; prevIt = it;
      const t = d9.querySelector('.now .title').textContent; if (last.slice(-1).includes(t)) rep++; last.push(t);
    }
    return { shown, odds, got, rep, itRep, st: JSON.parse(w9.localStorage.getItem('jhapat.v1')), summary: d9.querySelector('.sethead').textContent };
  }
  const mid = await run9(0, 300), even = await run9(5, 300), songsOnly = await run9(-5, 300);
  ok(mid.shown === '5' && mid.summary.includes('Balance 5') && /^Next drop: Maya 52% · Paani 27% · Chithi 22%$/.test(mid.odds),
    'Item balance starts at 5, shows in the summary, and gives the next drop’s odds: ' + mid.odds);
  ok(mid.got.maya > Math.max(mid.got.paani, mid.got.chithi) && Math.min(mid.got.paani, mid.got.chithi) >= 15 && mid.got.maya <= 240, // Paani ahead of Chithi is in the odds above; over 300 random drops it isn't, one run in ten
    'at 5, Maya (in every song) gets the most, but Paani and Chithi still get their turns: ' + JSON.stringify(mid.got));
  ok(even.shown === '10' && even.st.settings.balance === 10 && /Maya 33% · Paani 33% · Chithi 33%/.test(even.odds) && even.got.chithi > songsOnly.got.chithi && even.got.maya < songsOnly.got.maya,
    'at 10 every item has the same odds; at 0 the drops follow the songs: ' + JSON.stringify(even.got) + ' vs ' + JSON.stringify(songsOnly.got));
  ok(songsOnly.shown === '0' && /Maya 70% · Paani 20% · Chithi 10%/.test(songsOnly.odds), 'at 0 the odds follow the songs: ' + songsOnly.odds);
  ok(mid.itRep + even.itRep + songsOnly.itRep === 0 && mid.rep + even.rep + songsOnly.rep === 0,
    'the same item never drops twice in a row, and no song plays twice in a row (' + [mid.itRep, even.itRep, songsOnly.itRep, mid.rep, even.rep, songsOnly.rep] + ')');
  ok(new Set(even.st.played).size === even.st.played.length, 'a song played again moves to the end of the played list instead of being listed twice');
  // 19b. A song comes back for its other lines: every line for the table drops once before any comes round again
  const B9b = { id: 'party-mix', name: 'Nepali Party Mix', items: [IT9[0]], songs: [mkSong('m1', [['maya', 20], ['maya', 60], ['maya', 100]]), mkSong('m2', [['maya', 25], ['maya', 70], ['maya', 110]]), mkSong('m3', [['maya', 30], ['maya', 80]])] };
  const dom9b = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => catOf(B9b) }); } });
  await sleep(60);
  const w9b = dom9b.window, d9b = w9b.document, c9b = sel => d9b.querySelector(sel).dispatchEvent(new w9b.MouseEvent('click', { bubbles: true }));
  if (d9b.querySelector('[data-act="item"][data-arg="maya"]').getAttribute('aria-pressed') !== 'true') c9b('[data-act="item"][data-arg="maya"]');
  const pool9b = () => d9b.querySelector('.pool').textContent, start9b = pool9b(), seen9b = [];
  for (let k = 0; k < 6; k++) { c9b('[data-act="next"]'); await sleep(0); c9b('[data-act="reveal"]'); seen9b.push(d9b.querySelector('.now .title').textContent + ' ' + d9b.querySelector('.reveal').textContent.split(' at ')[1]); }
  const twice9b = seen9b.map(x => x.split(' ').slice(0, 2).join(' ')).some((x, i, a) => a.indexOf(x) !== i);
  ok(/3 songs · 8 drops left/.test(start9b) && new Set(seen9b).size === 6 && twice9b && /2 drops left/.test(pool9b()),
    'songs come back for their other lines, a different line each time: ' + start9b + ' → ' + pool9b() + ' | ' + seen9b.join(', '));

  // 20. Drop points: a word sung right behind another table word is never a drop; a word with less room gets a shorter run-up
  const IT10 = [{ id: 'maya', name: 'Maya', dev: 'माया' }, { id: 'phool', name: 'Phool', dev: 'फूल' }];
  const A10 = mkSong('a10', [['maya', 20], ['phool', 34], ['maya', 36], ['maya', 80]]);  // the second Maya comes 2 s after Phool
  const B10 = mkSong('b10', [['phool', 10], ['maya', 16]]);                             // Maya 6 s after Phool: a short run-up
  const C10 = mkSong('c10', [['phool', 12], ['maya', 14.5]]);                           // Maya too close behind Phool: never a Maya drop
  const D10 = mkSong('d10', [['maya', 3]]);                                              // Maya 3 s into the song: too soon for any run-up
  const B10x = { id: 'party-mix', name: 'Nepali Party Mix', items: IT10, songs: [A10, B10, C10, D10] };
  const dom10 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => catOf(B10x) }); } });
  await sleep(60);
  const w10 = dom10.window, d10 = w10.document, c10 = sel => d10.querySelector(sel).dispatchEvent(new w10.MouseEvent('click', { bubbles: true }));
  for (const id of ['maya', 'phool']) if (d10.querySelector(`[data-act="item"][data-arg="${id}"]`).getAttribute('aria-pressed') !== 'true') c10(`[data-act="item"][data-arg="${id}"]`);
  const chip10 = id => d10.querySelector(`[data-act="item"][data-arg="${id}"]`);
  ok(chip10('maya').querySelector('.n').textContent === '3' && chip10('maya').title === '3 songs, 5 drop points' && chip10('phool').title === '3 songs, 3 drop points',
    'the chips count songs where the item has a drop point (not the song that sings Maya 3 s in), and say how many drop points: ' + chip10('maya').title);
  ok(/^3 songs · 6 drops left/.test(d10.querySelector('.pool').textContent), 'the pool counts the songs the game can drop into with this table: ' + d10.querySelector('.pool').textContent);
  const seen10 = new Set(), order10 = []; let crossed10 = 0, shortOk = true;
  for (let k = 0; k < 120; k++) {
    c10('[data-act="next"]'); await sleep(0);
    const title = d10.querySelector('.now .title').textContent, start = secs(d10.querySelector('.now .meta').textContent.split('dropped in at')[1]);
    c10('[data-act="reveal"]');
    const rv = d10.querySelector('.reveal').textContent, at = secs(rv.split(' at ')[1]), item = /Maya/.test(rv) ? 'maya' : 'phool';
    seen10.add(title.slice(0, 1) + ':' + item + '@' + at);
    const song = [A10, B10, C10, D10].find(x => x.title === title), before = song.tags.filter(t => t[1] < at - 0.01).map(t => t[1]);
    if (song === A10 && item === 'maya') order10.push(at);
    if (before.length && start < Math.max(...before) + 1.2 - 0.05) crossed10++;
    if (song === B10 && item === 'maya' && !(at - start >= 4.5 - 0.05 && at - start < 7)) shortOk = false;
  }
  const keys10 = [...seen10].sort();
  ok(!keys10.some(k => /:maya@(36|14\.5|3)$/.test(k)), 'a Maya sung right behind Phool is never a drop (not 0:36 in one song, not 0:14.5 in another), nor one 3 s into a song: ' + keys10.join(' '));
  ok(keys10.some(k => /:maya@20$/.test(k)) && keys10.some(k => /:maya@80$/.test(k)) && keys10.some(k => /:phool@34$/.test(k)), 'every line with room is a drop point: Maya at 0:20 and at 1:20, Phool at 0:34');
  ok(order10.length >= 4 && order10[0] === 20 && order10.every((t, i) => !i || t !== order10[i - 1]),
    'each time the song comes back for Maya it drops in at its next drop point, the earliest first: ' + order10.join(', '));
  ok(keys10.some(k => /:maya@16$/.test(k)) && shortOk, 'a Maya 6 s behind Phool still drops, with a shorter run-up that starts after Phool');
  ok(crossed10 === 0, 'no run-up starts before an earlier table word has finished (' + crossed10 + ')');

  // 21. A phone that saved its settings before Item balance existed gets balance 5, not "undefined"
  const OLD = { v: 1, seedV: 4, source: 'db', chosen: 'party-mix', songs: [], items: [], played: [], lastSong: null,
    settings: { minLead: 7, maxLead: 10, autoNext: true, lag: 0.3, preload: true, small: false } };
  const dom11 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('jhapat.v1', JSON.stringify(OLD));
      win.fetch = async () => ({ ok: true, json: async () => catOf(B9) }); } });
  await sleep(80);
  const st11 = JSON.parse(dom11.window.localStorage.getItem('jhapat.v1')).settings, sum11 = (dom11.window.document.querySelector('.sethead .sum') || {}).textContent || '';
  ok(st11.balance === 5 && /Balance 5/.test(sum11) && st11.minLead === 7, 'settings saved before Item balance existed load with balance 5: ' + sum11);

  // 22. A phone coming from v29: its copy of each playlist goes once the catalog is in, and a playlist taken out of the studio
  //     (Maya Round) hands over to the party mix, its remembered table forgotten
  const V29 = { v: 1, seedV: 4, source: 'db', chosen: true, playlist: { id: 'maya-round', name: 'Maya Round' }, played: ['e1'], lastSong: 'e1',
    songs: [{ id: 'e1', title: 'Old copy', artist: '', vi: 0, videos: ['e1xxxxxxxxx'], offsets: [0], synced: [true], offset: 0, sync: 'ok', tags: [{ item: 'maya', t: 30, g: 1, src: 'db' }] }],
    items: [{ id: 'maya', name: 'Maya', on: true }], bundles: { 'maya-round': B9 }, cards: [{ id: 'maya-round', name: 'Maya Round', songs: 14 }],
    tables: { 'maya-round': ['maya'], 'party-mix': ['maya', 'paani'] }, settings: { minLead: 7, maxLead: 10, balance: 5, autoNext: true, lag: 0.3, preload: true, small: false } };
  const dom12 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('jhapat.v1', JSON.stringify(V29)); win.fetch = async () => ({ ok: true, json: async () => catOf(B9) }); } });
  await sleep(80);
  const st12 = JSON.parse(dom12.window.localStorage.getItem('jhapat.v1')), d12 = dom12.window.document;
  ok(!st12.bundles && !st12.cards && st12.songs.length === 0 && JSON.parse(dom12.window.localStorage.getItem('jhapat.cat')).songs.length === 14,
    'from v29: the copies of each playlist go, and songs live in the stored catalog');
  ok(st12.playlist.id === 'party-mix' && !st12.tables['maya-round'] && st12.tables['party-mix'].join() === 'maya,paani' && /14 songs/.test(d12.querySelector('.plbar').textContent),
    'a playlist taken out of the studio hands over to the party mix, with its own table');
  ok(st12.played.join() === 'e1', 'songs already played stay played');

  } if (want('c')) {
  // 23. Your own playlist from a YouTube link: read by YouTube's player, matched by upload and then by name (each Jhapat song once,
  //     in Jhapat's own version), the rest looked up on LRCLIB and asked for automatically, shared, and rebuilt from a link
  const IT23 = [{ id: 'maya', name: 'Maya', dev: 'माया' }, { id: 'paani', name: 'Paani', dev: 'पानी' }];
  const mk23 = (id, title, artist, yt) => ({ id, title, artist, videos: [{ yt, offset: 0, synced: true }], tags: [['maya', 30, 1], ['paani', 70, 2]] });
  const cat23 = { items: IT23, playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['sasto', 'kaha', 'timi', 'other'] }],
    songs: [mk23('sasto', 'Sasto Mutu', 'Sajjan Raj Vaidya', 'SASTOxxxxxx'), mk23('kaha', 'Kaha Hola Ghar', 'Karma Band', 'KAHAxxxxxxx'), mk23('timi', 'Timi Ra Ma', 'Dixita Karki', 'TIMIxxxxxxx'), mk23('other', 'Other', 'X', 'OTHERxxxxxx')] };
  const PL23 = { PLtest1234567: ['SASTOxxxxxx', 'v2xxxxxxxxx', 'v3xxxxxxxxx', 'v4xxxxxxxxx', 'v5xxxxxxxxx', 'v2xxxxxxxxx'] }; // v2 twice
  const OE23 = { v2xxxxxxxxx: { title: 'Kaha Hola Ghar Bara - Karma Band Official Music Video', author_name: 'Karma Band' }, // another upload of a Jhapat song
    v3xxxxxxxxx: { title: 'Timi ra ma', author_name: 'Salin Magar' },     // the same title as a Jhapat song, by someone else
    v5xxxxxxxxx: { title: 'Naya Geet', author_name: 'Someone - Topic' } }; // not in Jhapat; v4 won't play outside YouTube (401)
  // LRCLIB (invented lines): Salin Magar's Timi ra ma has timed Nepali lyrics; Naya Geet isn't there
  const LRC23 = { 'Timi ra ma Salin Magar': [{ id: 111, trackName: 'Timi Ra Ma', artistName: 'Salin Magar', duration: 201, syncedLyrics: '[00:10.00] timi mero sathi chhau\n[00:14.00] malai kina birse', plainLyrics: 'x' }] };
  const posts23 = [], lrc23 = []; let copied23 = null;
  const net23 = async (url, o) => {
    if (/oembed/.test(url)) { const u = decodeURIComponent(url.split('url=')[1]), v = (u.match(/v=([\w-]{11})/) || [])[1];
      if (/playlist\?list=/.test(u)) return { ok: true, json: async () => ({ title: 'Dashain Party', author_name: 'Me' }) };
      return OE23[v] ? { ok: true, json: async () => OE23[v] } : { ok: false, status: 401, json: async () => ({}) }; }
    if (/lrclib\.net/.test(url)) { const q = new URL(url).searchParams.get('q') || ''; lrc23.push(q); return { ok: true, status: 200, json: async () => LRC23[q] || [] }; }
    if (/rpc\/wish_songs/.test(url)) { posts23.push(JSON.parse(o.body)); return { ok: true, json: async () => JSON.parse(o.body).w.length }; }
    if (/rpc\/catalog/.test(url)) return { ok: true, json: async () => JSON.parse(JSON.stringify(cat23)) };
    return { ok: true, json: async () => ({}) }; };
  const setup23 = win => { win.fetch = net23; win.scrollTo = () => {}; win.__lrcGap = 0;
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: async t => { copied23 = t; } } });
    win.YT = { Player: function (id, o) { const me = this; me.pl = null;
      me.cuePlaylist = x => { me.pl = PL23[x.list] || null; setTimeout(() => (me.pl ? o.events.onStateChange({ data: 5, target: me }) : o.events.onError({ data: 100, target: me })), 5); };
      me.getPlaylist = () => me.pl; me.destroy = () => {};
      ['loadVideoById', 'cueVideoById', 'mute', 'unMute', 'pauseVideo', 'playVideo', 'stopVideo', 'seekTo'].forEach(k => { me[k] = () => {}; });
      me.getPlayerState = () => -1; me.isMuted = () => false; me.getDuration = () => 0; me.getCurrentTime = () => 0; me.getVideoData = () => ({});
      setTimeout(() => o.events.onReady({ target: me }), 0); } }; };
  const dom23 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse: setup23 });
  await sleep(60);
  const w23 = dom23.window, d23 = w23.document, st23 = () => JSON.parse(w23.localStorage.getItem('jhapat.v1')), mine23 = () => JSON.parse(w23.localStorage.getItem('jhapat.mine') || '[]');
  const c23 = sel => { const el = d23.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w23.MouseEvent('click', { bubbles: true })); };
  const send23 = async (text, name) => { d23.querySelector('#mkIn').value = text; d23.querySelector('#mkName').value = name || ''; d23.querySelector('#mkForm').dispatchEvent(new w23.Event('submit', { bubbles: true, cancelable: true })); await sleep(250); };
  c23('[data-act="lists"]'); await sleep(10);
  ok(!!d23.querySelector('#mkForm') && /Make your own/.test(d23.body.textContent) && /YouTube or Spotify playlist link, or type songs one per line/.test(d23.body.textContent), 'with one playlist, Switch still opens the list, which offers Make your own');
  await send23('https://example.com/watch?v=abc');
  ok(/Paste a YouTube or Spotify playlist link/.test(d23.querySelector('#toast').textContent) && !mine23().length, 'a link that isn’t a playlist is refused');
  await send23('https://youtube.com/playlist?list=PLtest1234567&si=xyz');
  const m23 = mine23()[0] || {};
  ok(m23.id === 'yt-PLtest1234567' && m23.src === 'yt' && m23.name === 'Dashain Party' && (m23.songs || []).join() === 'sasto,kaha' && JSON.stringify(m23.n) === '{"upload":1,"name":1,"gone":1}',
    'its songs match by upload (Sasto Mutu), then by name and artist (another upload of Kaha Hola Ghar plays as Jhapat’s own); a duplicate counts once: ' + JSON.stringify(m23.n));
  ok((m23.missing || []).map(x => x.yt + ':' + x.title).join() === 'v3xxxxxxxxx:Timi ra ma,v5xxxxxxxxx:Naya Geet' && !st23().mine, 'the same title by another artist isn’t taken for a Jhapat song; your playlists live under their own key');
  ok(lrc23.join('|') === 'Timi ra ma Salin Magar|Naya Geet Someone', 'the songs Jhapat doesn’t have are looked up on LRCLIB, by title and artist: ' + lrc23.join('|'));
  const mx23 = mine23()[0].missing;
  ok(mx23[0].kind === 'auto' && mx23[0].lrc === 111 && mx23[0].len === 201 && mx23[1].kind === 'tagging', 'timed Nepali lyrics: the studio can add it; nothing online: it needs tagging by hand');
  ok(posts23.length === 1 && posts23[0].w.map(v => v.t + '|' + v.a + '|' + v.kind + '|' + v.lrc + '|' + v.yt).join() === 'Timi ra ma|Salin Magar|auto|111|v3xxxxxxxxx,Naya Geet|Someone|tagging|null|v5xxxxxxxxx',
    'and the studio is asked for both, with what it needs to add them: ' + JSON.stringify(posts23[0] && posts23[0].w));
  const card23 = d23.querySelector('[data-act="pickpl"][data-arg="yt-PLtest1234567"]'), sum23 = (d23.querySelector('.mine .minesum') || {}).textContent;
  ok(card23 && /Dashain Party/.test(card23.textContent) && /From YouTube/.test(card23.textContent) && /2 songs/.test(card23.textContent) && sum23 === '2 ready · 1 we can add · 1 to tag by hand · 1 not supported yet',
    'its card sits under Yours, with what’s ready and what’s coming: ' + sum23);
  ok(/Asked the studio for 2/.test(d23.querySelector('.mine').textContent) && st23().asked.join() === 'lrc:111,yt:v5xxxxxxxxx', 'and this phone remembers it asked, so it never asks twice');
  ok(d23.querySelectorAll('.miss li').length === 2 && /We can add these \(1\)/.test(d23.querySelector('.miss').textContent) && /won’t play outside YouTube/.test(d23.querySelector('.miss').textContent),
    'the songs not ready yet are grouped by why');
  c23('[data-act="plshare"]'); await sleep(10);
  ok(copied23 === 'https://sachdq.github.io/jhapat/#yt=PLtest1234567', 'Share copies a link that rebuilds it: ' + copied23);
  c23('[data-act="pickpl"][data-arg="yt-PLtest1234567"]'); await sleep(20);
  ok(/Dashain Party\s*2 songs · 2 on the way/.test(d23.querySelector('.plbar').textContent), 'picking it plays only its songs, and says how many are on the way: ' + d23.querySelector('.plbar').textContent);
  c23('[data-act="next"]'); await sleep(10);
  ok(['sasto', 'kaha'].includes(st23().lastSong), 'Start plays one of them, from Jhapat’s timed upload');
  // the asked-for song arrives in Jhapat: the next visit's catalog adds it to the playlist, with no need to read YouTube again
  cat23.songs.push(mk23('naya', 'Naya Geet', 'Someone', 'v5xxxxxxxxx'));
  const keep23 = w23.localStorage.getItem('jhapat.v1'), kcat23 = w23.localStorage.getItem('jhapat.cat'), kmine23 = w23.localStorage.getItem('jhapat.mine');
  const dom24 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { setup23(win); win.localStorage.setItem('jhapat.v1', keep23); win.localStorage.setItem('jhapat.cat', kcat23); win.localStorage.setItem('jhapat.mine', kmine23); } });
  await sleep(80);
  const m24 = JSON.parse(dom24.window.localStorage.getItem('jhapat.mine'))[0];
  ok(m24.songs.join() === 'sasto,kaha,naya' && m24.missing.length === 1 && /Dashain Party\s*3 songs/.test(dom24.window.document.querySelector('.plbar').textContent),
    'a song asked for joins the playlist by itself once it’s in Jhapat');
  await sleep(1300);
  ok(/1 song you were waiting for joined your playlists/.test(dom24.window.document.querySelector('#toast').textContent), 'and the phone says so');
  // a phone from v39 kept its playlists in the save: they move to their own key
  const v39 = JSON.parse(keep23); v39.mine = JSON.parse(kmine23);
  const dom24b = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { setup23(win); win.localStorage.setItem('jhapat.v1', JSON.stringify(v39)); win.localStorage.setItem('jhapat.cat', kcat23); } });
  await sleep(60);
  ok(JSON.parse(dom24b.window.localStorage.getItem('jhapat.mine')).length === 1 && !JSON.parse(dom24b.window.localStorage.getItem('jhapat.v1')).mine, 'a phone from v39 keeps its playlists, under their new key');
  // a shared link on a phone that has never seen it: read from YouTube and opened
  const dom25 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/#yt=PLtest1234567', pretendToBeVisual: true, beforeParse: setup23 });
  await sleep(300);
  const d25 = dom25.window.document;
  ok(/Dashain Party\s*3 songs/.test((d25.querySelector('.plbar') || {}).textContent || '') && !!d25.querySelector('[data-act="next"]') && dom25.window.location.hash === '',
    'a shared link reads the playlist from YouTube, opens it straight away and tidies the address');
  c23('[data-act="lists"]'); await sleep(10); c23('[data-act="pldel"]'); await sleep(10);
  ok(!mine23().length && st23().playlist.id === 'party-mix', 'Remove takes it off the phone and goes back to the party mix');

  // 24. Something off? under the song: the choice goes to the studio with the song, upload, word, run-up and version; without signal it waits
  const sent24 = []; let net24 = 'up'; // 'up', 'down' (no answer) or 'refuse' (the database says no)
  const fetch24 = async (url, o) => {
    if (/rpc\/report_drop/.test(url)) { if (net24 === 'down') throw new Error('offline'); sent24.push(JSON.parse(o.body).r);
      return net24 === 'refuse' ? { ok: false, status: 400, json: async () => ({ message: 'no such song' }) } : { ok: true, json: async () => sent24.length }; }
    return { ok: true, json: async () => (/rpc\/catalog/.test(url) ? JSON.parse(JSON.stringify(cat23)) : {}) }; };
  const dom26 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.fetch = fetch24; } });
  await sleep(60);
  const w26 = dom26.window, d26 = w26.document, st26 = () => JSON.parse(w26.localStorage.getItem('jhapat.v1'));
  const c26 = sel => { const el = d26.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w26.MouseEvent('click', { bubbles: true })); };
  if (d26.querySelector('[data-act="pickpl"]')) { c26('[data-act="pickpl"][data-arg="party-mix"]'); await sleep(10); } // the list comes first (All songs has the asked-for song too)
  if (d26.querySelector('[data-act="item"][data-arg="maya"]').getAttribute('aria-pressed') !== 'true') c26('[data-act="item"][data-arg="maya"]');
  ok(!d26.querySelector('[data-act="reportopen"]'), 'before the first song there’s nothing to report');
  c26('[data-act="next"]'); await sleep(10);
  c26('[data-act="reportopen"]'); await sleep(5);
  ok(d26.querySelectorAll('[data-act="report"]').length === 6 && /Word came late/.test(d26.querySelector('.report').textContent), 'Something off? opens six choices');
  c26('[data-act="report"][data-arg="late"]'); await sleep(20);
  const r24 = sent24[0] || {}, song24 = cat23.songs.find(x => x.id === r24.song) || { videos: [{}], tags: [] };
  ok(r24.kind === 'late' && r24.yt === song24.videos[0].yt && song24.tags.some(t => t[0] === r24.item && t[1] === r24.t) && r24.lead >= 7 && r24.lead <= 10 && r24.ver === +d26.querySelector('#ver').textContent.slice(1) && r24.note === null,
    'Word came late sends the song, its upload, the word and its time, the run-up and the version: ' + JSON.stringify(r24));
  ok(/Sent to the studio/.test(d26.querySelector('.report').textContent) && !d26.querySelector('[data-act="reportopen"]'), 'and says it was sent, so the same drop isn’t reported twice');
  c26('[data-act="next"]'); await sleep(10);
  ok(!!d26.querySelector('[data-act="reportopen"]'), 'the next song can be reported again');
  c26('[data-act="reportopen"]'); c26('[data-act="report"][data-arg="other"]'); await sleep(5);
  const form26 = () => d26.querySelector('#reportForm'), submit26 = async v => { d26.querySelector('#reportNote').value = v; form26().dispatchEvent(new w26.Event('submit', { bubbles: true, cancelable: true })); await sleep(20); };
  await submit26('  ');
  ok(sent24.length === 1 && /Say what happened/.test(d26.querySelector('#toast').textContent), 'Something else needs a note');
  net24 = 'down'; await submit26('the video froze');
  ok(sent24.length === 1 && st26().outbox.length === 1 && st26().outbox[0].note === 'the video froze' && /back online/.test(d26.querySelector('#toast').textContent), 'with no signal the report waits on the phone');
  net24 = 'up';
  const dom27 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
    beforeParse(win) { win.fetch = fetch24; win.localStorage.setItem('jhapat.v1', w26.localStorage.getItem('jhapat.v1')); win.localStorage.setItem('jhapat.cat', w26.localStorage.getItem('jhapat.cat')); } });
  await sleep(80);
  ok(sent24.length === 2 && sent24[1].kind === 'other' && sent24[1].note === 'the video froze' && JSON.parse(dom27.window.localStorage.getItem('jhapat.v1')).outbox.length === 0,
    'the next visit that reaches the database sends it');
  net24 = 'refuse'; c26('[data-act="next"]'); await sleep(10); c26('[data-act="reportopen"]'); c26('[data-act="report"][data-arg="word"]'); await sleep(20);
  ok(st26().outbox.length === 1 && /couldn’t take that report/.test(d26.querySelector('#toast').textContent), 'a report the database refuses isn’t kept to send again');

  // 25. The fun: a reel of titles lands on the song, a paw swipe and a leaping logo on each drop, bursts of emoji, a drop counter
  //     with cheers at milestones, and none of it for anyone who turns motion down. The real title is always in the page.
  async function fun(reduce, night, extra) {
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) {
      win.fetch = async () => ({ ok: true, json: async () => catOf(B9) }); win.scrollTo = () => {};
      if (reduce) win.matchMedia = q => ({ matches: /reduce/.test(q), addEventListener() {} });
      if (night) win.localStorage.setItem('jhapat.v1', JSON.stringify(Object.assign(seedState(), { night: { n: night, at: Date.now() } }))); if (extra) extra(win); } });
    await sleep(60);
    return dm;
  }
  const seedState = () => ({ v: 1, seedV: 4, songs: [], items: [], played: [], lastSong: null, settings: { minLead: 7, maxLead: 10, balance: 5, autoNext: true, lag: 0.3, preload: true, small: false } });
  const dom28 = await fun(false, 4), w28 = dom28.window, d28 = w28.document, c28 = sel => d28.querySelector(sel).dispatchEvent(new w28.MouseEvent('click', { bubbles: true }));
  c28('[data-act="next"]'); await sleep(20);
  const title28 = d28.querySelector('.now .title'), reel28 = [...d28.querySelectorAll('.reel .reelin div')].map(x => x.textContent);
  ok(title28.classList.contains('spinning') && reel28.length === 10 && reel28[9] === title28.textContent && B9.songs.some(x => x.title === title28.textContent),
    'Next spins a reel of ten titles that lands on the song that plays; the real title stays in the page: ' + title28.textContent);
  ok(!d28.querySelector('#pounce') && !/pounce\{|class="claw/.test(html) && d28.querySelector('.brand .mark').classList.contains('leap') && d28.querySelector('[data-act="next"]').classList.contains('flare'),
    'the drop lands with no claw swipe over the video (gone in v40); the logo leaps and the button flares');
  ok(d28.querySelector('#stamp').classList.contains('go') && d28.querySelector('#stamp').textContent === 'झपट!', 'and a झपट! stamp slams onto the video');
  ok(!!d28.querySelector('.dhaka') && !!d28.querySelector('.floor .sun') && !d28.querySelector('.garland') && !/diyo|tihar/i.test(html),
    'the look is Nepali, not religious: a Dhaka weave band and a grid floor to the Himalaya, no garland, no diyo');
  const lab28 = a => ((d28.querySelector('[data-act="' + a + '"]') || {}).textContent || '').trim();
  ok(lab28('next') === 'Next' && lab28('pause') === 'Pause' && lab28('reveal') === 'Show' && lab28('replay') === 'Replay' && lab28('reportopen') === 'Report' && d28.querySelector('.plbar .plgo').textContent.trim() === 'Switch' &&
    ['next', 'pause', 'reveal', 'replay', 'reportopen', 'lists'].every(a => !!d28.querySelector('[data-act="' + a + '"] svg.i')), 'every button is an icon and one word: Next, Pause, Show, Replay, Report, and Switch on the playlist bar');
  ok(!!d28.querySelector('.chips .chip .em') && !!d28.querySelector('.chips .chip .nm') && !!d28.querySelector('.chips .chip .d') && !!d28.querySelector('.chips .chip .n'),
    'items on the table are tiles: an emoji box, the name over its Devanagari, and a count');
  ok(/🔥 5/.test(d28.querySelector('.streak').textContent) && d28.querySelector('.streak').classList.contains('bump'), 'the drops-tonight counter goes up: ' + d28.querySelector('.streak').textContent);
  await sleep(950);
  ok(!d28.querySelector('.reel') && d28.querySelector('.now .title').classList.contains('popin'), 'then the title pops in where the reel stopped');
  ok(/5 drops in/.test(d28.querySelector('#toast').textContent) && d28.querySelectorAll('.burst').length >= 1, 'the fifth drop of the night gets a cheer and fireworks: ' + d28.querySelector('#toast').textContent);
  await sleep(1400);
  c28('[data-act="reveal"]'); await sleep(10);
  const burst28 = [...d28.querySelectorAll('.burst span')].map(x => x.textContent);
  ok(!!d28.querySelector('.reveal b.pop') && burst28.length === 14 && new Set(burst28).size === 1, 'Show the word pops the word in with a burst of its emoji');
  await sleep(1300);
  const drift28 = [...d28.querySelectorAll('.drift')].map(x => x.textContent), on28 = [...d28.querySelectorAll('.chip[aria-pressed="true"] .em')].map(x => x.textContent);
  ok(drift28.length >= 1 && drift28.every(e => on28.includes(e)), 'an item on the table floats up behind the page: ' + drift28.join(' '));
  const pop28 = d28.querySelector('.drift b'), popEm28 = pop28.textContent;
  pop28.dispatchEvent(new w28.MouseEvent('pointerdown', { bubbles: true })); await sleep(10);
  const popBurst28 = [...d28.querySelectorAll('.burst span')].map(x => x.textContent);
  ok(!!d28.querySelector('.drift.popped') && popBurst28.length === 8 && popBurst28.every(e => e === popEm28), 'tapping a drifting emoji pops it into eight more of itself');
  await sleep(900);
  ok(![...d28.querySelectorAll('.drift')].some(x => x.classList.contains('popped')), 'and the popped one is gone');
  c28('[data-act="item"][data-arg="chithi"]'); await sleep(10); // off
  ok(d28.querySelector('[data-act="item"][data-arg="chithi"]').classList.contains('dim') && !d28.querySelector('.burst'), 'an item going off dips, with no sparks');
  c28('[data-act="item"][data-arg="chithi"]'); await sleep(10); // on again
  ok(d28.querySelector('[data-act="item"][data-arg="chithi"]').classList.contains('zap') && d28.querySelectorAll('.burst span').length === 8, 'an item going on springs, with a spark of its emoji');
  const dom29 = await fun(true, 0), w29 = dom29.window, d29 = w29.document;
  d29.querySelector('[data-act="next"]').dispatchEvent(new w29.MouseEvent('click', { bubbles: true })); await sleep(20);
  d29.querySelector('[data-act="reveal"]').dispatchEvent(new w29.MouseEvent('click', { bubbles: true })); await sleep(10);
  ok(!d29.querySelector('.reel') && !d29.querySelector('.now .title.spinning') && !d29.querySelector('#stamp').classList.contains('go') && !d29.querySelector('.burst') && !d29.querySelector('.reveal b.pop'),
    'with motion turned down: no reel, no swipe, no bursts; the title and the word just show');

  // 26. Hide mode: whoever holds the phone can play too. The video is covered and the title, reel and artist stay hidden until Show.
  const dom31 = await fun(false, 0), w31 = dom31.window, d31 = w31.document, c31 = sel => d31.querySelector(sel).dispatchEvent(new w31.MouseEvent('click', { bubbles: true }));
  c31('.now [data-act="blind"]'); await sleep(10);
  c31('[data-act="next"]'); await sleep(20);
  const hid31 = d31.querySelector('.now .title').textContent, reel31 = !!d31.querySelector('.reel'), meta31 = d31.querySelector('.now .meta').textContent;
  c31('[data-act="reveal"]'); await sleep(10);
  const t31 = d31.querySelector('.now .title').textContent, s31 = B9.songs.find(x => x.title === t31);
  ok(d31.body.classList.contains('blind') && !!d31.querySelector('.screen .cover') && d31.querySelector('.now [data-act="blind"]').getAttribute('aria-pressed') === 'true' &&
    JSON.parse(w31.localStorage.getItem('jhapat.v1')).settings.blind === true, 'Hide covers the video and is remembered');
  ok(hid31 === '🙈 Hidden song' && !reel31 && !!s31 && !(s31.artist && meta31.includes(s31.artist)) && d31.querySelector('.now .meta').textContent.includes(s31.artist || ''),
    'while hidden: no title, no reel, no artist; Show brings them back: ' + t31);

  // 27. Sounds: a madal and reel ticks on each drop, made in the browser; 🔊 turns them off
  const audioStub = win => { win.__osc = 0; win.AudioContext = class { constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = {}; }
    createOscillator() { win.__osc++; const f = { setValueAtTime() {}, exponentialRampToValueAtTime() {} }; return { type: '', frequency: f, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { win.__src = (win.__src || 0) + 1; return { connect() {}, start() {} }; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, connect() {} }; } }; };
  const dom30 = await fun(false, 0, audioStub), w30 = dom30.window, d30 = w30.document, c30 = sel => d30.querySelector(sel).dispatchEvent(new w30.MouseEvent('click', { bubbles: true }));
  c30('[data-act="next"]'); await sleep(20);
  const osc30 = w30.__osc;
  c30('.now [data-act="sound"]'); await sleep(10); w30.__osc = 0;
  c30('[data-act="item"][data-arg="chithi"]'); await sleep(10); c30('[data-act="reveal"]'); await sleep(10);
  ok(osc30 >= 5 && osc30 <= 6 && !w30.__src, 'a drop is a soft dhin and ta-dhin: ' + osc30 + ' notes, no reel ticks or slaps');
  ok(osc30 >= 5 && w30.__osc === 0 && d30.querySelector('.now [data-act="sound"]').getAttribute('aria-pressed') === 'false' && d30.querySelector('.now [data-act="sound"]').textContent === '🔇',
    'a drop plays the madal (' + osc30 + ' notes); with sound off, items and Show make none');

  // 26. The intro: a first visit shows how to play and Suju's TikTok; it remembers, and How to play opens it again
  const dom40 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.live/', pretendToBeVisual: true, beforeParse(win) {
    win.fetch = async () => ({ ok: true, json: async () => catOf(B9) }); win.scrollTo = () => {}; } });
  await sleep(60);
  const w40 = dom40.window, d40 = w40.document, c40 = sel => d40.querySelector(sel).dispatchEvent(new w40.MouseEvent('click', { bubbles: true }));
  const tt40 = d40.querySelector('#intro .ttbox iframe');
  ok(!d40.querySelector('#intro').hidden && !!tt40 && /tiktok\.com\/player\/v1\/7706561958320868638/.test(tt40.src) && /description=0/.test(tt40.src) && /@suzupah/.test(d40.querySelector('#intro').textContent),
    'a first visit opens the intro with Suju’s TikTok (its description off)');
  c40('[data-act="introgo"]'); await sleep(10);
  ok(d40.querySelector('#intro').hidden && !d40.querySelector('#intro iframe') && JSON.parse(w40.localStorage.getItem('jhapat.v1')).introSeen === true, 'Let’s go closes it, stops the video and remembers');
  c40('.foot [data-act="intro"]'); await sleep(10);
  ok(!d40.querySelector('#intro').hidden && !!d40.querySelector('#intro iframe'), 'How to play opens it again');

  // 28. v39 catalog: a phone with the catalog asks only for the stamp; when it moved, GitHub's copy is used if it's current, else the
  //     database's own; a first visit starts from GitHub's copy, and still gets every song from it when the database is down
  { const SNAPURL = 'https://raw.githubusercontent.com/SachDQ/jhapat/catalog/catalog.json', base = catOf(B9);
    const mk = st => Object.assign(JSON.parse(JSON.stringify(base)), { stamp: st });
    const run = async o => { const log = [];
      const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
        if (o.stored) { win.localStorage.setItem('jhapat.cat', JSON.stringify(mk(o.stored)));
          win.localStorage.setItem('jhapat.v1', JSON.stringify({ v: 1, seedV: 4, source: 'db', songs: [], items: [], played: [], settings: {}, introSeen: true, chosen: true, playlist: { id: 'all', name: 'All songs' } })); }
        win.fetch = async url => { if (!/version\.json/.test(url)) log.push(url === SNAPURL ? 'snap' : url.replace(/^.*\/rest\/v1\//, ''));
          if (o.db === 'down' && /rest\/v1/.test(url)) throw new Error('offline');
          if (/catalog_stamp/.test(url)) return { ok: true, json: async () => o.db };
          if (url === SNAPURL) return o.snap ? { ok: true, json: async () => mk(o.snap) } : { ok: false, status: 404, json: async () => null };
          if (/rpc\/catalog$/.test(url)) return { ok: true, json: async () => mk(o.db) };
          return { ok: true, json: async () => ({}) }; }; } });
      await sleep(80);
      const cat = JSON.parse(dm.window.localStorage.getItem('jhapat.cat') || 'null');
      return { log: log.join(' '), stamp: cat && cat.stamp, songs: cat ? cat.songs.length : 0 }; };
    let r = await run({ stored: 'stampAAAA1', db: 'stampAAAA1', snap: 'stampAAAA1' });
    ok(r.log === 'rpc/catalog_stamp', 'a phone with the catalog asks only for the stamp when nothing changed: ' + r.log);
    r = await run({ stored: 'stampAAAA1', db: 'stampBBBB2', snap: 'stampBBBB2' });
    ok(r.log === 'rpc/catalog_stamp snap' && r.stamp === 'stampBBBB2', 'when the stamp moved, GitHub’s copy is used if it’s current, not the database: ' + r.log);
    r = await run({ stored: 'stampAAAA1', db: 'stampCCCC3', snap: 'stampBBBB2' });
    ok(r.log === 'rpc/catalog_stamp snap rpc/catalog' && r.stamp === 'stampCCCC3', 'a copy older than the database is passed over for the database’s own: ' + r.log);
    r = await run({ stored: null, db: 'stampBBBB2', snap: 'stampBBBB2' });
    ok(r.log === 'snap rpc/catalog_stamp' && r.stamp === 'stampBBBB2' && r.songs === base.songs.length, 'a first visit gets its songs from GitHub’s copy: ' + r.log);
    r = await run({ stored: null, db: 'down', snap: 'stampBBBB2' });
    ok(r.log === 'snap rpc/catalog_stamp' && r.songs === base.songs.length, 'with the database down, a first visit still gets every song from the copy: ' + r.log); }

  // 29. Share: the footer and the intro open a QR code for jhapat.live, the phone's share sheet and Copy. Suju's real handle; link previews.
  { let shared = null, copied = null, tallies = 0;
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) {
      win.fetch = async url => { if (/rpc\/tally/.test(url)) tallies++; return { ok: true, json: async () => catOf(B9) }; }; win.scrollTo = () => {};
      win.navigator.share = async o => { shared = o; };
      Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } } }); } });
    await sleep(60);
    const wm = dm.window, dd = wm.document, cl = sel => dd.querySelector(sel).dispatchEvent(new wm.MouseEvent('click', { bubbles: true }));
    ok(!/sujupah/.test(html) && dd.querySelector('#intro figcaption a').getAttribute('href') === 'https://www.tiktok.com/@suzupah', 'the TikTok credit is Suju’s real handle, @suzupah');
    ok(dd.querySelector('meta[property="og:image"]').content === 'https://jhapat.live/img/og.jpg' && dd.querySelector('link[rel="canonical"]').href === 'https://jhapat.live/' && /Nepali party/.test(dd.title),
      'link previews have a title, a picture and the address');
    cl('[data-act="introgo"]'); await sleep(5);
    cl('.foot [data-act="share"]'); await sleep(10);
    const sbx = dd.querySelector('#sharebox');
    ok(!sbx.hidden && sbx.querySelector('img.qr').getAttribute('src') === 'img/qr.svg' && /jhapat\.live/.test(sbx.textContent), 'Share opens a QR code for jhapat.live');
    cl('#sharebox [data-act="sharego"]'); await sleep(10);
    ok(shared && shared.url === 'https://jhapat.live/?ref=share' && /Nepali party/.test(shared.text), 'Share hands the phone’s share sheet the link: ' + JSON.stringify(shared));
    cl('#sharebox [data-act="sharecopy"]'); await sleep(10);
    ok(copied === 'https://jhapat.live/?ref=share' && /copied/i.test(dd.querySelector('#toast').textContent), 'Copy puts the link on the clipboard');
    dd.dispatchEvent(new wm.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(5);
    ok(sbx.hidden && !dd.body.classList.contains('introopen'), 'Escape closes it');
    cl('.foot [data-act="intro"]'); await sleep(5); cl('#intro [data-act="share"]'); await sleep(10);
    ok(dd.querySelector('#intro').hidden && !sbx.hidden, 'the intro’s Share swaps the intro for the QR code');
    Object.defineProperty(dd, 'visibilityState', { configurable: true, get: () => 'hidden' }); dd.dispatchEvent(new wm.Event('visibilitychange')); await sleep(10);
    ok(tallies === 0, 'pages away from jhapat.live never send counts'); }

  // 30. Counts, only from jhapat.live and anonymous: the day's visit (with the time zone), a first visit with its ?ref=, what plays, Hide
  { const posts = [];
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.live/?ref=qr#x', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      win.fetch = async (url, o) => { if (/rpc\/tally/.test(url)) { posts.push(JSON.parse(o.body).e); return { ok: true, json: async () => 1 }; } return { ok: true, json: async () => catOf(B9) }; }; } });
    await sleep(60);
    const wm = dm.window, dd = wm.document, cl = sel => dd.querySelector(sel).dispatchEvent(new wm.MouseEvent('click', { bubbles: true }));
    ok(wm.location.search === '' && wm.location.hash === '#x', 'the ?ref= comes off the address once it’s read');
    cl('[data-act="introgo"]'); await sleep(5);
    if (dd.querySelector('[data-act="pickpl"]')) { cl('[data-act="pickpl"]'); await sleep(10); }
    for (let k = 0; k < 5; k++) { cl('[data-act="next"]'); await sleep(5); }
    cl('.now [data-act="blind"]'); await sleep(5);
    Object.defineProperty(dd, 'visibilityState', { configurable: true, get: () => 'hidden' }); dd.dispatchEvent(new wm.Event('visibilitychange')); await sleep(10);
    const ev = {}; posts.flat().forEach(([e, k, n]) => { ev[e + ':' + k] = (ev[e + ':' + k] || 0) + n; });
    const pl = JSON.parse(wm.localStorage.getItem('jhapat.v1')).playlist.id;
    ok(posts.length === 1 && ev['new:qr'] === 1 && Object.keys(ev).some(k => /^visit:./.test(k)) && ev['drops:' + pl] === 5 && ev['start:' + pl] === 1 && ev['party:' + pl] === 1 && ev['hide:'] === 1,
      'one call when the page is put away: a first visit from the QR code, the day’s visit, 5 drops, the night’s start and party, Hide: ' + JSON.stringify(ev));
    ok(Object.keys(ev).filter(k => k.startsWith('song:')).reduce((a, k) => a + ev[k], 0) === 5 && !JSON.stringify(posts).includes('jhapat.v1'), 'and which songs played, nothing else');
    // v50: the details for Live and the alerts
    ok(posts.every(p => p[0][0] === 'tz') && ev['from:qr'] === 1 && Object.keys(ev).some(k => /^dev:[a-z]+-[a-z]+$/.test(k)) && Object.keys(ev).some(k => /^lang:[a-z]+$/.test(k)) &&
      ev['act:letsgo'] === 1 && ev['act:show'] === undefined && Object.keys(ev).some(k => /^speed:/.test(k)) && !Object.keys(ev).some(k => /^ret:/.test(k)),
      'each batch carries the time zone for the alerts, plus where the phone came from, its kind and language, the taps and how fast the songs came: ' + Object.keys(ev).filter(k => !/^song:/.test(k)).join(' ')); }

  // 30b. v50: a phone coming back, opened inside TikTok: where it came from, the phone, days since its last visit, items, taps, errors
  { const posts = [], C30 = { stamp: 'x', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }, { id: 'phool', name: 'Phool', dev: 'फूल' }], playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['a1'] }],
      songs: [{ id: 'a1', title: 'A One', artist: 'A', videos: [{ yt: 'AAAAAAAAAAA', offset: 0, synced: true }], tags: [['paani', 30], ['phool', 60]] }] };
    const back = new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10);
    const first = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      win.fetch = async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(C30)) }); } });
    await sleep(80);
    const saved = JSON.parse(first.window.localStorage.getItem('jhapat.v1')), cat = first.window.localStorage.getItem('jhapat.cat'); saved.seenDay = back; saved.introSeen = true;
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.live/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      Object.defineProperty(win.navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0.0 BytedanceWebview/d8a21c6' });
      win.localStorage.setItem('jhapat.v1', JSON.stringify(saved)); if (cat) win.localStorage.setItem('jhapat.cat', cat);
      win.fetch = async (url, o) => { if (/rpc\/tally/.test(url)) { posts.push(JSON.parse(o.body).e); return { ok: true, json: async () => 1 }; } return { ok: true, json: async () => JSON.parse(JSON.stringify(C30)) }; }; } });
    await sleep(80);
    const wm = dm.window, dd = wm.document, cl = sel => dd.querySelector(sel).dispatchEvent(new wm.MouseEvent('click', { bubbles: true }));
    const off = dd.querySelector('[data-act="item"][aria-pressed="false"]'); if (off) { off.dispatchEvent(new wm.MouseEvent('click', { bubbles: true })); await sleep(5); }
    cl('[data-act="next"]'); await sleep(5); cl('[data-act="reveal"]'); await sleep(5); cl('[data-act="sound"]'); await sleep(5);
    Object.defineProperty(dd, 'visibilityState', { configurable: true, get: () => 'hidden' }); dd.dispatchEvent(new wm.Event('visibilitychange')); await sleep(10);
    const ev = {}; posts.flat().forEach(([e, k, n]) => { ev[e + ':' + k] = (ev[e + ':' + k] || 0) + (n || 0); });
    ok(ev['from:tiktok'] === 1 && ev['dev:iphone-tiktok'] === 1 && ev['ret:2-7d'] === 1 && !ev['new:'] && ev['act:show'] === 1 && ev['act:sound-off'] === 1 && (!off || ev['item:' + off.dataset.arg] === 1),
      'opened inside TikTok on an iPhone, back after 4 days, Show, sounds off and an item turned on: ' + Object.keys(ev).join(' ')); }

  // 30c. v50: a search engine running the page on jhapat.live sends no counts
  { let n = 0; const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.live/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      Object.defineProperty(win.navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' });
      win.fetch = async url => { if (/rpc\/tally/.test(url)) n++; return { ok: true, json: async () => catOf(B9) }; }; } });
    await sleep(60); const dd = dm.window.document;
    Object.defineProperty(dd, 'visibilityState', { configurable: true, get: () => 'hidden' }); dd.dispatchEvent(new dm.window.Event('visibilitychange')); await sleep(10);
    ok(n === 0, 'Googlebot opening jhapat.live counts nothing'); dm.window.close(); }

  // 31. An upload YouTube won't play: the party skips it, and Studio › Reports hears about it once per upload per phone
  { const reps = [];
    const C31 = { stamp: 'x', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }], playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['d1', 'g1'] }],
      songs: [{ id: 'd1', title: 'Dead One', artist: 'A', videos: [{ yt: 'DEADxxxxxxx', offset: 0, synced: true }], tags: [['paani', 30], ['paani', 60]] },
              { id: 'g1', title: 'Good One', artist: 'B', videos: [{ yt: 'GOODxxxxxxx', offset: 0, synced: true }], tags: [['paani', 40]] }] };
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      win.fetch = async (url, o) => { if (/report_drop/.test(url)) { reps.push(JSON.parse(o.body).r); return { ok: true, json: async () => 1 }; } return { ok: true, json: async () => JSON.parse(JSON.stringify(C31)) }; };
      win.__p = []; win.YT = { Player: function (id, opts) { const me = this; me.events = opts.events; me.cur = { vid: null, t: 0, st: -1 }; win.__p.push(me);
        me.loadVideoById = a => { me.cur = { vid: a.videoId, t: a.startSeconds, st: 1 }; }; me.isMuted = () => false; me.mute = () => {}; me.unMute = () => {};
        me.getDuration = () => 0; me.getCurrentTime = () => me.cur.t; me.getPlayerState = () => me.cur.st; me.getVideoData = () => ({ video_id: me.cur.vid });
        me.pauseVideo = () => {}; me.playVideo = () => {}; me.stopVideo = () => {}; me.seekTo = () => {};
        setTimeout(() => opts.events.onReady({ target: me }), 0); } }; } });
    await sleep(60); dm.window.onYouTubeIframeAPIReady(); await sleep(20);
    const wm = dm.window, dd = wm.document, cl = sel => dd.querySelector(sel).dispatchEvent(new wm.MouseEvent('click', { bubbles: true }));
    const st = () => JSON.parse(wm.localStorage.getItem('jhapat.v1')), A = wm.__p[0], fail = () => A.events.onError({ data: 150, target: A });
    cl('[data-act="next"]'); await sleep(10);
    const first = st().lastSong, firstYt = A.cur.vid;
    fail(); await sleep(20);
    ok(reps.length === 1 && reps[0].kind === 'video' && reps[0].yt === firstYt && reps[0].song === first && /error 150/.test(reps[0].note) && st().lastSong !== first,
      'a dead upload is reported to the studio and the party moves on to another song: ' + JSON.stringify(reps[0]));
    ok(/skipped it/.test(dd.querySelector('#toast').textContent), 'and says so: ' + dd.querySelector('#toast').textContent);
    fail(); await sleep(20); fail(); await sleep(20);
    ok(reps.length === 2 && reps[1].yt !== firstYt, 'each dead upload is reported once, however often it fails: ' + reps.map(r => r.yt).join(', ')); }

  // 32. Install: when the browser offers it, the footer shows Install, which opens the browser's own prompt once
  { const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) {
      win.fetch = async () => ({ ok: true, json: async () => catOf(B9) }); win.scrollTo = () => {}; } });
    await sleep(40);
    const wm = dm.window, dd = wm.document; let prompted = 0;
    ok(dd.querySelector('#installWrap').hidden, 'no Install until the browser offers it');
    const e = new wm.Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { prompted++; }; wm.dispatchEvent(e); await sleep(5);
    ok(!dd.querySelector('#installWrap').hidden && e.defaultPrevented, 'once the browser offers it, the footer shows Install');
    dd.querySelector('[data-act="install"]').dispatchEvent(new wm.MouseEvent('click', { bubbles: true })); await sleep(5);
    ok(prompted === 1 && dd.querySelector('#installWrap').hidden, 'Install opens the browser’s prompt, once'); }

  // 33. Your own playlist from Spotify or a typed list: each Jhapat song once in its own version, the rest looked up and sorted
  //     (timed lyrics: can add; untimed: by hand; Hindi: not supported yet), and links that open it on another phone
  { const IT33 = [{ id: 'maya', name: 'Maya', dev: 'माया' }, { id: 'phool', name: 'Phool', dev: 'फूल' }];
    const sg = (id, title, artist) => ({ id, title, artist, videos: [{ yt: (id + 'xxxxxxxxxxx').slice(0, 11), offset: 0, synced: true }], tags: [['maya', 30, 1], ['phool', 70, 2]] });
    const cat33 = { items: IT33, playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['sasto', 'kaha'] }],
      songs: [sg('sasto', 'Sasto Mutu', 'Sajjan Raj Vaidya'), sg('kaha', 'Kaha Hola Ghar', 'Karma Band'), sg('phul', 'Phul Butte Sari', 'Ram Dutta Gautam'),
        sg('maya1', 'Maya', 'Arthur Gunn'), sg('maya2', 'Maya', 'Bipul Chettri')] };
    const SP = 'open.spotify.com/playlist/37i9dQZF1DXabcdefghijk?si=1', posts = [], saved = [], lrcAsk = []; let copied = null;
    // invented lyrics only: a Hindi song, a Nepali one with untimed words, a Nepali one with timed words
    const LRC = { 'Tum Hi Ho|Arijit Singh': [{ id: 7, trackName: 'Tum Hi Ho', artistName: 'Arijit Singh', duration: 260, syncedLyrics: '[00:10.00] tum hi ho mera dil hai\n[00:14.00] main kya karu nahi', plainLyrics: 'x' }],
      'Naya Gaana|Band X': [{ id: 8, trackName: 'Naya Gaana', artistName: 'Band X', duration: 0, syncedLyrics: null, plainLyrics: 'timi mero hajur\nmalai kina birse' }],
      'q:Khai K Ho Unknown Artist': [{ id: 9, trackName: 'Khai K Ho', artistName: 'Unknown Artist', duration: 199, syncedLyrics: '[00:05.00] timi chhau ki chhaina\n[00:09.00] mero maya', plainLyrics: 'x' }] };
    const net = async (url, o) => {
      if (/lrclib\.net/.test(url)) { const u = new URL(url), k = u.searchParams.get('q') != null ? 'q:' + u.searchParams.get('q') : u.searchParams.get('track_name') + '|' + u.searchParams.get('artist_name');
        lrcAsk.push(k); return { ok: true, status: 200, json: async () => LRC[k] || [] }; }
      if (/rpc\/spotify_list/.test(url)) { const b = JSON.parse(o.body); return b.sid === '37i9dQZF1DXabcdefghijk' && b.kind === 'playlist' ? { ok: true, json: async () => ({ name: 'Road Trip',
        tracks: [{ t: 'Sasto Mutu', a: 'Sajjan Raj Vaidya', ms: 1 }, { t: 'Kaha Hola Ghar (Live)', a: 'Karma Band' }, { t: 'Tum Hi Ho', a: 'Arijit Singh' }, { t: 'Naya Gaana', a: 'Band X' }, { t: 'Sasto Mutu', a: 'Sajjan Raj Vaidya' }] }) }
        : { ok: false, status: 400, json: async () => ({ message: 'no' }) }; }
      if (/rpc\/wish_songs/.test(url)) { posts.push(JSON.parse(o.body).w); return { ok: true, json: async () => 1 }; }
      if (/rpc\/save_list/.test(url)) { saved.push(JSON.parse(o.body).l); return { ok: true, json: async () => 'abc123def0' }; }
      if (/rpc\/get_list/.test(url)) return { ok: true, json: async () => (JSON.parse(o.body).lid === 'abc123def0' ? { id: 'abc123def0', name: saved[0].name, items: saved[0].items } : null) };
      if (/rpc\/catalog/.test(url)) return { ok: true, json: async () => JSON.parse(JSON.stringify(cat33)) };
      return { ok: true, json: async () => ({}) }; };
    const setup = win => { win.fetch = net; win.scrollTo = () => {}; win.__lrcGap = 0; Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } } }); };
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse: setup });
    await sleep(60);
    const wm = dm.window, dd = wm.document, mine = () => JSON.parse(wm.localStorage.getItem('jhapat.mine') || '[]'), cl = sel => dd.querySelector(sel).dispatchEvent(new wm.MouseEvent('click', { bubbles: true }));
    const make = async (text, name) => { dd.querySelector('#mkIn').value = text; dd.querySelector('#mkName').value = name || ''; dd.querySelector('#mkForm').dispatchEvent(new wm.Event('submit', { bubbles: true, cancelable: true })); await sleep(200); };
    cl('.plbar'); await sleep(10);
    await make('https://' + SP);
    const sp = mine()[0] || {};
    ok(sp.id === 'sp-37i9dQZF1DXabcdefghijk' && sp.src === 'sp' && sp.ref === 'playlist:37i9dQZF1DXabcdefghijk' && sp.name === 'Road Trip' && sp.songs.join() === 'sasto,kaha',
      'a Spotify playlist: Jhapat’s songs once each, a live version taken as Jhapat’s own: ' + JSON.stringify(sp.songs));
    const kinds = (sp.missing || []).map(x => x.t + ':' + x.kind + (x.why ? ' (' + x.why + ')' : '')).join(', ');
    ok(kinds === 'Tum Hi Ho:foreign (A Hindi song), Naya Gaana:timing (Lyrics found, not timed)', 'the rest sorted by LRCLIB: ' + kinds);
    ok(posts.length === 1 && posts[0].length === 1 && posts[0][0].t === 'Naya Gaana' && posts[0][0].kind === 'timing' && posts[0][0].src === 'sp', 'the studio is asked for the Nepali one only, never the Hindi one');
    ok(/2 ready · 1 to tag by hand · 1 not supported yet/.test(dd.querySelector('li.mine .minesum').textContent) && /A Hindi song/.test(dd.querySelector('li.mine .miss').textContent), 'its card says what’s ready and why the rest isn’t');
    cl('[data-act="plshare"]'); await sleep(10);
    ok(copied === 'https://sachdq.github.io/jhapat/#sp=playlist:37i9dQZF1DXabcdefghijk', 'Share makes a link that reads it from Spotify again: ' + copied);
    await make('1. Phul Butte Sari - Ram Dutta Gautam\nArthur Gunn - Maya\nMaya\nSasto Mutu\nKhai K Ho - Unknown Artist 3:45', 'Wedding night');
    const tx = mine()[0] || {};
    ok(tx.src === 'text' && tx.name === 'Wedding night' && tx.songs.join() === 'phul,maya1,sasto', 'a typed list: Title - Artist, Artist - Title, and a title only one song has all match: ' + tx.songs.join());
    ok(tx.missing.map(x => x.t + ':' + x.kind).join() === 'Maya:tagging,Khai K Ho:auto' && tx.missing[1].lrc === 9, 'a title many songs share isn’t guessed; the rest is looked up: ' + tx.missing.map(x => x.t + ':' + x.kind).join());
    ok(lrcAsk.includes('q:Khai K Ho Unknown Artist') && lrcAsk.includes('Tum Hi Ho|Arijit Singh'), 'typed lines and Spotify tracks are looked up by title and artist');
    cl('li.mine[data-id="' + tx.id + '"] [data-act="plshare"]'); await sleep(20);
    ok(saved.length === 1 && saved[0].name === 'Wedding night' && saved[0].items.length === 5 && copied === 'https://sachdq.github.io/jhapat/#list=abc123def0', 'Share keeps a typed list in Jhapat and copies its link: ' + copied);
    const dl = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/#list=abc123def0', pretendToBeVisual: true, beforeParse: setup });
    await sleep(250);
    ok(/Wedding night\s*3 songs/.test((dl.window.document.querySelector('.plbar') || {}).textContent || '') && dl.window.location.hash === '', 'the list link opens it on another phone, ready to play');
    const ds = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/#sp=playlist:37i9dQZF1DXabcdefghijk', pretendToBeVisual: true, beforeParse: setup });
    await sleep(250);
    ok(/Road Trip\s*2 songs/.test((ds.window.document.querySelector('.plbar') || {}).textContent || ''), 'and the Spotify link reads it from Spotify there');
    await make('just some words, not a playlist link https://x.y');
    ok(mine().length === 2, 'a line that is only a link to somewhere else makes nothing'); }

  // 34. A crowded list: past 8 playlists a search box shows, and typing hides the ones that don't match
  { const pls = []; for (let k = 0; k < 9; k++) pls.push({ id: 'pl' + k, name: ['Dashain Nights', 'Wedding', 'Road Trip', 'Throwbacks', 'Dohori', 'Teej Free', 'Hits', 'Love', 'Rock'][k], songs: ['s' + k] });
    const C = { items: [{ id: 'maya', name: 'Maya', dev: 'माया' }], playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['s0', 's1'] }].concat(pls),
      songs: pls.map((p, k) => ({ id: 's' + k, title: 'Song ' + k, artist: 'A', videos: [{ yt: ('s' + k + 'xxxxxxxxxxx').slice(0, 11), offset: 0, synced: true }], tags: [['maya', 30]] })) };
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => C }); win.scrollTo = () => {}; } });
    await sleep(60);
    const wm = dm.window, dd = wm.document;
    dd.querySelector('.plbar').dispatchEvent(new wm.MouseEvent('click', { bubbles: true })); await sleep(10);
    const f = dd.querySelector('#plFind');
    ok(!!f, 'a long list gets a search box');
    f.value = 'dash'; f.dispatchEvent(new wm.Event('input', { bubbles: true })); await sleep(5);
    const vis = [...dd.querySelectorAll('.picker .lists > li')].filter(li => !li.hidden).map(li => li.querySelector('.t').textContent);
    ok(vis.join() === 'Dashain Nights' && !!dd.querySelector('#mkForm'), 'typing shows only the playlists that match, and Make your own stays: ' + vis.join()); }

  } if (want('d')) {
  // 35. Tips (v42, v47): the intro says how to skip YouTube's ads (an ad blocker, or Messenger) right over Let's go, with a link to
  //     the Tips page's ad guide; the footer links to Tips (not an ad sentence)
  { const ia = d.querySelector('#intro .introbtns #introAds');
    ok(!!ia && /ad blocker/.test(ia.textContent) && /Messenger/.test(ia.textContent) && /DuckDuckGo or Brave/.test(ia.textContent) && ia.querySelector('a[href="tips/#ads"]') && !ia.classList.contains('ok')
      && d.querySelector('.foot a[href="tips/"]') && !/ad blocker/i.test(d.querySelector('.foot').textContent),
      'the intro tells a first-timer to use an ad blocker or open Jhapat from Messenger, over Let’s go, and links the ad tips: ' + (ia && ia.textContent)); }

  // 36. Big screen (v42): the TV opens a room; a phone joins it at /r and drives the night. Both pages talk through a stand-in for
  //     Supabase Realtime that passes broadcasts between the sockets in one room.
  { const hub = { socks: [] };
    class FakeWS {
      constructor(url) { this.url = url; this.topics = new Set(); hub.socks.push(this); setTimeout(() => this.onopen && this.onopen(), 0); }
      send(raw) { const m = JSON.parse(raw); hub.sent = (hub.sent || 0) + 1;
        if (m.event === 'phx_join') { this.topics.add(m.topic); setTimeout(() => this.onmessage && this.onmessage({ data: JSON.stringify({ topic: m.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: m.ref }) }), 0); }
        else if (m.event === 'broadcast') hub.socks.filter(s => s !== this && s.topics.has(m.topic) && !s.closed).forEach(s => setTimeout(() => s.onmessage && s.onmessage({ data: JSON.stringify({ topic: m.topic, event: 'broadcast', payload: m.payload, ref: null }) }), 0)); }
      close() { this.closed = true; setTimeout(() => this.onclose && this.onclose(), 0); }
    }
    const songs = [0, 1, 2].map(k => ({ id: 'tv' + k, title: 'Party Song ' + k, artist: 'Band ' + k, videos: [{ yt: ('tvsong' + k + 'xxxxxxxx').slice(0, 11), offset: 0, synced: true }], tags: [['maya', 30], ['paani', 60]] }));
    const C = { items: [{ id: 'maya', name: 'Maya', dev: 'माया', emoji: '❤️' }, { id: 'paani', name: 'Paani', dev: 'पानी', emoji: '💧' }],
      playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['tv0', 'tv1', 'tv2'] }, { id: 'hits', name: 'Nepali Hits', sort: 50, songs: ['tv1', 'tv2'] }], songs }; // hits sorted as an artist round, so the phone's tabs show
    const tvDom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
      beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => C }); win.scrollTo = () => {}; win.WebSocket = FakeWS; } });
    await sleep(60);
    const tw = tvDom.window, td = tw.document;
    const tclick = sel => td.querySelector(sel).dispatchEvent(new tw.MouseEvent('click', { bubbles: true }));
    tclick('[data-act="introgo"]');
    tclick('.now [data-act="tv"]'); await sleep(30);
    const code = (td.querySelector('.tvcode') || {}).textContent || '';
    ok(td.body.classList.contains('tv') && /^[A-HJ-NP-Z]{4}$/.test(code) && new URL(tw.location.href).searchParams.get('tv') === code,
      '📺 TV turns on big-screen mode with a four-letter room code (no I or O), kept in the address: ' + code);
    const qr = td.querySelector('#tvjoin svg.tvqr');
    ok(!!qr && qr.getAttribute('viewBox') === '0 0 37 37' && qr.querySelector('path').getAttribute('d').split('M').length > 150 && /jhapat\.live\/r/.test(td.querySelector('#tvjoin').textContent),
      'the TV shows a QR code (version 3, 29 modules and the quiet zone) and jhapat.live/r to type the code');
    ok(/Waiting for a phone/.test(td.querySelector('.tvphones').textContent), 'and waits for a phone');

    const remoteHtml = fs.readFileSync(require('path').join(__dirname, '..', 'r', 'index.html'), 'utf8');
    const rDom = new JSDOM(remoteHtml, { runScripts: 'dangerously', url: 'https://jhapat.live/r/#' + code, pretendToBeVisual: true,
      beforeParse(win) { win.WebSocket = FakeWS; win.__pingGap = 60000; } });
    const rw = rDom.window, rd = rw.document;
    const rclick = sel => { const el = rd.querySelector(sel); if (!el) throw new Error('remote: missing ' + sel); el.dispatchEvent(new rw.MouseEvent('click', { bubbles: true })); };
    await sleep(400);
    ok(/Connected/.test(rd.querySelector('.status').textContent) && rd.querySelector('.status .code').textContent === code, 'the phone joins the room from the link and hears the TV');
    ok(rd.querySelectorAll('.tile').length === 2 && rd.querySelector('.plbar .pn').textContent === 'Nepali Party Mix' && /Start/.test(rd.querySelector('[data-c="next"]').textContent),
      'the phone shows the playlist, the table (2 items) and Start');
    ok(/1 phone connected/.test(td.querySelector('.tvphones').textContent), 'the TV counts the phone');
    rclick('[data-c="next"]'); await sleep(400);
    const nowT = td.querySelector('.now .title').textContent;
    ok(/^Party Song \d$/.test(nowT) && rd.querySelector('.now .title').textContent === nowT && /Next/.test(rd.querySelector('[data-c="next"]').textContent),
      'Start on the phone drops a song on the TV, and the phone shows it: ' + nowT);
    rclick('[data-c="show"]'); await sleep(300);
    ok(!!td.querySelector('.now .reveal') && /Word: .*(Maya|Paani)/.test(rd.querySelector('.now .word').textContent), 'Show on the phone shows the word on both');
    rclick('[data-c="hide"]'); await sleep(300);
    ok(td.body.classList.contains('blind') && rd.querySelector('[data-c="hide"]').getAttribute('aria-pressed') === 'true', 'Hide on the phone hides the TV’s video');
    rclick('[data-c="next"]'); await sleep(400);
    ok(/Hidden song/.test(rd.querySelector('.now').textContent) && !/Party Song/.test(rd.querySelector('.now').textContent), 'in Hide mode the phone doesn’t get the song’s name either');
    const pOn = () => JSON.parse(tw.localStorage.getItem('jhapat.v1')).items.find(i => i.id === 'paani').on;
    const was = pOn(); rclick('[data-c="item"][data-arg="paani"]'); await sleep(300);
    ok(pOn() === !was && rd.querySelector('[data-c="item"][data-arg="paani"]').getAttribute('aria-pressed') === String(!was), 'an item tapped on the phone goes on or off on the TV');
    rclick('[data-c="lists"]'); await sleep(300);
    ok([...rd.querySelectorAll('.ltabs [role="tab"]')].map(b => b.dataset.arg).join(',') === 'top,artists' && rd.querySelectorAll('.lbtn').length === 1 && !!rd.querySelector('.lbtn[data-arg="party-mix"]'),
      'Switch on the phone lists the TV’s playlists in tabs (v52), on the tab of the one playing');
    rclick('[data-c="ltab"][data-arg="artists"]'); await sleep(20);
    ok(rd.querySelectorAll('.agrid .atile').length === 1 && !rd.querySelector('.lbtn'), 'its Artists tab is a grid of covers');
    rclick('.atile[data-arg="hits"]'); await sleep(400);
    ok(JSON.parse(tw.localStorage.getItem('jhapat.v1')).playlist.id === 'hits' && rd.querySelector('.plbar .pn').textContent === 'Nepali Hits', 'picking one on the phone switches the TV’s playlist');
    tclick('[data-act="tvoff"]'); await sleep(30);
    ok(!td.body.classList.contains('tv') && !new URL(tw.location.href).searchParams.has('tv') && !td.querySelector('#tvjoin'), 'Exit TV leaves big-screen mode');
    await sleep(100);
    ok(/The TV left/.test(rd.querySelector('.status').textContent) && /turned big-screen mode off/.test(rd.querySelector('#app').textContent), 'and the phone says so straight away');
    rclick('[data-c="leave"]'); await sleep(10);
    ok(!!rd.querySelector('#joinForm'), 'Leave on the phone goes back to the code box');
    const cin = rd.querySelector('#codeIn'); cin.value = 'ab1'; cin.dispatchEvent(new rw.Event('input', { bubbles: true }));
    ok(cin.value === 'AB', 'the code box takes letters only, in capitals');
    rd.querySelector('#joinForm').dispatchEvent(new rw.Event('submit', { bubbles: true, cancelable: true }));
    ok(/four letters/.test(rd.querySelector('#joinErr').textContent), 'a short code gets a hint instead of a join');
    tw.close(); rw.close(); }

  // 37. The Tips page: guides with anchors, and what to put out for every item, from the database (minus the ruled-out spellings)
  { const tipsHtml = fs.readFileSync(require('path').join(__dirname, '..', 'tips', 'index.html'), 'utf8');
    const items = [{ id: 'raat', name: 'Raat', dev: 'रात', emoji: '🔦', note: 'a torch', words: ['raat', 'रात', 'night', '-रातो'], sort: 0 }, { id: 'paani', name: 'Paani', dev: 'पानी', emoji: '💧', note: 'a glass of water', words: ['पानी'], sort: 1 }];
    const tdom = new JSDOM(tipsHtml, { runScripts: 'dangerously', url: 'https://jhapat.live/tips/', pretendToBeVisual: true,
      beforeParse(win) { win.fetch = async url => { win.__asked = url; return { ok: true, json: async () => items }; }; } });
    await sleep(40);
    const pd = tdom.window.document;
    ok(['ads', 'tv', 'props', 'rules', 'privacy'].every(id => pd.getElementById(id)) && /Messenger/.test(pd.getElementById('ads').textContent) && /jhapat\.live\/r/.test(pd.getElementById('tv').textContent),
      'the Tips page has the ad, big-screen, props, rules and privacy guides');
    const vis37 = () => ['ads', 'props', 'tv', 'rules', 'privacy'].filter(id => !pd.getElementById(id).hidden).join();
    ok(vis37() === 'ads' && pd.getElementById('t-ads').getAttribute('aria-selected') === 'true' && pd.querySelectorAll('[role="tab"]').length === 5,
      'it opens as tabs, one guide at a time, on the ad guide: ' + vis37());
    pd.getElementById('t-props').dispatchEvent(new tdom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    ok(vis37() === 'props' && pd.getElementById('t-props').getAttribute('aria-selected') === 'true' && pd.getElementById('t-ads').getAttribute('aria-selected') === 'false' && /#props$/.test(tdom.window.location.href),
      'a tab shows its guide alone and keeps it in the address: ' + vis37());
    pd.getElementById('t-props').dispatchEvent(new tdom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    ok(vis37() === 'tv', 'the arrow keys move between tabs');
    const ads37 = pd.getElementById('ads').textContent;
    ok(/DuckDuckGo/.test(ads37) && /Brave/.test(ads37) && /uBlock Origin/.test(ads37) && /Private DNS/.test(ads37) && /YouTube Premium/.test(ads37) && pd.querySelector('#ads [data-copy="https://jhapat.live/?ref=messenger"]'),
      'the ad guide: Messenger first (with Copy the link), the browsers that block YouTube’s ads, what doesn’t work, and Premium');
    const raat = pd.getElementById('item-raat');
    ok(!!raat && /A torch/.test(raat.textContent) && /Or anything black/.test(raat.textContent) && /Counts: raat, रात, night/.test(raat.textContent) && !/रातो/.test(raat.textContent) && raat.classList.contains('abstract'),
      'each item shows its prop, more ideas for the words you can’t hold, and the spellings that count (not the ruled-out ones)');
    ok(/items\?select=.*default_on/.test(tdom.window.__asked) && !!raat.querySelector('.counts') && !pd.getElementById('props-list').classList.contains('words'), 'the items come from the database; the words that count wait behind a switch');
    tdom.window.close();
    const tdom2 = new JSDOM(tipsHtml, { runScripts: 'dangerously', url: 'https://jhapat.live/tips/#props', pretendToBeVisual: true,
      beforeParse(win) { win.fetch = async () => ({ ok: true, json: async () => items.map(x => Object.assign({}, x, { default_on: x.id === 'paani' })) }); } });
    await sleep(40);
    ok(!tdom2.window.document.getElementById('props').hidden && tdom2.window.document.getElementById('ads').hidden && /Starter/.test(tdom2.window.document.getElementById('item-paani').textContent) && !/Starter/.test(tdom2.window.document.getElementById('item-raat').textContent),
      'a link to tips/#props opens that tab, and the ones a phone starts with are marked Starter');
    tdom2.window.close();
    // every prop and every other idea names a different thing, so a table never holds two of the same
    const ideas = []; tipsHtml.replace(/const MORE = \{([\s\S]*?)\n\};/, (m, b) => { b.replace(/'([^']+)'/g, (x, v) => { ideas.push(v); }); });
    const dup = ideas.filter((v, k) => ideas.indexOf(v) !== k);
    ok(ideas.length > 30 && !dup.length && !/glass of water|cup of tea|shot glass/.test(tipsHtml), 'the Tips page’s other ideas are all different, and nothing breaks, spills or burns: ' + (dup.join(', ') || ideas.length + ' ideas')); }

  // 38. The table's order (v45): a playlist's items by the songs with a drop point for each and how easy its prop is to find at home
  //     (√ share of the top item's songs × ease ÷ 5); a phone's first table turns on the top five. Phones that played before and
  //     never chose a table move to the new five once and are told; a table someone chose stays.
  { const E = { maya: 3, ghar: 5, mutu: 3, sapana: 5, aankha: 4, raat: 4, khushi: 4, paani: 5, phool: 4, bato: 4, chiya: 5, rakshi: 2 };
    const N = { maya: 12, mutu: 6, aankha: 5, sapana: 4, raat: 4, khushi: 4, ghar: 3, paani: 3, phool: 3, bato: 2, chiya: 1, rakshi: 1 }; // songs with each
    const ids = Object.keys(E);
    const its = ids.map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), dev: '', emoji: '•', ease: E[id], pin: null, default_on: false, note: id === 'ghar' ? 'a key' : 'a thing' })); // a catalog with none pinned and none starting on
    const sg = []; for (let k = 0; k < 12; k++) sg.push({ id: 'rk' + k, title: 'Rank ' + k, artist: 'A', videos: [{ yt: ('rank' + k + 'xxxxxxxxx').slice(0, 11), offset: 0, synced: true }],
      tags: ids.filter(id => k < N[id]).map((id, j) => [id, 20 + j * 12]) });
    const C = { items: its, songs: sg, playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: sg.map(s => s.id) }] };
    const WANT = 'maya sapana aankha ghar paani raat khushi mutu phool bato chiya rakshi';
    const mk = save => new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
      beforeParse(win) { if (save) { win.localStorage.setItem('jhapat.v1', JSON.stringify(save)); win.localStorage.setItem('jhapat.cat', JSON.stringify(C)); } win.fetch = async () => ({ ok: true, json: async () => C }); win.scrollTo = () => {}; } });
    const rd = mk(null); await sleep(80);
    const rw = rd.window, rdoc = rw.document, sv = () => JSON.parse(rw.localStorage.getItem('jhapat.v1'));
    ok(sv().items.map(i => i.id).join(' ') === WANT, 'items are ranked by songs and how easy they are to find at home: Maya leads, a key (3 songs) beats Mutu’s apple (6), Rakshi comes last: ' + sv().items.map(i => i.id).join(' '));
    ok(sv().items.filter(i => i.on).map(i => i.id).join(' ') === 'maya sapana aankha ghar paani', 'a first table turns on the top five: ' + sv().items.filter(i => i.on).map(i => i.id).join(' '));
    const chipsR = [...rdoc.querySelectorAll('[data-act="item"]')].map(b => b.dataset.arg);
    ok(chipsR.join(' ') === WANT.split(' ').slice(0, 8).join(' ') && /\+4 more/.test(rdoc.querySelector('[data-act="moreitems"]').textContent), 'the table shows the best eight first, then “+4 more”');
    ok(/^Put out a key · 3 songs, 3 drop points$/.test(rdoc.querySelector('[data-act="item"][data-arg="ghar"]').title) && rdoc.querySelector('#table .hint a[href="tips/#props"]'),
      'each item says what to put out when you hover it, and the table links to the props guide: ' + rdoc.querySelector('[data-act="item"][data-arg="ghar"]').title);
    rw.close();
    // a phone that played before v45 and never chose: the five every phone started with, no table remembered
    const old = { v: 1, seedV: 4, settings: { minLead: 7, maxLead: 10, balance: 5, autoNext: true, lag: 0.3, preload: true, small: false, blind: false, sound: true }, played: [], songs: [],
      source: 'db', playlist: { id: 'party-mix', name: 'Nepali Party Mix' }, items: ['paani', 'phool', 'chiya', 'paisa', 'chithi', 'maya', 'rakshi'].map((id, k) => ({ id, name: id, on: k < 5 })) };
    const od = mk(old); await sleep(1700);
    const osv = JSON.parse(od.window.localStorage.getItem('jhapat.v1'));
    ok(osv.items.filter(i => i.on).map(i => i.id).join(' ') === 'maya sapana aankha ghar paani' && /starts with Maya, Sapana, Aankha, Ghar and Paani\. Tap any item/.test(od.window.document.querySelector('#toast').textContent) && osv.tableV === 48,
      'a phone that never chose moves to the new top five once, and is told: ' + od.window.document.querySelector('#toast').textContent);
    od.window.close();
    const chose = Object.assign({}, old, { tables: { 'party-mix': ['chiya', 'rakshi'] } });
    const cd = mk(chose); await sleep(120);
    ok(JSON.parse(cd.window.localStorage.getItem('jhapat.v1')).items.filter(i => i.on).map(i => i.id).join(' ') === 'chiya rakshi', 'a table someone chose stays as it was');
    cd.window.close();
    // the phone remote keeps the TV's order (a tile never moves under a finger) and folds a long table the same way
    const socks = [];
    class WS2 { constructor() { socks.push(this); setTimeout(() => this.onopen && this.onopen(), 0); }
      send(raw) { const m = JSON.parse(raw); if (m.event === 'phx_join') { this.topic = m.topic; setTimeout(() => this.onmessage({ data: JSON.stringify({ topic: m.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: m.ref }) }), 0); } }
      close() {} }
    const remoteHtml2 = fs.readFileSync(require('path').join(__dirname, '..', 'r', 'index.html'), 'utf8');
    const qd = new JSDOM(remoteHtml2, { runScripts: 'dangerously', url: 'https://jhapat.live/r/#ABCD', pretendToBeVisual: true, beforeParse(win) { win.WebSocket = WS2; win.__pingGap = 60000; } });
    await sleep(60);
    const qdoc = qd.window.document, qclick = sel => qdoc.querySelector(sel).dispatchEvent(new qd.window.MouseEvent('click', { bubbles: true }));
    const order = WANT.split(' '), stQ = { code: 'ABCD', v: 45, started: false, playing: false, blind: false, sound: true, vol: 100, soon: false, now: null, word: null,
      pl: { id: 'party-mix', n: 'Nepali Party Mix', songs: 12, th: [], e: '' }, items: order.map((id, k) => ({ id, n: id, d: '', e: '•', on: k < 5, c: 12 - k })), drops: 0 };
    socks[0].onmessage({ data: JSON.stringify({ topic: socks[0].topic, event: 'broadcast', payload: { type: 'broadcast', event: 'state', payload: stQ } }) }); await sleep(10);
    const tilesQ = () => [...qdoc.querySelectorAll('.tile[data-c="item"]')].map(b => b.dataset.arg).join(' ');
    ok(tilesQ() === order.slice(0, 8).join(' ') && /\+4 more/.test(qdoc.querySelector('.tile.more').textContent), 'the phone shows the TV’s order, its first eight, then “+4 more”: ' + tilesQ());
    qclick('.tile[data-arg="aankha"]'); await sleep(10);
    ok(tilesQ() === order.slice(0, 8).join(' ') && qdoc.querySelector('.tile[data-arg="aankha"]').getAttribute('aria-pressed') === 'false', 'a tile tapped off stays where it was');
    qclick('.tile.more'); await sleep(5); qclick('.tile[data-arg="chiya"]'); await sleep(5); qclick('.tile.more'); await sleep(5);
    ok(tilesQ() === order.slice(0, 8).concat('chiya').join(' ') && /\+3 more/.test(qdoc.querySelector('.tile.more').textContent), 'and one tapped further down stays in view when the table folds again: ' + tilesQ());
    qd.window.close(); }

  // 39. v47, v48: the items a new phone starts with (default_on: Paani, Maya, Phool, Bato, Samaya) lead every table and start on,
  //     then Sachin's other pinned ones (pin), then the rest by songs and ease; one with no songs here makes way for the next. The
  //     items that are on come first, the order catching up a moment after the last tap; Switch lists Jhapat's playlists, All songs,
  //     the ones sorted 100+, yours, then Make your own; the intro names the props to put out and how to skip ads.
  { const E = { maya: 3, ghar: 5, phool: 4, paani: 5, samaya: 4, sapana: 5, aansu: 4, rakshi: 2, chiya: 5, bato: 4 };
    const PIN = { phool: 1, paani: 2, samaya: 3, maya: 4, sapana: 5, aansu: 6 }, ON = ['paani', 'maya', 'phool', 'bato', 'samaya'];
    const N = { maya: 10, ghar: 8, sapana: 6, chiya: 5, paani: 4, bato: 4, phool: 3, rakshi: 1, samaya: 0, aansu: 0 }; // songs with each
    const NOTE = { phool: 'a flower, real or plastic', paani: 'a bottle of water, cap on', samaya: 'a watch', maya: 'a heart: a card or one drawn on paper', sapana: 'a pillow',
      ghar: 'a key', aansu: 'a tissue', chiya: 'an empty tea cup', rakshi: 'an empty can', bato: 'a shoe or a chappal' };
    const EMO = { phool: '🌸', paani: '💧', samaya: '⌚', maya: '❤️', sapana: '💤', ghar: '🔑', aansu: '🤧', chiya: '🍵', rakshi: '🥫', bato: '👟' };
    const ids = Object.keys(E);
    const its = ids.map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), dev: '', emoji: EMO[id], ease: E[id], pin: PIN[id] || null, default_on: ON.includes(id), note: NOTE[id] }));
    const sg = []; for (let k = 0; k < 10; k++) sg.push({ id: 'st' + k, title: 'Star ' + k, artist: 'A', videos: [{ yt: ('star' + k + 'xxxxxxxxx').slice(0, 11), offset: 0, synced: true }],
      tags: ids.filter(id => k < N[id]).map((id, j) => [id, 20 + j * 12]) });
    const C = { items: its, songs: sg, playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', sort: 0, songs: sg.slice(0, 9).map(s => s.id) }, // st9 is only in All songs
      { id: 'nepali-hits', name: 'Nepali Hits', sort: 4, songs: ['st0', 'st1', 'st2', 'st3'] }, { id: 'dohori', name: 'Nepali Dohori Sachin', sort: 100, songs: ['st0', 'st1', 'st2'] },
      { id: 'tiktok-og', name: 'Suju’s OG Round', sort: 101, songs: ['st0', 'st1'] }] };
    const mk = (save, ua) => new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
      beforeParse(win) { win.__settleMs = 400; win.scrollTo = () => {}; win.fetch = async () => ({ ok: true, json: async () => C });
        if (ua) Object.defineProperty(win.navigator, 'userAgent', { value: ua });
        if (save) { win.localStorage.setItem('jhapat.v1', JSON.stringify(save)); win.localStorage.setItem('jhapat.cat', JSON.stringify(C)); }
        win.localStorage.setItem('jhapat.mine', JSON.stringify([{ id: 'yt-mine', name: 'My Mix', src: 'yt', songs: ['st0', 'st1'] }])); } });
    const sd = mk(null); await sleep(80);
    const sw = sd.window, sdoc = sw.document, sv = () => JSON.parse(sw.localStorage.getItem('jhapat.v1'));
    const chips = () => [...sdoc.querySelectorAll('[data-act="item"]')].map(b => b.dataset.arg).join(' ');
    const click = sel => sdoc.querySelector(sel).dispatchEvent(new sw.MouseEvent('click', { bubbles: true }));
    ok(sv().items.map(i => i.id).join(' ') === 'phool paani maya bato sapana ghar chiya rakshi samaya aansu',
      'the ones a phone starts with lead (by pin, then Bato), then the other pinned (Sapana), then songs and ease; Samaya and Aansu, with no song here, go last: ' + sv().items.map(i => i.id).join(' '));
    ok(sv().items.filter(i => i.on).map(i => i.id).join(' ') === 'phool paani maya bato sapana' && sv().tableV === 48,
      'a first table turns on Paani, Maya, Phool and Bato, and Sapana takes the place of Samaya, which has no songs here: ' + sv().items.filter(i => i.on).map(i => i.id).join(' '));
    ok(/^Put out 🌸 a flower, 💧 a bottle of water, ❤️ a heart, 👟 a shoe and 💤 a pillow, then tap the same items here\.$/.test(sdoc.getElementById('introTable').textContent),
      'the intro names what to put out for that table: ' + sdoc.getElementById('introTable').textContent);
    click('[data-act="introgo"]'); await sleep(10);
    ok(chips() === 'phool paani maya bato sapana ghar chiya rakshi', 'the table shows the ones on first: ' + chips());
    click('[data-act="item"][data-arg="rakshi"]'); await sleep(10);
    ok(chips() === 'phool paani maya bato sapana ghar chiya rakshi' && sdoc.querySelector('[data-arg="rakshi"]').getAttribute('aria-pressed') === 'true', 'a tapped tile stays put while the taps come in: ' + chips());
    await sleep(700);
    ok(chips() === 'phool paani maya bato sapana rakshi ghar chiya', 'a moment later it joins the ones on: ' + chips());
    click('[data-act="item"][data-arg="maya"]'); await sleep(10);
    ok(chips() === 'phool paani maya bato sapana rakshi ghar chiya', 'one turned off stays put at first too');
    await sleep(700);
    ok(chips() === 'phool paani bato sapana rakshi maya ghar chiya' && sv().playlist.id === 'all' && sv().tables.all.join(' ') === 'phool paani bato sapana rakshi',
      'then drops to the head of the ones off: ' + chips());
    click('.plbar'); await sleep(10);
    const cards = [...sdoc.querySelectorAll('.picker [data-act="pickpl"]')].map(b => b.dataset.arg).join(' ');
    const heads = [...sdoc.querySelectorAll('.pltabs [role="tab"]')].map(b => b.dataset.arg).join(',');
    ok(cards === 'party-mix nepali-hits all dohori tiktok-og yt-mine' && heads === 'top,special,yours' && !!sdoc.querySelector('#pp-yours details.makewrap #mkForm'),
      'Switch: Jhapat’s playlists, All songs, then Nepali Dohori Sachin and Suju’s at the bottom of them; yours and Make your own last: ' + cards + ' / ' + heads);
    sw.close();
    // a phone given an older first table (never chose one; v47 gave it six) moves to the new one once and is told; the next visit leaves it be
    const old = { v: 1, seedV: 4, tableV: 47, settings: { minLead: 7, maxLead: 10, balance: 5, autoNext: true, lag: 0.3, preload: true, small: false, blind: false, sound: true }, played: [], songs: [], introSeen: true,
      source: 'db', playlist: { id: 'party-mix', name: 'Nepali Party Mix' }, items: ['maya', 'ghar', 'sapana', 'chiya', 'paani', 'phool'].map((id, k) => ({ id, name: id, on: k < 5 })) };
    const od = mk(old); await sleep(1700);
    const osv = JSON.parse(od.window.localStorage.getItem('jhapat.v1'));
    ok(osv.items.filter(i => i.on).map(i => i.id).join(' ') === 'phool paani maya bato sapana' && /starts with Phool, Paani, Maya, Bato and Sapana\. Tap any item/.test(od.window.document.querySelector('#toast').textContent),
      'a phone that never chose moves to the new first table once, and is told: ' + od.window.document.querySelector('#toast').textContent);
    ok(osv.playlist.id === 'all', 'and a phone that never picked a playlist plays All songs (v49): ' + osv.playlist.id);
    const again = JSON.stringify(osv); od.window.close();
    const pk = mk(Object.assign({}, old, { chosen: true, tables: { 'nepali-hits': ['maya'] }, playlist: { id: 'nepali-hits', name: 'Nepali Hits' } })); await sleep(150);
    ok(JSON.parse(pk.window.localStorage.getItem('jhapat.v1')).playlist.id === 'nepali-hits', 'a phone that picked a playlist keeps it');
    pk.window.close();
    const od2 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
      beforeParse(win) { win.scrollTo = () => {}; win.fetch = async () => ({ ok: true, json: async () => C }); win.localStorage.setItem('jhapat.v1', again); win.localStorage.setItem('jhapat.cat', JSON.stringify(C)); } });
    await sleep(1700);
    ok(!od2.window.document.querySelector('#toast').textContent && JSON.parse(od2.window.localStorage.getItem('jhapat.v1')).items.filter(i => i.on).length === 5, 'and only once');
    od2.window.close();
    // the same phone with the catalog it saved before v48 (it doesn't say which start on): the table waits for the new catalog to move
    const oldCat = JSON.parse(JSON.stringify(C)); oldCat.items.forEach(i => { delete i.default_on; i.starter = i.pin; delete i.pin; });
    const od3 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true,
      beforeParse(win) { win.scrollTo = () => {}; win.fetch = async () => ({ ok: true, json: async () => C }); win.localStorage.setItem('jhapat.v1', JSON.stringify(old)); win.localStorage.setItem('jhapat.cat', JSON.stringify(oldCat)); } });
    await sleep(1700);
    const o3 = JSON.parse(od3.window.localStorage.getItem('jhapat.v1'));
    ok(o3.items.filter(i => i.on).map(i => i.id).join(' ') === 'phool paani maya bato sapana' && /starts with Phool, Paani, Maya, Bato and Sapana\./.test(od3.window.document.querySelector('#toast').textContent),
      'a phone holding a catalog from before v48 still moves once the new one arrives: ' + o3.items.filter(i => i.on).map(i => i.id).join(' ') + ' / ' + od3.window.document.querySelector('#toast').textContent);
    od3.window.close();
    // the ad tip knows Messenger's browser and the browsers that block ads
    const md = mk(null, 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/480.0.0.0;]'); await sleep(60);
    const ma = md.window.document.getElementById('introAds');
    ok(ma.classList.contains('ok') && /No ads here/.test(ma.textContent) && ma.querySelector('a[href="tips/#ads"]'), 'in Messenger the intro says no ads show there: ' + ma.textContent);
    md.window.close();
    const dd = mk(null, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15'); await sleep(60);
    ok(/Ad blocker on/.test(dd.window.document.getElementById('introAds').textContent), 'in DuckDuckGo it says the browser blocks the ads');
    dd.window.close(); }

  // 40. v50: artist rounds (playlists sorted 50–99) get their own section under All songs, above the tail (100+)
  { const C40 = { stamp: 'x', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }],
      songs: ['a', 'b', 'c'].map((x, i) => ({ id: x, title: 'Song ' + x, artist: 'Artist ' + x, videos: [{ yt: (x + 'xxxxxxxxxxx').slice(0, 11), offset: 0, synced: true }], tags: [['paani', 30 + i]] })),
      playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', sort: 0, songs: ['a', 'b'] }, { id: 'artist-sajjan', name: 'Sajjan Raj Vaidya', sort: 50, songs: ['b', 'c'] },
        { id: 'artist-bipul', name: 'Bipul Chettri', sort: 51, songs: ['a', 'c'] }, { id: 'dohori', name: 'Nepali Dohori Sachin', sort: 100, songs: ['c'] }] };
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      win.fetch = async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(C40)) }); } });
    await sleep(80);
    const dd = dm.window.document; dd.querySelector('[data-act="introgo"]').dispatchEvent(new dm.window.MouseEvent('click', { bubbles: true })); await sleep(5);
    dd.querySelector('.plbar').dispatchEvent(new dm.window.MouseEvent('click', { bubbles: true })); await sleep(10);
    const cards = [...dd.querySelectorAll('.picker [data-act="pickpl"]')].map(b => b.dataset.arg).join(' '), heads = [...dd.querySelectorAll('.pltabs [role="tab"]')].map(h => h.textContent).join(',');
    ok(cards === 'party-mix all artist-sajjan artist-bipul dohori' && heads === '🔥Top2,🎤Artists2,✨Special1,💜Yours', 'artist rounds get their own tab between Top and Special: ' + cards + ' / ' + heads);
    // v52: tabs, not a long scroll. It opens on the tab of the playlist playing; a tab shows only its own; artists are a grid of covers;
    // the search looks through every tab; Clear, no match, the arrow keys; playing an artist round opens Switch on Artists
    const W = dm.window, cl = el => el.dispatchEvent(new W.MouseEvent('click', { bubbles: true })), vis = () => [...dd.querySelectorAll('.plpanel')].filter(p => !p.hidden).map(p => p.dataset.tab).join(',');
    ok(vis() === 'top' && dd.querySelector('#pt-top').getAttribute('aria-selected') === 'true', 'Switch opens on the tab of the playlist playing (All songs: Top): ' + vis());
    cl(dd.querySelector('#pt-artists')); await sleep(5);
    ok(vis() === 'artists' && dd.querySelectorAll('#pp-artists .artgrid .arttile').length === 2 && dd.querySelector('#pp-artists .arttile img').getAttribute('src').includes('/bxxxxxxxxxx/') && /Sajjan Raj Vaidya\s*2 songs/.test(dd.querySelector('#pp-artists .arttile').textContent),
      'Artists shows only the artist rounds, as covers with names and song counts: ' + vis());
    const f = dd.querySelector('#plFind');
    ok(!f, 'five playlists: no search box yet');
    dd.querySelector('#pt-artists').dispatchEvent(new W.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(5);
    ok(vis() === 'special' && dd.activeElement === dd.querySelector('#pt-special'), 'the arrow keys move between tabs: ' + vis());
    cl(dd.querySelector('#pp-special [data-act="pickpl"]')); await sleep(10);
    dd.querySelector('.plbar').dispatchEvent(new W.MouseEvent('click', { bubbles: true })); await sleep(10);
    ok(vis() === 'special', 'after picking Nepali Dohori Sachin, Switch opens on Special: ' + vis());
    dm.window.close(); }

  // 41. v52: a long list's search box is styled, looks through every tab, shows the groups it found, clears, and says when nothing matches
  { const art = ['Sajjan Raj Vaidya', 'Sushant KC', 'Swoopna Suman', 'Sugam Pokharel', 'Bipul Chettri', 'Narayan Gopal', 'Nepathya', 'Raju Lama'];
    const C41 = { stamp: 'x', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }],
      songs: ['a', 'b', 'c'].map((x, i) => ({ id: x, title: 'Song ' + x, artist: 'Artist ' + x, videos: [{ yt: (x + 'xxxxxxxxxxx').slice(0, 11), offset: 0, synced: true }], tags: [['paani', 30 + i]] })),
      playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', sort: 0, songs: ['a', 'b'] }, { id: 'nepali-hits', name: 'Nepali Hits', sort: 4, songs: ['c'] }]
        .concat(art.map((n, i) => ({ id: 'artist-' + i, name: n, sort: 50 + i, songs: ['b', 'c'] }))).concat([{ id: 'dohori', name: 'Nepali Dohori Sachin', sort: 100, songs: ['c'] }]) };
    const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://sachdq.github.io/jhapat/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
      win.fetch = async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(C41)) }); } });
    await sleep(80);
    const W = dm.window, dd = W.document, cl = el => el.dispatchEvent(new W.MouseEvent('click', { bubbles: true })), vis = () => [...dd.querySelectorAll('.plpanel')].filter(p => !p.hidden).map(p => p.dataset.tab).join(',');
    cl(dd.querySelector('[data-act="introgo"]')); await sleep(5); cl(dd.querySelector('.plbar')); await sleep(10);
    const f = dd.querySelector('#plFind'), x = dd.querySelector('.plclear');
    ok(!!f && f.closest('.plsearch') && dd.querySelector('.plsearch svg') && f.placeholder === 'Search playlists and artists' && x.hidden, 'past 8 playlists, a search box with its icon (no plain white box)');
    f.value = 'sajan'; f.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(5);
    const shownT = [...dd.querySelectorAll('.plpanel:not([hidden]) li:not([hidden]) .t')].map(t => t.textContent);
    ok(vis() === 'artists' && shownT.join() === 'Sajjan Raj Vaidya' && dd.querySelector('.picker').classList.contains('searching') && !x.hidden,
      'typing looks through every tab (Sajjan as it sounds) and shows only what matches, under its group: ' + vis() + ' / ' + shownT.join());
    f.value = 'nepali'; f.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(5);
    ok(vis() === 'top,special' && [...dd.querySelectorAll('.plpanel:not([hidden]) li:not([hidden]) .t')].map(t => t.textContent).join() === 'Nepali Party Mix,Nepali Hits,Nepali Dohori Sachin', 'matches in two tabs show both groups: ' + vis());
    f.value = 'qwqw'; f.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(5);
    ok(vis() === '' && !dd.querySelector('.plnone').hidden, 'nothing matching says so: ' + vis() + ' / ' + dd.querySelector('.plnone').hidden);
    cl(x); await sleep(5);
    ok(f.value === '' && vis() === 'top' && !dd.querySelector('.picker').classList.contains('searching') && x.hidden, 'Clear brings the tab back: ' + vis());
    cl(dd.querySelector('#pt-artists')); await sleep(5);
    ok(vis() === 'artists' && dd.querySelectorAll('#pp-artists .arttile').length === 8, 'eight artist rounds in one grid');
    dm.window.close(); }

  // 42. v54: the press kit for editors and list writers: the TikTok round that started it, the story and facts, words to copy, pictures,
  //     linked from the footer and the sitemap
  { const pressHtml = fs.readFileSync(require('path').join(__dirname, '..', 'press', 'index.html'), 'utf8');
    const sitemap = fs.readFileSync(require('path').join(__dirname, '..', 'sitemap.xml'), 'utf8');
    let copied = null;
    const pd = new JSDOM(pressHtml, { runScripts: 'dangerously', url: 'https://jhapat.live/press/', pretendToBeVisual: true, beforeParse(win) {
      Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } } }); } });
    await sleep(30);
    const pdoc = pd.window.document;
    ok(pdoc.querySelector('link[rel="canonical"]').href === 'https://jhapat.live/press/' && /press kit/i.test(pdoc.title) && pdoc.querySelector('.ttbox iframe').src.includes('/player/v1/7706561958320868638') &&
      pdoc.querySelector('.cap a').href === 'https://www.tiktok.com/@suzupah/video/7706561958320868638', 'the press kit shows the TikTok round that started it, credited to @suzupah');
    ok(/1,300 Nepali songs/.test(pdoc.body.textContent) && pdoc.querySelectorAll('.blurb').length === 3 && pdoc.querySelector('#b3').getAttribute('lang') === 'ne' && pdoc.querySelectorAll('.pics a[download]').length === 3,
      'facts, three blurbs (one in Nepali) and pictures to download');
    pdoc.querySelector('[data-copy="b1"]').dispatchEvent(new pd.window.MouseEvent('click', { bubbles: true })); await sleep(10);
    ok(/free Nepali party game/.test(copied || '') && /jhapat\.live/.test(copied || ''), 'Copy puts a blurb on the clipboard');
    ok(new JSDOM(html).window.document.querySelector('.foot a[href="press/"]') && sitemap.includes('https://jhapat.live/press/'), 'the footer and the sitemap link the press kit');
    { const fd = new JSDOM(html).window.document, cr = fd.querySelector('.foot .credit');
      ok(cr && /Made by Shishir Acharya/.test(cr.textContent) && /Sachin Kafle/.test(cr.textContent) && cr.querySelector('a[href="https://www.tiktok.com/@shishiracharya6"]') && cr.querySelector('a[href="https://www.tiktok.com/@el_sachin0"]') &&
        /Shishir Acharya/.test(pdoc.querySelector('dl').textContent) && pdoc.querySelector('dl a[href="https://www.tiktok.com/@el_sachin0"]'),
        'the footer and the press kit say who made it, with both TikToks (v55)'); }
    pd.window.close(); }

  // 43. v56: Safari on a Mac (and iPhones) give sound only to a video that was itself clicked once. A blocked start used to leave the
  //     box black with nothing to tap (Sachin, 8 Dec); now the drop goes back in as a cover with YouTube's ▶ at its drop point, a ring
  //     and the hint point to it, one click starts it, and the next drops play by themselves in the same player
  { const C43 = { stamp: 'x', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }], playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['s1', 's2', 's3'] }],
      songs: [{ id: 's1', title: 'Song One', artist: 'A', videos: [{ yt: 'S1xxxxxxxxx', offset: 0, synced: true }], tags: [['paani', 40]] },
              { id: 's2', title: 'Song Two', artist: 'B', videos: [{ yt: 'S2xxxxxxxxx', offset: 0, synced: true }], tags: [['paani', 50]] },
              { id: 's3', title: 'Song Three', artist: 'C', videos: [{ yt: 'S3xxxxxxxxx', offset: 0, synced: true }], tags: [['paani', 60]] }] };
    const mk43 = (uaStr, tells) => { const posts = [];
      const dm = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.live/', pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
        Object.defineProperty(win.navigator, 'userAgent', { get: () => uaStr });
        win.fetch = async (url, o) => { if (/rpc\/tally/.test(url)) { posts.push(JSON.parse(o.body).e); return { ok: true, json: async () => 1 }; } return { ok: true, json: async () => JSON.parse(JSON.stringify(C43)) }; };
        win.__p = []; win.YT = { Player: function (id, opts) { const me = this; me.events = opts.events; me.cur = { vid: null, t: 0, st: -1 }; me.unlocked = false; me.loads = []; me.cues = []; win.__p.push(me);
          const fire = st => setTimeout(() => me.events.onStateChange({ data: st, target: me }), 5);
          const tryPlay = () => { if (me.unlocked) { me.cur.st = 1; fire(1); } else if (tells) setTimeout(() => me.events.onAutoplayBlocked({ target: me }), 5); }; // blocked: it stays unstarted
          me.loadVideoById = a => { me.loads.push(a); me.cur = { vid: a.videoId, t: a.startSeconds, st: -1 }; tryPlay(); };
          me.cueVideoById = a => { me.cues.push(a); me.cur = { vid: a.videoId, t: a.startSeconds, st: 5 }; fire(5); };
          me.playVideo = () => tryPlay();
          me.click = () => { me.unlocked = true; me.cur.st = 1; fire(1); }; // someone clicks YouTube's own ▶
          me.isMuted = () => false; me.mute = () => {}; me.unMute = () => {}; me.getDuration = () => 0; me.getCurrentTime = () => me.cur.t;
          me.getPlayerState = () => me.cur.st; me.getVideoData = () => ({ video_id: me.cur.vid }); me.pauseVideo = () => { me.cur.st = 2; }; me.stopVideo = () => {}; me.seekTo = t => { me.cur.t = t; };
          setTimeout(() => opts.events.onReady({ target: me }), 0); } }; } });
      return { dm, posts }; };
    const run43 = async (uaStr, tells) => { const { dm, posts } = mk43(uaStr, tells); await sleep(60); dm.window.onYouTubeIframeAPIReady(); await sleep(20);
      const wm = dm.window, dd = wm.document;
      return { dm, posts, wm, dd, A: wm.__p[0], hint: dd.querySelector('#tapHint'), ring: dd.querySelector('#tapRing'), cl: sel => dd.querySelector(sel).dispatchEvent(new wm.MouseEvent('click', { bubbles: true })) }; };
    { const { dm, posts, wm, dd, A, hint, ring, cl } = await run43('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', true);
      ok(wm.__p.length === 1 && ring.hidden, 'Safari on a Mac gets one player, and no ring before anything plays');
      cl('[data-act="next"]'); await sleep(60);
      ok(A.loads.length === 1 && A.cues.length === 1 && A.cues[0].videoId === A.loads[0].videoId && Math.abs(A.cues[0].startSeconds - A.loads[0].startSeconds) < 1e-6,
        'Safari blocks the start, so the drop goes back in as a cover with YouTube’s ▶, same song and drop point: ' + JSON.stringify(A.cues[0]));
      ok(!hint.hidden && /^Click ▶ on the video to start\. Safari needs one click/.test(hint.textContent) && !ring.hidden, 'the hint and a ring point to it straight away: ' + hint.textContent);
      await sleep(300);
      ok(/Play/.test(dd.querySelector('[data-pausebtn]').textContent), 'the big button says Play while it waits, not Pause');
      cl('[data-act="blind"]'); await sleep(10);
      ok(!ring.hidden && !hint.hidden, 'Hide keeps the ring and hint over its cover (clicks go through both to the video)'); cl('[data-act="blind"]'); await sleep(10);
      A.click(); await sleep(500);
      ok(hint.hidden && ring.hidden && A.cur.st === 1, 'one click on the video plays the drop, and the hint and ring go');
      cl('[data-act="next"]'); await sleep(500);
      ok(A.loads.length === 2 && A.cues.length === 1 && A.cur.st === 1 && hint.hidden && ring.hidden, 'the next drop plays by itself in the same player, no second click');
      Object.defineProperty(dd, 'visibilityState', { configurable: true, get: () => 'hidden' }); dd.dispatchEvent(new wm.Event('visibilitychange')); await sleep(10);
      const taps = posts.flat().filter(([e, k]) => e === 'err' && k === 'tap');
      ok(taps.length === 1 && taps[0][2] === 1, 'Studio › Stats counts it once per page as a problem: ' + JSON.stringify(taps));
      dm.window.close(); }
    { const { dm, A, hint, ring, cl } = await run43('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15', false);
      cl('[data-act="next"]'); await sleep(1500);
      ok(A.cues.length === 0 && hint.hidden, 'when YouTube doesn’t say it was blocked, Safari gets a moment to start');
      await sleep(1700);
      ok(A.cues.length === 1 && A.cues[0].videoId === A.loads[0].videoId && !hint.hidden && !ring.hidden, 'still unstarted after 2.5s: the same cover, hint and ring');
      dm.window.close(); }
    { const { dm, A, hint, cl } = await run43('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', true);
      cl('[data-act="next"]'); await sleep(60);
      ok(A.cues.length === 1 && /^Tap ▶ on the video to start\. iPhones and iPads need one tap/.test(hint.textContent), 'an iPhone gets the same, in its own words: ' + hint.textContent);
      dm.window.close(); } }

  // 44. v57: an AI assistant as a source (ChatGPT's ?utm_source=, Gemini as the referrer), #pl= opening one of Jhapat's playlists,
  // and the footer's How to play as a real link (for search engines) that opens the intro here
  { const C44 = { stamp: 'x', items: [{ id: 'paani', name: 'Paani', dev: 'पानी' }, { id: 'phool', name: 'Phool', dev: 'फूल' }],
      playlists: [{ id: 'party-mix', name: 'Nepali Party Mix', songs: ['a1', 'a2'] }, { id: 'artist-x', name: 'Artist X', sort: 50, songs: ['a2'] }],
      songs: [{ id: 'a1', title: 'A One', artist: 'A', videos: [{ yt: 'AAAAAAAAAAA', offset: 0, synced: true }], tags: [['paani', 30], ['phool', 60]] },
        { id: 'a2', title: 'B Two', artist: 'X', videos: [{ yt: 'BBBBBBBBBBB', offset: 0, synced: true }], tags: [['paani', 40], ['phool', 80]] }] };
    const open44 = async (url, referrer) => { const posts = [];
      const dm = new JSDOM(html, { runScripts: 'dangerously', url, referrer, pretendToBeVisual: true, beforeParse(win) { win.scrollTo = () => {};
        win.fetch = async (u, o) => { if (/rpc\/tally/.test(u)) { posts.push(JSON.parse(o.body).e); return { ok: true, json: async () => 1 }; } return { ok: true, json: async () => JSON.parse(JSON.stringify(C44)) }; }; } });
      await sleep(90);
      const wm = dm.window, dd = wm.document;
      const flush = async () => { Object.defineProperty(dd, 'visibilityState', { configurable: true, get: () => 'hidden' }); dd.dispatchEvent(new wm.Event('visibilitychange')); await sleep(10);
        const ev = {}; posts.flat().forEach(([e, k, n]) => { ev[e + ':' + k] = (ev[e + ':' + k] || 0) + (n || 0); }); return ev; };
      return { dm, wm, dd, flush }; };
    { const { dm, wm, dd, flush } = await open44('https://jhapat.live/?utm_source=chatgpt.com&utm_medium=x#pl=artist-x');
      const save = JSON.parse(wm.localStorage.getItem('jhapat.v1') || '{}');
      ok(save.playlist && save.playlist.id === 'artist-x' && save.chosen === true, '#pl=artist-x opens that playlist: ' + JSON.stringify(save.playlist && save.playlist.id));
      ok(wm.location.search === '' && wm.location.hash === '', 'the utm_ tags and the #pl= come off the address: ' + wm.location.href);
      const ev = await flush();
      ok(ev['from:ai-chatgpt'] === 1 && ev['new:ai-chatgpt'] === 1 && ev['list:link-pl'] === 1, 'ChatGPT’s utm_source counts as where the phone came from, with the playlist link: ' + Object.keys(ev).filter(k => /^(from|new|list):/.test(k)).join(' '));
      dm.window.close(); }
    { const { dm, flush } = await open44('https://jhapat.live/', 'https://gemini.google.com/app');
      const ev = await flush();
      ok(ev['from:ai-gemini'] === 1 && !ev['from:google'], 'a visit from Gemini counts as Gemini, not Google: ' + Object.keys(ev).filter(k => /^from:/.test(k)).join(' '));
      dm.window.close(); }
    { const { dm, dd } = await open44('https://jhapat.live/#pl=gone-round');
      ok(/isn’t in Jhapat any more/.test(dd.querySelector('#toast').textContent), 'a link to a playlist that’s gone says so: ' + dd.querySelector('#toast').textContent);
      dm.window.close(); }
    { const { dm, wm, dd } = await open44('https://jhapat.live/');
      const go = dd.querySelector('[data-act="introgo"]'); if (go && !dd.querySelector('#intro').hidden) { go.dispatchEvent(new wm.MouseEvent('click', { bubbles: true })); await sleep(5); }
      const a = dd.querySelector('.foot a[data-act="intro"]'), e = new wm.MouseEvent('click', { bubbles: true, cancelable: true });
      a.dispatchEvent(e); await sleep(5);
      ok(a.getAttribute('href') === 'how-to-play/' && e.defaultPrevented && !dd.querySelector('#intro').hidden, 'the footer’s How to play links to the guide, and opens the quick intro here instead');
      const about = dd.querySelector('.foot details.about');
      ok(about && !about.open && /free Nepali party game/.test(about.textContent) && ['how-to-play/', 'ne/', 'songs/'].every(h => about.querySelector('a[href="' + h + '"]')) &&
        dd.querySelector('.foot a[href="songs/"]') && dd.querySelector('.foot a[href="ne/"]'), 'the footer says what Jhapat is (folded) and links the guide, the Nepali page and the song list');
      const ld = JSON.parse(dd.querySelector('script[type="application/ld+json"]').textContent), app = ld['@graph'].find(x => x['@id'] === 'https://jhapat.live/#app');
      ok(app && app.isAccessibleForFree === true && app.offers.price === '0' && !('aggregateRating' in app) && ld['@graph'].some(x => x['@type'] === 'Person' && x.name === 'Sachin Kafle'),
        'the home page describes the game, free, made by its two people, with no made-up ratings');
      dm.window.close(); } }

  }

  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
