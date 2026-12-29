#!/usr/bin/env node
/* npm run seo (v57): writes the parts of the site that search engines and AI assistants read, from the song catalog and the guide
   pages, so they never drift apart:
     songs/index.html     every song and artist, the playlists, counts in the title and description (between build: markers)
     how-to-play/ and ne/ the FAQPage structured data, made from the questions on each page (Google wants them to match)
     llms-full.txt        the guide, every question, every word with its prop, the playlists, the artists and every song
     sitemap.xml          every public page, with the date it last changed (from git) and the English and Nepali guides paired
   The catalog comes from GitHub's hourly copy (the catalog branch) unless a path is given: node scripts/build-seo.mjs catalog.json
   Run it after adding songs or changing the guide pages, then commit what changed. Titles and artists only: never lyrics. */
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://jhapat.live/';
const CATALOG_URL = 'https://raw.githubusercontent.com/SachDQ/jhapat/catalog/catalog.json';
const PAGES = [ // the public pages, in the sitemap's order
  { url: '', file: 'index.html' },
  { url: 'how-to-play/', file: 'how-to-play/index.html', alt: true },
  { url: 'ne/', file: 'ne/index.html', alt: true },
  { url: 'songs/', file: 'songs/index.html' },
  { url: 'tips/', file: 'tips/index.html' },
  { url: 'press/', file: 'press/index.html' }
];

const rd = f => readFileSync(path.join(ROOT, f), 'utf8');
const wr = (f, s) => { const old = (() => { try { return rd(f); } catch (e) { return null; } })(); if (old !== s) { writeFileSync(path.join(ROOT, f), s); console.log('wrote', f); } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = html => String(html).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const n = x => x.toLocaleString('en-US');
const nNe = x => n(x).replace(/\d/g, d => '०१२३४५६७८९'[d]);
const sortKey = s => String(s).toLowerCase().replace(/^[^a-z0-9\u0900-\u097f]+/, '');
const between = (src, name, body) => { // replaces what sits between <!-- build:name --> and <!-- /build:name -->
  const a = `<!-- build:${name} -->`, b = `<!-- /build:${name} -->`, i = src.indexOf(a), j = src.indexOf(b);
  if (i < 0 || j < i) throw new Error('no build:' + name + ' markers');
  return src.slice(0, i + a.length) + body + src.slice(j);
};

async function catalog() {
  const arg = process.argv[2];
  if (arg) return JSON.parse(readFileSync(arg, 'utf8'));
  const r = await fetch(CATALOG_URL, { headers: { 'User-Agent': 'jhapat-build' } });
  if (!r.ok) throw new Error('catalog: HTTP ' + r.status);
  return r.json();
}

/* Artists: grouped by the first name in the artist field (before ", ", " & ", " x ", " ft." and the like), spellings that only
   differ in case, spaces or dots counted as one, shown the way most songs write them. */
const SPLIT = /\s*(?:,|&|\band\b|\bx\b|\bX\b|\bft\.?|\bfeat\.?|\bfeaturing\b)\s*/;
const SAME = { uditnarayanjha: 'uditnarayan', uditnarayanzha: 'uditnarayan', anjupant: 'anjupanta', indira: 'indirajoshi', kandaraband: 'kandara',
  rikeshgurungkeys: 'rikeshgurung', theaxeband: 'theaxe', thedreamcatchersofficial: 'thedreamcatchers' }; // one artist written two ways in the catalog
const SHOWN = { '1974ad': '1974 AD', thedreamcatchers: 'The Dreamcatchers' }; // and how to show them
const keyOf = name => { const k = String(name).toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ''); return SAME[k] || k; };
const namesOf = artist => String(artist || '').split(SPLIT).map(x => x.trim()).filter(Boolean);
function artistsOf(songs) {
  const groups = new Map();
  for (const s of songs) {
    const first = namesOf(s.artist)[0] || 'Unknown';
    const key = keyOf(first);
    const g = groups.get(key) || { names: new Map(), count: 0 };
    g.names.set(first, (g.names.get(first) || 0) + 1); g.count++; groups.set(key, g);
  }
  return [...groups.entries()].map(([k, g]) => ({ name: SHOWN[k] || [...g.names.entries()].sort((a, b) => b[1] - a[1])[0][0], count: g.count }))
    .sort((a, b) => b.count - a.count || sortKey(a.name).localeCompare(sortKey(b.name)));
}

function faqOf(html) { // the questions and answers on a guide page, as shown
  const box = html.slice(html.indexOf('<div class="faq" id="faq">'));
  const out = [], re = /<details><summary>([\s\S]*?)<\/summary><div class="a">([\s\S]*?)<\/div><\/details>/g; let m;
  while ((m = re.exec(box))) out.push({ q: text(m[1]), a: text(m[2]) });
  return out;
}
const faqLd = (qs, lang) => '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang,
  mainEntity: qs.map(x => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) }) + '</script>';

