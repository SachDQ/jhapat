/* The word bank (lib/words.txt) and the code that reads it (lib/words.js): the file's shape, every kind of word form, roman spellings,
   and the word-by-word timing. The sentences are invented; no lyrics. */
const fs = require('fs'), path = require('path');
const W = require('../lib/words.js'), text = fs.readFileSync(path.join(__dirname, '..', 'lib', 'words.txt'), 'utf8'), B = W.bank(text);
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

// the file
{ const rows = text.split('\n').filter(l => l.trim() && l[0] !== '#').map(l => l.split('|').map(x => x.trim())), seen = new Map(), twice = [];
  ok(rows.length > 2000 && rows.length === B.size, 'the word bank has over 2,000 words: ' + rows.length);
  ok(rows.every(c => c.length >= 3 && c.length <= 5 && c[0] && c[2]), 'each line is word | roman | meaning | emoji | kind: ' + rows.filter(c => c.length < 3 || c.length > 5 || !c[0] || !c[2]).map(c => c.join('|')).slice(0, 3));
  rows.forEach(c => c[0].split('/').forEach(w => { if (seen.has(w)) twice.push(w); seen.set(w, 1); }));
  ok(!twice.length, 'no spelling is in it twice: ' + twice.join(' '));
  ok(rows.every(c => c[0].split('/').every(w => !/\s/.test(w))), 'single words only, never a line of a song: ' + rows.filter(c => /\s/.test(c[0])).map(c => c[0]).join(', '));
  ok(rows.every(c => /^[a-z/ -]*$/.test(c[1])), 'roman spellings are plain letters: ' + rows.filter(c => !/^[a-z/ -]*$/.test(c[1])).map(c => c[1]).join(', '));
  ok(rows.every(c => !c[3] || !/[a-z\u0900-\u097f]/i.test(c[3])), 'the emoji column holds only emoji');
  ok(rows.filter(c => /^v\b/.test(c[4] || '')).every(c => c[0].split('/').every(w => w.endsWith('नु')) && /^to /.test(c[2].replace(/^\(.*?\)\s*/, ''))), 'every verb is in its -नु form and starts with to: ' + rows.filter(c => /^v\b/.test(c[4] || '') && !(c[0].split('/').every(w => w.endsWith('नु')) && /^to /.test(c[2]))).map(c => c[0]).join(', '));
  { const words = new Set(rows.flatMap(c => c[0].split('/'))), lost = rows.filter(c => /^=/.test(c[4] || '') && !words.has(c[4].slice(1).trim())); ok(!lost.length, 'every form points at a word that’s there: ' + lost.map(c => c[0]).join(' ')); }
  ok(rows.filter(c => c[3]).length / rows.length > 0.9, 'nine words in ten have an emoji: ' + rows.filter(c => c[3]).length); }

