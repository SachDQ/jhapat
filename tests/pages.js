/* A stand-in for the web round the study and karaoke pages: the song list, two songs with invented lines, YouTube's player, and storage.
   open('study') gives { w, d, yt, db, click, sleep }. yt.t is the video's clock; yt.play() starts it. */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
// invented lines (not from any song)
const LINES = [{ t: 10, x: 'यो चिठी आज लेख्छु' }, { t: 14, x: 'आकाशमा बादल छ' }, { t: 18, x: 'पानी पर्यो आज' }, { t: 22, x: 'हावा चल्यो baby' }, { t: 26, x: 'पानी पर्यो आज' }, { t: 30, x: '' }, { t: 40, x: 'अन्तिम ठ्याङठुङ' }];
const makeDb = () => ({
  songs: [{ id: 'one', title: 'Test Rain', artist: 'Band A', duration: 60, lines: LINES, plain_lyrics: null, videos: [{ id: 2, yt: 'BBBBBBBBBBB', offset_s: 0, synced: true, embeddable: true, rank: 1 }, { id: 1, yt: 'AAAAAAAAAAA', offset_s: 1.5, synced: true, embeddable: true, rank: 0 }] },
    { id: 'two', title: 'Test Sun', artist: 'Band B', duration: 60, lines: [{ t: 5, x: 'gham lagyo aaja' }, { t: 9, x: 'timi kaha' }], plain_lyrics: null, videos: [{ id: 3, yt: 'CCCCCCCCCCC', offset_s: 0, synced: true, embeddable: true, rank: 0 }] },
    { id: 'three', title: 'Other Song', artist: 'Band C', duration: 60, lines: [], plain_lyrics: null, videos: [] }],
  word_times: [], log: [], down: false,
});
function open(page, opts) {
  opts = opts || {}; const db = opts.db || makeDb();
  const html = rd(page + '/index.html').replace(/<script src="\.\.\/(lib\/[\w.]+)\?v=\d+"><\/script>/g, (m, f) => '<script>' + rd(f).replace(/<\/script/g, '<\\/script') + '</script>');
  const cat = { stamp: 'abcdef123456', items: [], songs: db.songs.map(s => ({ id: s.id, title: s.title, artist: s.artist, tags: [], videos: s.videos.map(v => ({ yt: v.yt, offset: v.offset_s, synced: true })) })), playlists: [{ id: 'dohori', name: 'Nepali Dohori', songs: opts.list || ['one', 'two'] }, { id: 'party-mix', name: 'Nepali Party Mix', songs: ['two'] }] };
  const yt = { t: 0, st: -1, vid: null, seeks: [], loads: [], rate: 1, dur: 60, set(st) { yt.st = st; if (yt.on) yt.on.onStateChange({ data: st }); }, play() { yt.set(1); } };
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://jhapat.live/' + page + '/' + (opts.hash || ''), pretendToBeVisual: true,
    beforeParse(win) {
      if (opts.now) win.__now = opts.now; if (opts.sb) win.__fakeSb = opts.sb; if (opts.soon) win.__soon = opts.soon; if (opts.store) for (const k in opts.store) win.localStorage.setItem(k, opts.store[k]);
      if (opts.ua) Object.defineProperty(win.navigator, 'userAgent', { value: opts.ua, configurable: true });
      win.scrollTo = () => {}; win.HTMLElement.prototype.scrollIntoView = function () { yt.scrolled = this; }; win.matchMedia = () => ({ matches: !!opts.still });
      win.navigator.clipboard = { writeText: async t => { db.copied = t; }, readText: async () => { if (db.clip == null) throw new Error('not allowed'); return db.clip; } };
      win.fetch = async url => { db.log.push(url); const j = d => ({ ok: true, status: 200, json: async () => d, text: async () => d });
        if (/words\.txt/.test(url)) return j(rd('lib/words.txt')); if (/notes\.json/.test(url)) return j(JSON.parse(opts.notes || '{}')); if (/version\.json/.test(url)) return j({ v: opts.ver || 0 });
        if (/catalog\.json/.test(url)) return j(cat); if (db.down) throw new Error('offline');
        if (/word_times/.test(url)) { if (db.noTable) return { ok: false, status: 404, json: async () => ({}) }; const id = (url.match(/song_id=eq\.([\w-]+)/) || [])[1]; return j(db.word_times.filter(x => x.song_id === id)); }
        const one = url.match(/songs\?id=eq\.([\w-]+)/), many = url.match(/songs\?id=in\.\(([^)]*)\)/); if (one) return j(db.songs.filter(s => s.id === one[1])); if (many) return j(db.songs.filter(s => many[1].split(',').includes(s.id)));
        return { ok: false, status: 404, json: async () => null }; };
      win.YT = { loaded: 1, Player: function (id, o) { yt.on = o.events; yt.made = (yt.made || 0) + 1;
        this.cueVideoById = a => { yt.vid = a.videoId; yt.t = a.startSeconds || 0; yt.set(5); }; this.loadVideoById = a => { yt.vid = a.videoId; yt.t = a.startSeconds || 0; yt.loads.push(a.videoId); yt.set(opts.blocked ? -1 : 1); };
        this.getVideoData = () => ({ video_id: yt.vid }); this.getCurrentTime = () => yt.t; this.getDuration = () => yt.dur; this.getPlayerState = () => yt.st;
        this.playVideo = () => { if (!opts.blocked) yt.set(1); }; this.pauseVideo = () => yt.set(2); this.seekTo = t => { yt.t = t; yt.seeks.push(t); }; this.setPlaybackRate = r => { yt.rate = r; };
        setTimeout(() => { yt.ready = true; o.events.onReady({}); }, 0); } };
    } });
  const w = dom.window, d = w.document;
  const click = sel => { const el = typeof sel === 'string' ? d.querySelector(sel) : sel; if (!el) throw new Error('missing ' + sel); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const type = (sel, v) => { const el = d.querySelector(sel); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const text = () => [...d.body.children].filter(x => x.tagName !== 'SCRIPT').map(x => x.textContent).join(' '); // what's on the page, not its code
  const until = async (fn, ms) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > (ms || 6000)) return false; await sleep(8); } return true; };
  const busy = () => { const v = d.querySelector('#songview:not([hidden]) #step, #show:not([hidden]) #lines') || d.querySelector('#view, #songs'); return !v || !v.textContent.trim() || /^Getting /.test(v.textContent.trim()); };
  const up = async () => { await until(() => !busy() && (!/^#song=/.test(w.location.hash) || yt.ready)); await sleep(25); }; // the part on screen has loaded, however busy the computer is
  return { w, d, yt, db, click, type, sleep, until, up, text };
}
/* The database for someone signed in at the studio: tables = { word_times: { songId: row }, song_notes: {…} }; error answers every call with that error. */
const sbOf = (signedIn, tables, error) => { let asked = 0; const rows = (t, a, b) => { asked++; return error ? { data: null, error } : { data: Object.values(tables[t] || {}).map(r => Object.assign({ left: r.notes && r.notes.left }, r)).slice(a || 0, Math.min(b === undefined ? Infinity : b + 1, (a || 0) + 1000)), error: null }; }; // 1,000 rows at most, like the real one
  return { asked: () => asked, auth: { getSession: async () => ({ data: { session: signedIn ? { user: { id: 'u1' } } : null } }) }, from: t => ({
    select: () => { const q = { then: done => done(rows(t)), order: () => q, range: async (a, b) => rows(t, a, b), eq: (c, id) => ({ maybeSingle: async () => (error ? { error } : { data: (tables[t] || {})[id] || null, error: null }) }) }; return q; },
    upsert: async row => { if (error) return { error }; (tables[t] = tables[t] || {})[row.song_id] = row; return { error: null }; } }) }; };
module.exports = { open, makeDb, sbOf, sleep, rd, ROOT };