function gitDate(file) { // the day a page last changed: today while it has changes not yet committed
  try {
    if (execSync('git status --porcelain -- ' + JSON.stringify(file), { cwd: ROOT }).toString().trim()) return new Date().toISOString().slice(0, 10);
    return execSync('git log -1 --format=%cs -- ' + JSON.stringify(file), { cwd: ROOT }).toString().trim() || new Date().toISOString().slice(0, 10);
  } catch (e) { return new Date().toISOString().slice(0, 10); }
}

const c = await catalog();
const songs = (c.songs || []).filter(s => s && s.title && (s.videos || []).length);
const items = c.items || [];
const lists = (c.playlists || []).filter(p => (p.songs || []).length).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name));
const artists = artistsOf(songs);
const byTitle = [...songs].sort((a, b) => sortKey(a.title).localeCompare(sortKey(b.title)) || sortKey(a.artist).localeCompare(sortKey(b.artist)));
const NS = n(songs.length), NA = n(new Set(songs.flatMap(s => namesOf(s.artist).map(keyOf))).size); // every named artist, featured ones too
const nameOf = p => p.id === 'dohori' ? 'Nepali Dohori' : p.name; // "Nepali Dohori Sachin" is Sachin's own name for it

/* ---------- songs/index.html ---------- */
{
  let page = rd('songs/index.html');
  const desc = `Every Nepali song in Jhapat, the free party game: ${NS} songs by ${NA} artists, from ${artists.slice(0, 4).map(a => a.name).join(', ')} to Narayan Gopal and Nepathya. Titles and artists, and the playlists to start with.`;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', '@id': SITE + 'songs/#page', url: SITE + 'songs/', name: `Songs in Jhapat: ${NS} Nepali songs for the party game`, inLanguage: 'en',
      isPartOf: { '@id': SITE + '#website' }, about: { '@id': SITE + '#app' }, breadcrumb: { '@id': SITE + 'songs/#crumbs' },
      mainEntity: { '@id': SITE + 'songs/#lists' } },
    { '@type': 'BreadcrumbList', '@id': SITE + 'songs/#crumbs', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Jhapat', item: SITE }, { '@type': 'ListItem', position: 2, name: 'Songs', item: SITE + 'songs/' }] },
    { '@type': 'ItemList', '@id': SITE + 'songs/#lists', name: 'Playlists in Jhapat', numberOfItems: lists.length,
      itemListElement: lists.map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'MusicPlaylist', name: nameOf(p), numTracks: p.songs.length, url: SITE + '#pl=' + p.id, description: p.description || undefined } })) }
  ] };
  page = between(page, 'head', `\n<title>Songs in Jhapat · ${NS} Nepali songs for the party game</title>\n<meta name="description" content="${esc(desc)}">\n<meta property="og:description" content="${esc(desc)}">\n<script type="application/ld+json">${JSON.stringify(ld)}</script>\n`);
  const top = artists.slice(0, 24), more = artists.slice(24, 60);
  const body = `
  <p class="lede">Every song in Jhapat: <b>${NS} Nepali songs by ${NA} artists</b>, each ready to drop in a few seconds before a word on your table is sung. Search for a song or an artist, or start one of the rounds below. Titles and artists only; the music plays from YouTube.</p>
  <label class="search" for="q"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="q" type="search" placeholder="Find a song or an artist" autocomplete="off" enterkeyhint="search" aria-label="Find a song or an artist"><button type="button" id="qx" aria-label="Clear" hidden>✕</button></label>
  <section class="sec" aria-labelledby="h-rounds">
    <h2 id="h-rounds">Rounds to start with</h2>
    <ul class="chips">${lists.map(p => `<li><a href="../#pl=${esc(p.id)}" title="${esc(p.description || '')}">▶ ${esc(nameOf(p))}<i>${n(p.songs.length)}</i></a></li>`).join('')}</ul>
  </section>
  <section class="sec" aria-labelledby="h-artists">
    <h2 id="h-artists">Artists with the most songs</h2>
    <ul class="chips">${top.map(a => `<li><a href="#q=${encodeURIComponent(a.name)}">${esc(a.name)}<i>${a.count}</i></a></li>`).join('')}</ul>
    <details class="more"><summary>More artists</summary><ul class="chips">${more.map(a => `<li><a href="#q=${encodeURIComponent(a.name)}">${esc(a.name)}<i>${a.count}</i></a></li>`).join('')}</ul></details>
  </section>
  <details class="all" id="all"><summary>All ${NS} songs, A to Z</summary>
    <ul class="songlist">${byTitle.map(s => `<li><b>${esc(s.title)}</b><span>${esc(s.artist || '')}</span></li>`).join('')}</ul>
    <p class="none" id="none" hidden>No song or artist by that name yet. <a href="../">Make your own playlist</a> in Jhapat and it asks for the songs it's missing.</p>
  </details>
`;
  wr('songs/index.html', between(page, 'songs', body));
}