// one word, every way it's sung: [word, dictionary form, part of the English]
const is = (w, base, en, dev) => { const r = B.look(w, dev); return r && r.base === base && (r.mean + ' | ' + r.short).includes(en); };
const all = (name, list) => { const bad = list.filter(([w, b, e]) => !is(w, b, e)); ok(!bad.length, name + ': ' + (bad.length ? bad.map(([w]) => w + ' → ' + JSON.stringify((B.look(w) || {}).base) + ' ' + (B.look(w) || {}).mean).join('; ') : list.map(x => x[0]).join(' '))); };
all('nouns with endings', [['मनमा', 'मन', 'in heart'], ['आँखाले', 'आँखा', 'by eyes'], ['घरबाट', 'घर', 'from home'], ['फूलहरूको', 'फूल', 'of flowers'], ['साथीसँग', 'साथी', 'with friend'], ['मायालुलाई', 'मायालु', 'to sweetheart'], ['भोलिदेखि', 'भोलि', 'since tomorrow']]);
all('-ro, -raa, -ri and stress', [['राम्रा', 'राम्रो', 'good'], ['ठूली', 'ठुलो', 'big'], ['घरै', 'घर', 'home'], ['मायालुको', 'मायालु', 'of sweetheart']]);
all('verbs in the present', [['गर्छु', 'गर्नु', 'I do'], ['खान्छौ', 'खानु', 'you eat'], ['आउँछ', 'आउनु', 'comes'], ['रुन्छन्', 'रुनु', 'they cry'], ['सम्झन्छु', 'सम्झनु', 'I remember'], ['सम्झिन्छु', 'सम्झनु', 'I remember'], ['गर्दिन', 'गर्नु', 'I don’t do'], ['खाँदैन', 'खानु', 'doesn’t eat'], ['हेर्दै', 'हेर्नु', 'looking']]);
all('verbs in the past', [['गर्यो', 'गर्नु', 'did'], ['गर्‍यो', 'गर्नु', 'did'], ['गयो', 'जानु', 'went'], ['आएँ', 'आउनु', 'I came'], ['रोयो', 'रुनु', 'cried'], ['छोयो', 'छुनु', 'touched'], ['बिर्सेको', 'बिर्सनु', 'has forgotten'], ['फर्कियो', 'फर्किनु', 'came back'], ['आएन', 'आउनु', 'didn’t come'], ['आको', 'आउनु', 'has come']]);
all('asking, wishing, telling', [['गर', 'गर्नु', 'do!'], ['हेरन', 'हेर्नु', 'please look'], ['जाऊँ', 'जानु', 'let me go'], ['गरौं', 'गर्नु', 'let’s do'], ['बस्नुस्', 'बस्नु', 'please sit'], ['जाम्', 'जानु', 'let’s go'], ['देला', 'दिनु', 'will give']]);
all('forms with a meaning of their own', [['पर्छ', 'पर्नु', 'have to'], ['मलाई', 'म', 'me'], ['तिम्रै', 'तिम्रो', 'only yours'], ['सकिन्छ', 'सकिनु', 'can be done']]);
all('don’t', [['नजाऊ', 'जानु', 'don’t go!'], ['नबिर्स', 'बिर्सनु', 'don’t forget!'], ['नरोऊ', 'रुनु', 'don’t cry!'], ['नगरी', 'गर्नु', 'without doing']]);
all('two verbs in one', [['गरिदेऊ', 'गर्नु', 'do! (for someone)'], ['भन्देऊ', 'भन्नु', 'say! (for someone)'], ['हेरिरहन्छु', 'हेर्नु', 'I keep looking']]);
all('as people type it', [['आउछु', 'आउनु', 'I come'], ['गर्छन', 'गर्नु', 'they do'], ['साझ', 'साँझ', 'dusk'], ['दुख', 'दुःख', 'sorrow'], ['संझना', 'सम्झना', 'memory'], ['बिश्वास', 'विश्वास', 'trust']]);
all('in roman letters', [['timilai', 'तिमी', 'you'], ['garchu', 'गर्नु', 'I do'], ['garxu', 'गर्नु', 'I do'], ['gayo', 'जानु', 'went'], ['manma', 'मन', 'in heart'], ['aaunchha', 'आउनु', 'comes'], ['royera', 'रुनु', 'crying'], ['paani', 'पानी', 'water'], ['pani', 'पनि', 'also'], ['chhaina', 'छैन', 'is not'], ['bhulna', 'भुल्नु', 'to forget'], ['najau', 'जानु', 'don’t go!'], ['phool', 'फूल', 'flower'], ['ful', 'फूल', 'flower']]);
ok(B.look('मनमा,').base === 'मन' && B.look('“मनमा”').base === 'मन' && B.look('…') === null, 'commas and quotes round a word don’t matter');
ok(B.look('मनमा').ends[0].x === 'मा' && B.look('मनमा').emoji === '💭' && B.look('मनमा').roman === 'manma', 'a word with an ending shows the ending, its emoji and how it’s said');
ok(B.look('love', true) === null && B.look('zzqx') === null && B.look('ठ्याङठुङ') === null, 'English in a Nepali line, and words it doesn’t know, are left alone');
ok(W.roman('घर') === 'ghar' && W.roman('गरेर') === 'garera' && W.roman('छ') === 'chha' && W.roman('प्रेम') === 'prem' && /^kath/.test(W.roman('काठमाडौँ')), 'Devanagari in roman letters: ' + ['घर', 'गरेर', 'प्रेम', 'काठमाडौँ'].map(W.roman).join(' '));
{ const t0 = Date.now(); for (let i = 0; i < 5; i++) W.bank(text); ok((Date.now() - t0) / 5 < 400, 'the bank opens quickly: ' + Math.round((Date.now() - t0) / 5) + ' ms'); }

// timing
{ const L = [{ t: 10, x: 'यो चिठी आज लेख्छु' }, { t: 14, x: 'पानी पर्यो आज' }, { t: 18, x: '' }, { t: 26, x: 'पानी पर्यो आज' }, { t: 30, x: 'हावा चल्यो' }], T = W.timeline(L);
  ok(T.length === 5 && T[0].words.length === 4 && T[0].words[0].s === 10 && T[0].words.every((w, i, a) => w.e > w.s && (!i || w.s === a[i - 1].e)) && T[0].words[3].e <= 14, 'without taps each word gets its share of the line, in order, inside the line');
  ok(T[1].key === T[3].key && T[1].key !== T[0].key && !T[1].tapped, 'a repeated line has the same key');
  const tp = W.timeline(L, { [T[1].key]: [0.2, 0.9, 2] });
  ok(tp[1].tapped && tp[3].tapped && Math.abs(tp[3].words[1].s - 26.9) < 0.001 && !tp[0].tapped, 'a chorus tapped once times every repeat');
  ok(!W.timeline(L, { [T[1].key]: [0.2, 0.9] })[1].tapped, 'taps that don’t match the line’s words are ignored');
  ok(W.lineKey('पानी  पर्यो, आज') === T[1].key, 'the key ignores commas and spacing'); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
