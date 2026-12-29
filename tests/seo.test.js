/* What search engines and AI assistants read (v57): robots.txt, llms.txt, the sitemap, every public page's title, description,
   canonical and structured data, the FAQ data matching the questions on each guide, the English and Nepali guides pointing at each
   other, the song list agreeing with itself, and every link between the pages leading somewhere. No network: files only. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://jhapat.live/';
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fileOf = url => { // https://jhapat.live/x/ → x/index.html
  const p = url.replace(SITE, '').replace(/[#?].*$/, '');
  return p === '' ? 'index.html' : p.endsWith('/') ? p + 'index.html' : p;
};
const exists = f => fs.existsSync(path.join(ROOT, f));
const PUBLIC = ['', 'how-to-play/', 'ne/', 'songs/', 'tips/', 'press/'];
const doc = url => new JSDOM(rd(fileOf(SITE + url))).window.document;

// robots.txt
{ const r = rd('robots.txt');
  ok(/User-agent: \*\s*\nAllow: \//.test(r) && !/^Disallow: \/\s*$/m.test(r), 'robots.txt lets every crawler in and blocks nothing');
  ok(['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'bingbot'].every(b => r.includes('User-agent: ' + b)),
    'and names the AI assistants and AI search crawlers so they know they’re welcome');
  ok(r.includes('Sitemap: https://jhapat.live/sitemap.xml') && r.includes('https://jhapat.live/llms.txt'), 'it points at the sitemap and llms.txt'); }

// llms.txt and llms-full.txt
{ const l = rd('llms.txt'), links = [...l.matchAll(/\]\((https:\/\/jhapat\.live\/[^)]*)\)/g)].map(m => m[1]);
  ok(/^# Jhapat/.test(l) && /^> .*free Nepali party game/m.test(l), 'llms.txt starts with the name and a one-paragraph summary');
  ok(/not Jhyap/.test(l), 'it tells AI assistants Jhapat isn’t Jhyap, the card game they mix it up with');
  ok(links.length >= 7 && links.every(u => exists(fileOf(u))), 'every link in it leads to a page on the site: ' + links.filter(u => !exists(fileOf(u))).join(' '));
  const full = rd('llms-full.txt'), songs = doc('songs/').querySelectorAll('.songlist li').length;
  const listed = (full.split('## Every song')[1] || '').split('\n## ')[0].split('\n').filter(x => x.startsWith('- ')).length;
  ok(listed > 1000 && listed === songs, 'llms-full.txt lists the same songs as the song page: ' + listed + ' and ' + songs);
  ok(/## The words[\s\S]*Paani \(पानी\)[\s\S]*\[starts on\]/.test(full) && /## Questions and answers/.test(full) && /## नेपालीमा/.test(full), 'and every word with its prop, the questions, and the Nepali questions'); }

// the sitemap
{ const x = rd('sitemap.xml'), urls = [...x.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => m[1]);
  const locs = urls.map(u => u.match(/<loc>(.*?)<\/loc>/)[1]);
  ok(PUBLIC.every(p => locs.includes(SITE + p)) && locs.length === PUBLIC.length, 'the sitemap lists every public page once: ' + locs.join(' '));
  ok(urls.every(u => /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(u)) && locs.every(u => exists(fileOf(u))), 'each with the day it last changed, and each page exists');
  ok(!locs.some(u => /studio|\/r\/|404/.test(u)), 'the studio, the remote and the 404 page stay out');
  const pair = u => urls.find(x => x.includes('<loc>' + SITE + u + '</loc>'));
  ok(['how-to-play/', 'ne/'].every(u => pair(u).includes('hreflang="en" href="' + SITE + 'how-to-play/"') && pair(u).includes('hreflang="ne" href="' + SITE + 'ne/"') && pair(u).includes('hreflang="x-default"')),
    'the English and Nepali guides are paired in the sitemap'); }

// every public page
for (const p of PUBLIC) {
  const d = doc(p), desc = d.querySelector('meta[name="description"]'), can = d.querySelector('link[rel="canonical"]');
  const lds = [...d.querySelectorAll('script[type="application/ld+json"]')].map(s => { try { return JSON.parse(s.textContent); } catch (e) { return null; } });
  ok(d.title.length > 10 && d.title.length < 80 && desc && desc.content.length >= 70 && desc.content.length <= 260 && can && can.href === SITE + p &&
    d.querySelector('meta[property="og:title"]') && d.querySelector('meta[property="og:image"]') && d.documentElement.lang,
    '/' + p + ' has a title, a description, its canonical address, link-preview tags and a language: ' + d.title);
  ok(!lds.includes(null) && lds.length > 0 && lds.every(x => x['@context'] === 'https://schema.org'), '/' + p + '’s structured data parses');
}

// the guides: hreflang both ways, FAQ data matching the questions shown, Nepali in Nepali
{ const en = doc('how-to-play/'), ne = doc('ne/');
  const alts = d => Object.fromEntries([...d.querySelectorAll('link[rel="alternate"][hreflang]')].map(l => [l.getAttribute('hreflang'), l.href]));
  const want = { en: SITE + 'how-to-play/', ne: SITE + 'ne/', 'x-default': SITE + 'how-to-play/' };
  ok(JSON.stringify(alts(en)) === JSON.stringify(want) && JSON.stringify(alts(ne)) === JSON.stringify(want), 'the English and Nepali guides point at each other (hreflang)');
  for (const [d, lang] of [[en, 'en'], [ne, 'ne']]) {
    const shown = [...d.querySelectorAll('#faq details summary')].map(s => s.textContent.trim());
    const faq = [...d.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).find(x => x['@type'] === 'FAQPage');
    ok(faq && faq.inLanguage === lang && shown.length >= 10 && JSON.stringify(faq.mainEntity.map(q => q.name)) === JSON.stringify(shown) &&
      faq.mainEntity.every(q => q.acceptedAnswer.text.length > 30), `the ${lang} guide’s FAQ data asks exactly the ${shown.length} questions it shows (npm run seo rebuilds it)`);
    const howto = [...d.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).flatMap(x => x['@graph'] || [x]).find(x => x['@type'] === 'HowTo');
    ok(howto && howto.step.length === d.querySelectorAll('.steps li').length, `and its HowTo has the same ${howto && howto.step.length} steps as the page`);
  }
  const faqText = [...ne.querySelectorAll('#faq')].map(x => x.textContent).join('');
  ok(ne.documentElement.lang === 'ne' && (faqText.match(/[\u0900-\u097f]/g) || []).length > faqText.length * 0.5, 'the Nepali guide is written in Nepali');
  ok([...en.querySelectorAll('#faq summary')].some(s => /Jhyap|Dhumbal/.test(s.textContent)) && [...ne.querySelectorAll('#faq summary')].some(s => /झ्याप/.test(s.textContent)),
    'both guides answer whether Jhapat is Jhyap (Dhumbal)'); }

// the song page agrees with itself, and playlist links name real playlists
{ const d = doc('songs/'), n = d.querySelectorAll('.songlist li').length, fmt = n.toLocaleString('en-US');
  ok(n > 1000 && d.title.includes(fmt) && d.querySelector('.lede').textContent.includes(fmt) && d.querySelector('#all summary').textContent.includes(fmt), 'the song page’s counts match its list: ' + fmt);
  const lists = JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent)['@graph'].find(x => x['@type'] === 'ItemList').itemListElement.map(x => x.item.url.split('#pl=')[1]);
  const linked = ['how-to-play/', 'ne/', 'songs/'].flatMap(p => [...doc(p).querySelectorAll('a[href*="#pl="]')].map(a => a.getAttribute('href').split('#pl=')[1]));
  ok(lists.length >= 5 && linked.length >= 10 && linked.every(id => lists.includes(id)), 'every #pl= link on the guides and the song page opens a playlist the catalog has: ' + linked.filter(id => !lists.includes(id)).join(' '));
  ok([...d.querySelectorAll('.songlist li')].every(li => li.children.length === 2 && li.querySelector('b') && li.querySelector('span') && li.textContent.length < 200), 'each song is a title and an artist, nothing more'); }

// links between the pages lead somewhere
{ const bad = [];
  for (const p of PUBLIC) {
    const d = doc(p);
    d.querySelectorAll('a[href]').forEach(a => {
      const h = a.getAttribute('href'); if (/^(https?:|mailto:|#)/.test(h)) return;
      const f = path.normalize(path.join(path.dirname(fileOf(SITE + p)), h.replace(/[#?].*$/, '') || '.'));
      const target = h.replace(/[#?].*$/, '') === '' ? fileOf(SITE + p) : (f.endsWith(path.sep) || !path.extname(f) ? path.join(f, 'index.html') : f);
      if (!exists(target)) bad.push('/' + p + ' → ' + h);
    });
  }
  ok(!bad.length, 'every link between the pages leads to a page: ' + bad.join(', '));
  const home = doc('');
  ok(['how-to-play/', 'songs/', 'ne/', 'tips/', 'press/'].every(h => home.querySelector('.foot a[href="' + h + '"]')), 'the home page’s footer links every guide'); }

// IndexNow: the key file sits at the root and holds its own name
{ const keys = fs.readdirSync(ROOT).filter(f => /^[0-9a-f]{32}\.txt$/.test(f));
  ok(keys.length === 1 && rd(keys[0]).trim() === keys[0].replace('.txt', ''), 'the IndexNow key file is at the root and holds its key'); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
