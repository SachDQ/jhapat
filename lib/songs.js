/* Jhapat songs: the song list, one song with its timed lyrics, and the YouTube player. Shared by the study page and the karaoke page.
   Lyrics are read from Jhapat's database when a song opens and never kept in the repo. */
(function (root) {
'use strict';
const REST = 'https://hckzkaprxywohazohmcu.supabase.co/rest/v1/';
const KEY = 'sb_publishable_BxH35gKGU8uwTsn-jGur9g_a_L-b98T'; // public key: the database's own rules decide what it may do
const SNAP = 'https://raw.githubusercontent.com/SachDQ/jhapat/catalog/catalog.json'; // the copy an hourly GitHub Action keeps, so lists don't use the database's allowance
const CAT_KEY = 'jhapat.cat'; // the party player's saved copy of the same list (read here, never written)

async function getJson(url, headers, ms) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = setTimeout(() => ctl && ctl.abort(), ms || 12000);
  try { const r = await fetch(url, { signal: ctl ? ctl.signal : undefined, headers: headers || {} }); return r && r.ok ? await r.json() : null; } catch (e) { return null; } finally { clearTimeout(timer); }
}
const db = (path, ms) => getJson(REST + path, { apikey: KEY }, ms);
const goodCat = c => !!(c && Array.isArray(c.songs) && c.songs.length && Array.isArray(c.playlists));

/* The song list: { songs: [{ id, title, artist, videos }], playlists: [{ id, name, songs: [ids] }], items }. fresh(c) is called if a newer one comes in later. */
async function catalog(fresh) {
  let kept = null; try { kept = JSON.parse(root.localStorage.getItem(CAT_KEY) || 'null'); } catch (e) {}
  if (goodCat(kept)) { getJson(SNAP, null, 15000).then(c => { if (goodCat(c) && c.stamp !== kept.stamp && fresh) fresh(c); }); return kept; }
  const snap = await getJson(SNAP, null, 15000); if (goodCat(snap)) return snap;
  const live = await db('rpc/catalog', 30000); return goodCat(live) ? live : null;
}
/* One song: { id, title, artist, duration, lines: [{ t, x }], plain, videos: [{ yt, offset, synced }], times, fixes, notes }. null if it can't be read. */
const open = new Map();
async function song(id) {
  if (open.has(id)) return open.get(id);
  const q = encodeURIComponent(id), [rows, tm] = await Promise.all([
    db('songs?id=eq.' + q + '&select=id,title,artist,duration,lines,plain_lyrics,videos(id,yt,offset_s,synced,embeddable,rank)'),
    db('word_times?song_id=eq.' + q + '&select=times,fixes')]); // words tapped in and words put right; no table yet, or none for this song: estimates
  const r = rows && rows[0]; if (!r) return null;
  const s = { id: r.id, title: r.title, artist: r.artist || '', duration: Number(r.duration) || 0, lines: Array.isArray(r.lines) ? r.lines : [], plain: r.plain_lyrics || '',
    videos: (r.videos || []).filter(v => v.embeddable !== false).sort((a, b) => (a.rank || 0) - (b.rank || 0) || a.id - b.id).map(v => ({ yt: v.yt, offset: Number(v.offset_s) || 0, synced: !!v.synced })),
    times: (tm && tm[0] && tm[0].times) || {}, fixes: (tm && tm[0] && tm[0].fixes) || {}, notes: null };
  open.set(id, s); return s;
}
const forget = id => open.delete(id);
/* The words of many songs at once: [{ id, title, artist, lines, plain }], or null if the database can't be reached. */
async function lyrics(ids) {
  const out = [], cut = []; for (let i = 0; i < ids.length; i += 40) cut.push(ids.slice(i, i + 40));
  for (const some of cut) { const r = await db('songs?id=in.(' + some.join(',') + ')&select=id,title,artist,lines,plain_lyrics', 20000); if (!r) return null;
    r.forEach(x => out.push({ id: x.id, title: x.title, artist: x.artist || '', lines: Array.isArray(x.lines) ? x.lines : [], plain: x.plain_lyrics || '' })); }
  return out;
}
const cover = s => { const v = s && s.videos && s.videos[0]; return v && /^[\w-]{11}$/.test(v.yt) ? 'https://i.ytimg.com/vi/' + v.yt + '/mqdefault.jpg' : ''; };

/* ---------- what's been put in by hand ----------
   taps:  { songId: { lineKey: [seconds after the line starts, one a word] } }, words tapped in (lineKey@2 for one repeat on its own)
   fixes: { songId: { lineKey: { word number: what's really sung } } }, an empty one where a word was put back
   notes: { songId: { at, about, who, left: lines still without a meaning, lines: { lineKey: { m: what the line says, n: a note, w: [each word], fix } } } }, read from ChatGPT's answer
   Kept in this browser, for the study page and the karaoke page alike. An editor who's signed in at the studio (same site, same browser) has them
   saved to the database too: timing and fixes for everyone, notes for editors only. What's in this browser wins. */
const MINE = { taps: 'jhapat.taps', fixes: 'jhapat.fixes', notes: 'jhapat.notes' }, mine = {};
for (const k in MINE) { try { mine[k] = JSON.parse(root.localStorage.getItem(MINE[k]) || '{}') || {}; } catch (e) { mine[k] = {}; } }
const keep = k => { try { root.localStorage.setItem(MINE[k], JSON.stringify(mine[k])); return true; } catch (e) { return false; } };
const timesOf = s => Object.assign({}, s.times, mine.taps[s.id]), fixesOf = s => Object.assign({}, s.fixes, mine.fixes[s.id]);
/* two devices' notes for a song put together: every line either one has, the newer one's first */
const both = (a, b) => { if (!a || !b) return a || b || null; const [o, n] = (b.at || '') > (a.at || '') ? [a, b] : [b, a]; return Object.assign({}, n, { about: n.about || o.about || '', who: n.who || o.who || '', lines: Object.assign({}, o.lines, n.lines) }); };
let lastTwo = [], lastBoth = null; const notesOf = s => { const a = mine.notes[s.id], b = s.notes; if (lastTwo[0] !== a || lastTwo[1] !== b) { lastTwo = [a, b]; lastBoth = both(a, b); } return lastBoth; };
/* The database, signed in: the same sign-in the studio keeps on this site. The library loads only when there is one. */
let sbP = null;
const signedIn = () => { try { return !!root.__fakeSb || Object.keys(root.localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch (e) { return false; } };
const sb = () => sbP || (sbP = root.__fakeSb ? Promise.resolve(root.__fakeSb) : new Promise((res, rej) => { const s = root.document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  s.onload = () => res(root.supabase.createClient(REST.replace('/rest/v1/', ''), KEY)); s.onerror = () => { sbP = null; rej(new Error('offline')); }; root.document.head.appendChild(s); }));
const why = e => { const m = String((e && (e.message || e.code)) || ''); return /relation|schema cache|PGRST20|does not exist|404/.test(m) ? 'notable' : /row-level|permission|policy|401|403|42501/.test(m) ? 'noteditor' : 'offline'; };
/* What's been put in here and hasn't reached the database yet, because it was signed out, offline or closed too soon: { times: { songId: 1 }, notes: … }.
   The first time, that's everything in this browser. */
const LEFT = 'jhapat.unsent', left = (() => {
  let o = null; try { o = JSON.parse(root.localStorage.getItem(LEFT) || 'null'); } catch (e) {} if (o && o.times && o.notes) return o;
  const all = (...ks) => Object.fromEntries(ks.flatMap(k => Object.keys(mine[k])).map(id => [id, 1])); return { times: all('taps', 'fixes'), notes: all('notes') };
})();
const mark = (what, id, on) => { if (on) left[what][id] = 1; else delete left[what][id]; try { root.localStorage.setItem(LEFT, JSON.stringify(left)); } catch (e) {} };
/* Save what's been put in for one song: what is 'times' (with the fixes) or 'notes'. → 'saved', 'signin', 'noteditor', 'notable' (the database has no place for it yet) or 'offline' */
async function share(s, what) {
  if (!signedIn()) return 'signin';
  try {
    const c = await sb(), { data } = await c.auth.getSession(); if (!data || !data.session) return 'signin'; const notes = what === 'notes', table = notes ? 'song_notes' : 'word_times';
    const now = await c.from(table).select(notes ? 'notes' : 'times,fixes').eq('song_id', s.id).maybeSingle(); if (now.error) throw now.error; // another device may have added some since
    const d = now.data || {}, row = notes ? { notes: both(mine.notes[s.id], d.notes) } : { times: Object.assign({}, d.times, mine.taps[s.id]), fixes: Object.assign({}, d.fixes, mine.fixes[s.id]) };
    if (!notes || row.notes) { const { error } = await c.from(table).upsert(Object.assign({ song_id: s.id }, row), { onConflict: 'song_id' }); if (error) throw error; Object.assign(s, row); }
    mark(what, s.id, false); return 'saved';
  } catch (e) { return why(e); }
}
const soon = {};
function push(s, what) { const k = what + s.id; mark(what, s.id, true); clearTimeout(soon[k]); soon[k] = setTimeout(() => share(s, what), 1500); } // to the database in a moment, when an editor is signed in; it's safe in this browser either way
async function catchUp() { // what never got there: how many songs were saved now
  const ids = new Set(); if (!signedIn()) return 0;
  for (const what of ['times', 'notes']) for (const id of Object.keys(left[what])) { if (await share(open.get(id) || { id }, what) !== 'saved') return ids.size; ids.add(id); }
  return ids.size;
}
async function noted() { // the songs whose meanings are all in the database, put in on any device (editors only); the database gives at most 1,000 rows at a time
  const out = new Set(); if (!signedIn()) return out;
  try { const c = await sb(), { data } = await c.auth.getSession(); if (!data || !data.session) return out;
    for (let i = 0; ; i += 1000) { const r = await c.from('song_notes').select('song_id,left:notes->left').order('song_id').range(i, i + 999); if (r.error) break; r.data.forEach(x => { if (!x.left) out.add(x.song_id); }); if (r.data.length < 1000) break; }
  } catch (e) {} return out;
}
async function loadNotes(s) { // a song's notes from the database (editors only); true if they bring something this browser didn't have
  if (!signedIn()) return false;
  try { const c = await sb(), { data } = await c.auth.getSession(); if (!data || !data.session) return false; const r = await c.from('song_notes').select('notes').eq('song_id', s.id).maybeSingle(); if (r.error || !r.data) return false;
    const what = () => { const n = notesOf(s); return n ? n.at + Object.keys(n.lines || {}).length : ''; }, was = what(); s.notes = r.data.notes; return what() !== was; } catch (e) { return false; }
}

/* ---------- the YouTube player ----------
   One player per page. Safari, iPhones and iPads give sound only to a video that was itself tapped once, so there the first song goes in as
   a cover with YouTube's own ▶ and on.tap() says where to tap; after that one tap everything plays by itself.
   YouTube reports its clock about four times a second; time() fills in between, so words light up smoothly. */
const ua = (root.navigator && root.navigator.userAgent) || '';
const appleTouch = /iPad|iPhone|iPod/.test(ua) || (root.navigator && root.navigator.platform === 'MacIntel' && root.navigator.maxTouchPoints > 1);
const safari = !appleTouch && /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(ua);
function tube(boxId, on) {
  on = on || {};
  let p = null, ready = false, queued = null, want = null, raw = -1, rawAt = 0, rate = 1, watch = null, played = false;
  const clock = () => (root.performance && root.performance.now ? root.performance.now() : Date.now());
  const state = () => { try { return ready ? p.getPlayerState() : -1; } catch (e) { return -1; } };
  function needTap() { if (!ready || !want) return; clearInterval(watch); try { p.cueVideoById({ videoId: want.yt, startSeconds: want.start }); } catch (e) {} if (on.tap) on.tap(appleTouch ? 'Tap ▶ on the video to start. iPhones and iPads need one tap there the first time.' : 'Click ▶ on the video to start. Safari needs one click there the first time.'); }
  function make() {
    p = new root.YT.Player(boxId, { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: root.location.origin },
      events: {
        onReady() { ready = true; if (queued) { const f = queued; queued = null; f(); } if (on.ready) on.ready(); },
        onStateChange(e) { if (e.data === 1) { played = true; clearInterval(watch); if (on.tap) on.tap(null); try { p.setPlaybackRate(rate); } catch (x) {} } raw = -1; if (on.state) on.state(e.data); },
        onError(e) { if (on.error) on.error(e.data); },
        onAutoplayBlocked() { needTap(); } } });
  }
  const prev = root.onYouTubeIframeAPIReady;
  root.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') prev(); if (!p) make(); };
  const doc = root.document;
  if (root.YT && root.YT.Player && root.YT.loaded) setTimeout(() => { if (!p) make(); }, 0);
  else if (!doc.getElementById('ytapi')) { const s = doc.createElement('script'); s.id = 'ytapi'; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => on.error && on.error('net'); doc.head.appendChild(s); }
  function watchTap(ms) { clearInterval(watch); const t0 = Date.now(); watch = setInterval(() => { const st = state(); if (st === 1) { clearInterval(watch); return; } if (Date.now() - t0 > ms && (st === -1 || st === 5)) needTap(); }, 400); }
  const later = fn => { const f = queued; queued = () => { if (f) f(); fn(); }; }; // asked for before YouTube is ready: done in order once it is
  const T = {
    load(yt, start, play) { // play: false only puts it in, ready to start
      const go = () => { want = { yt, start: Math.max(0, start || 0) }; raw = -1; clearInterval(watch);
        if (play === false) { p.cueVideoById({ videoId: yt, startSeconds: want.start }); return; }
        p.loadVideoById({ videoId: yt, startSeconds: want.start });
        if ((appleTouch || safari) && !played) watchTap(2500); };
      if (ready) go(); else queued = go;
    },
    on(yt) { try { return ready && (p.getVideoData() || {}).video_id === yt; } catch (e) { return false; } },
    state, playing: () => state() === 1,
    time() { // seconds into the video, filled in between YouTube's own reports
      let t = 0; try { t = ready ? p.getCurrentTime() || 0 : 0; } catch (e) { return 0; }
      const n = clock(); if (t !== raw) { raw = t; rawAt = n; return t; }
      return state() === 1 ? t + Math.min(0.6, (n - rawAt) / 1000 * rate) : t;
    },
    length() { try { return ready ? p.getDuration() || 0 : 0; } catch (e) { return 0; } },
    seek(t) { if (!ready) { later(() => T.seek(t)); return; } if (want && !played) want.start = Math.max(0, t); raw = -1; try { p.seekTo(Math.max(0, t), true); } catch (e) {} },
    play() { if (!ready) { later(T.play); return; } try { p.playVideo(); } catch (e) {} if ((appleTouch || safari) && !played) watchTap(1500); }, pause() { try { p.pauseVideo(); } catch (e) {} },
    toggle() { const st = state(); if (st === 1 || st === 3) T.pause(); else T.play(); },
    rate(r) { if (r) { rate = r; try { p.setPlaybackRate(r); } catch (e) {} } return rate; }
  };
  return T;
}

/* ---------- small shared things ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = t => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const reduced = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const plain = s => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim(); // for searching titles
const sounds = s => plain(s).replace(/([aeiou])[aeiou]*/g, '$1').replace(/ph/g, 'f').replace(/sh/g, 's').replace(/([bcdgjkt])h/g, '$1').replace(/[wv]/g, 'b').replace(/(.)\1+/g, '$1'); // chhaina = chaina, phool = ful
function find(list, q) { // songs whose title or artist has every word typed, by spelling or by sound
  const ws = plain(q).split(' ').filter(Boolean); if (!ws.length) return list;
  return list.filter(s => { const a = plain(s.title + ' ' + (s.artist || '')), b = sounds(s.title + ' ' + (s.artist || '')); return ws.every(w => a.includes(w) || b.includes(sounds(w))); });
}
/* A newer version on the site: say so (the page shows a Reload button). */
async function newer(version) {
  if (!/(^|\.)github\.io$|^jhapat\.live$|^localhost$|^127\.0\.0\.1$/.test(root.location.hostname)) return null;
  const d = await getJson('../version.json?t=' + Date.now()); const v = d && Number(d.v); return v > version ? v : null;
}
/* Emoji flying out from an element (or a point), then gone. Off for anyone who turned motion down. */
function burst(chars, from, n, t) {
  const doc = root.document; if (reduced() || !doc.body || !chars.length) return;
  n = n || 12; const r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: root.innerWidth / 2, top: root.innerHeight / 2.5, width: 0, height: 0 };
  const box = doc.createElement('div'); box.className = 'burst'; box.setAttribute('aria-hidden', 'true');
  box.style.left = (r.left + r.width / 2) + 'px'; box.style.top = (r.top + r.height / 2) + 'px'; if (t) box.style.setProperty('--t', t + 's');
  for (let i = 0; i < n; i++) { const sp = doc.createElement('span'), a = Math.PI * 2 * i / n + Math.random() * 0.5, d = 50 + Math.random() * (from ? 80 : 180);
    sp.textContent = chars[i % chars.length]; sp.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px'); sp.style.setProperty('--dy', Math.round(Math.sin(a) * d - 30) + 'px');
    sp.style.setProperty('--r', Math.round(Math.random() * 140 - 70) + 'deg'); sp.style.setProperty('--s', Math.round(16 + Math.random() * 16) + 'px'); box.appendChild(sp); }
  doc.body.appendChild(box); setTimeout(() => box.remove(), (t || 1) * 1000 + 150);
}
root.JSongs = { mine, keep, timesOf, fixesOf, notesOf, signedIn, share, push, catchUp, noted, loadNotes, catalog, song, lyrics, forget, cover, tube, esc, mmss, reduced, find, newer, burst, getJson, apple: appleTouch || safari };
})(typeof window !== 'undefined' ? window : globalThis);