/* ---------- FAQPage structured data on both guides ---------- */
const faqEn = faqOf(rd('how-to-play/index.html')), faqNe = faqOf(rd('ne/index.html'));
if (faqEn.length < 5 || faqNe.length < 5) throw new Error('the guides lost their questions');
wr('how-to-play/index.html', between(rd('how-to-play/index.html'), 'faq-ld', faqLd(faqEn, 'en')));
wr('ne/index.html', between(rd('ne/index.html'), 'faq-ld', faqLd(faqNe, 'ne')));

/* ---------- llms-full.txt ---------- */
{
  const guide = rd('how-to-play/index.html');
  const lede = text(guide.match(/<p class="lede">([\s\S]*?)<\/p>/)[1]);
  const steps = [...guide.match(/<ol class="steps">([\s\S]*?)<\/ol>/)[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => text(m[1].replace(/<b aria-hidden="true">[\s\S]*?<\/b>/, '')));
  const tip = text(guide.match(/<p class="tip">([\s\S]*?)<\/p>/)[1]);
  const summary = rd('llms.txt').match(/^> (.*)$/m)[1];
  const today = new Date().toISOString().slice(0, 10);
  const L = [];
  L.push('# Jhapat (झपट): everything in one file', '', '> ' + summary, '');
  L.push(`Source: ${SITE} · updated ${today} · ${NS} songs by ${NA} artists · ${items.length} words · ${lists.length} playlists`, '');
  L.push('## What Jhapat is', '', lede, '', 'Jhapat is not Jhyap (also called Dhumbal), the Nepali card game.', '');
  L.push('## How to play', '', ...steps.map((s, i) => `${i + 1}. ${s}`), '', tip, '');
  L.push('## Questions and answers', '');
  faqEn.forEach(x => L.push('### ' + x.q, '', x.a, ''));
  L.push('## नेपालीमा (in Nepali)', '', `झपट नेपाली गीतको निःशुल्क पार्टी गेम हो: ${nNe(songs.length)} नेपाली गीत, ${nNe(items.length)} शब्द। पूरा पेज: ${SITE}ne/`, '');
  faqNe.forEach(x => L.push('### ' + x.q, '', x.a, ''));
  L.push('## The words', '', `Each word has an everyday prop to put on the table. A new phone starts with the ones marked "starts on". Shown as: name (Devanagari): what to put out.`, '');
  items.forEach(it => L.push(`- ${it.name} (${it.dev || ''}) ${it.emoji || ''}: ${it.note || ''}${it.default_on ? ' [starts on]' : ''}`.replace(/ +/g, ' ')));
  L.push('', '## Playlists', '', `Open one straight away with its link. All songs (${NS}) is the default.`, '');
  lists.forEach(p => L.push(`- ${nameOf(p)} (${n(p.songs.length)} songs)${p.description ? ': ' + p.description : ''} ${SITE}#pl=${p.id}`));
  L.push('', '## Artists', '', `${NA} artists sing in Jhapat. By number of songs (each song counted for its first-named artist):`, '');
  artists.forEach(a => L.push(`- ${a.name}: ${a.count}`));
  L.push('', '## Every song', '', 'Title · artist. Titles and artists only; the songs play from YouTube.', '');
  byTitle.forEach(s => L.push(`- ${s.title} · ${s.artist || ''}`));
  L.push('', '## Links', '', `- Play: ${SITE}`, `- How to play: ${SITE}how-to-play/`, `- नेपाली: ${SITE}ne/`, `- Tips (ads, props, TV, house rules, privacy): ${SITE}tips/`,
    `- Songs: ${SITE}songs/`, `- Press kit: ${SITE}press/`, `- Phone remote for big-screen mode: ${SITE}r/`,
    '- Made by Shishir Acharya (https://www.tiktok.com/@shishiracharya6) and Sachin Kafle (https://www.tiktok.com/@el_sachin0)',
    '- The TikTok round that started it: https://www.tiktok.com/@suzupah/video/7706561958320868638', '');
  wr('llms-full.txt', L.join('\n'));
}

/* ---------- sitemap.xml ---------- */
{
  const alt = '\n    <xhtml:link rel="alternate" hreflang="en" href="' + SITE + 'how-to-play/"/>' +
    '\n    <xhtml:link rel="alternate" hreflang="ne" href="' + SITE + 'ne/"/>' +
    '\n    <xhtml:link rel="alternate" hreflang="x-default" href="' + SITE + 'how-to-play/"/>';
  const x = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...PAGES.map(p => `  <url>\n    <loc>${SITE}${p.url}</loc>\n    <lastmod>${gitDate(p.file)}</lastmod>${p.alt ? alt : ''}\n  </url>`), '</urlset>', ''].join('\n');
  wr('sitemap.xml', x);
}

console.log(`${NS} songs, ${NA} artists, ${items.length} words, ${lists.length} playlists, ${faqEn.length} + ${faqNe.length} questions`);
