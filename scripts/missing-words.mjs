// Which words sung in Jhapat's songs the word bank (lib/words.txt) can't explain yet, most sung first. Single words with counts, never a line.
//   npm run words                 the study playlist (dohori)
//   npm run words -- party-mix    another playlist, by id
//   npm run words -- --all        every public song (about 4 MB from the database)
//   npm run words -- --top 300    how many to print (default 150)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const W = createRequire(import.meta.url)('../lib/words.js'), B = W.bank(readFileSync(new URL('../lib/words.txt', import.meta.url), 'utf8'));
const REST = 'https://hckzkaprxywohazohmcu.supabase.co/rest/v1/', KEY = 'sb_publishable_BxH35gKGU8uwTsn-jGur9g_a_L-b98T';
const args = process.argv.slice(2), all = args.includes('--all'), t = args.indexOf('--top'), top = t > -1 ? Number(args[t + 1]) || 150 : 150, list = args.find((a, i) => !a.startsWith('--') && i !== t + 1) || 'dohori';
const get = async p => { const r = await fetch(REST + p, { headers: { apikey: KEY } }); if (!r.ok) throw new Error('The database answered ' + r.status + ' for ' + p.split('?')[0]); return r.json(); };
let ids = null; if (!all) { ids = (await get('playlist_songs?playlist_id=eq.' + encodeURIComponent(list) + '&select=song_id&order=position')).map(x => x.song_id); if (!ids.length) throw new Error('No playlist called ' + list); }
const rows = [];
if (ids) for (let i = 0; i < ids.length; i += 40) rows.push(...await get('songs?id=in.(' + ids.slice(i, i + 40).join(',') + ')&select=id,title,lines'));
else for (let from = 0; ; from += 400) { const r = await get('songs?status=neq.draft&select=id,title,lines&order=id&limit=400&offset=' + from); rows.push(...r); if (r.length < 400) break; }
const miss = new Map(), per = []; let sung = 0, got = 0;
for (const s of rows) { let a = 0, g = 0; for (const l of s.lines || []) { const en = W.abc(l.x); for (const w of W.tokens(l.x)) { const b = W.bare(w); if (!/\p{L}/u.test(b)) continue; if (B.look(b, en)) { a++; g++; continue; } if (!W.isDev(b) && (en || W.isEng(b))) continue; a++; // English doesn't count
 
  const k = W.norm(b), o = miss.get(k) || { w: b, n: 0, songs: new Set() }; o.n++; o.songs.add(s.title); miss.set(k, o); } } sung += a; got += g; if (a) per.push([s.title, g / a, a]); }
console.log(`${rows.length} songs, ${sung} words sung, ${(got / Math.max(1, sung) * 100).toFixed(1)}% have a meaning. ${miss.size} different words don't.`);
per.sort((a, b) => a[1] - b[1]); console.log('Least covered: ' + per.slice(0, 8).map(([n, c]) => `${n} ${Math.round(c * 100)}%`).join(' · ') + '\n');
for (const o of [...miss.values()].sort((a, b) => b.n - a.n).slice(0, top)) console.log(`${String(o.n).padStart(4)}  ${o.w}  (${W.roman(o.w)})  ${[...o.songs].slice(0, 2).join(', ')}`);
