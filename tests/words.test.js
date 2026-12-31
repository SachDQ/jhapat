/* The word bank (lib/words.txt) and the code that reads it (lib/words.js): the file's shape, every kind of word form, roman spellings,
   and the word-by-word timing. The sentences are invented; no lyrics. */
const fs = require('fs'), path = require('path');
const W = require('../lib/words.js'), text = fs.readFileSync(path.join(__dirname, '..', 'lib', 'words.txt'), 'utf8'), B = W.bank(text);
let fails = 0;
const isAbc = l => /^[a-z/-]+\s*=/.test(l); // jau = जाऊँ: how an ABC spelling is read
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

// the file
{ const rows = text.split('\n').filter(l => l.trim() && l[0] !== '#' && !isAbc(l)).map(l => l.split('|').map(x => x.trim())), seen = new Map(), twice = [];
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
all('as it’s said out loud', [['बसम्ला', 'बस्नु', 'let’s sit'], ['गर्छ्यौ', 'गर्नु', 'you do'], ['लाग्दछ', 'लाग्नु', 'feels'], ['बाँध्याछैन', 'बाँध्नु', 'hasn’t tied'], ['दिनैपर्यो', 'दिनु', 'had to give'], ['बुझ्नपर्छ', 'बुझ्नु', 'must understand'], ['पाउनेछैनौ', 'पाउनु', 'you won’t get'], ['देखौली', 'देख्नु', 'you will see'], ['बिर्सयौ', 'बिर्सनु', 'you forgot'], ['बुझदेऊ', 'बुझ्नु', 'understand!'], ['भइगयो', 'हुनु', 'became']]);
all('two readings of one ending', [['काटुला', 'काट्नु', 'I will cut'], ['पाउला', 'पाउनु', 'will get, might get']]);
all('in the middle of doing it, the long way and the short', [['गाइरहेछ', 'गाउनु', 'he/she/it is singing'], ['हेरिराछु', 'हेर्नु', 'I am looking'], ['खोजिराको', 'खोज्नु', 'been looking for'], ['गाइरैछ', 'गाउनु', 'is singing'], ['बसिरहेछौँ', 'बस्नु', 'we are sitting']]);
{ const right = [['भोको', 'hungry'], ['भोकैले', 'by hunger'], ['दिमाग', 'mind'], ['घण्टा', 'an hour'], ['रक्षा', 'protection'], ['नाकैमा', 'in nose'], ['nakaima', 'in nose'], ['बोलमा', 'in words'], ['बोल', 'speak!'], ['खोजमा', 'in a search'], ['खोज', 'look for!'], ['जूनमा', 'in moon'], ['जूनझैँ', 'like moon'],
    ['परानै', 'life'], ['सुनाउनै', 'to tell at all'], ['ना-ना', 'no (a sung'], ['ता-रा-रा', 'a sung sound'], ['सा-रे-सा', 'notes of the scale'], ['यहीँ', 'right here'], ['यही', 'this very one'], ['बाको', 'of dad'], ['वा', 'or'], ['बना', 'the woods'], ['जगा', 'wake'], ['रोकी', 'stopped'], ['रोको', 'cried'], ['केलाई', 'to what'], ['कसकी', 'whose']],
    bad = right.filter(([w, m]) => !(B.look(w) || { mean: '' }).mean.includes(m)); ok(!bad.length, 'an ending goes on a thing, not on a command or a tiny word, and sung sounds aren’t words: ' + (bad.map(([w]) => w + ' → ' + (B.look(w) || {}).mean).join('; ') || right.length + ' words')); }
{ const L = text.split('\n').filter(isAbc), seen = new Set(), bad = []; // ABC spellings that mean one certain word
  L.forEach(l => { const m = l.match(/^([a-z/-]+)\s*=\s*([^|]*?)\s*(?:\|\s*(.+))?$/); m[1].split('/').forEach(x => { const r = B.look(x, 0); if (seen.has(x) || (m[2] === '-' ? r : !r) || (!m[2] && !m[3])) bad.push(x); seen.add(x); }); });
  ok(L.length > 80 && !bad.length, 'every ABC spelling in the list points at a word that’s there, once: ' + seen.size + ' ' + bad.join(' '));
  const right = [['jau', 'let me go'], ['haru', 'more than one'], ['vanda', 'than'], ['navandai', 'before saying'], ['vari', 'full of'], ['yo', 'this'], ['bolney', 'will speak'], ['mailay', 'I (did it)'], ['tesaile', 'that'], ['yesto', 'like this'], ['gardeu', 'do! (for'],
      ['banaidiula', 'I will make'], ['herirachu', 'I am looking'], ['nachaunla', 'we will dance'], ['keto', 'boy'], ['muskanai', 'smile'], ['mayalai', 'to love'], ['aankhaahru', 'eyes'], ['jeevan', 'life'], ['k', 'what'], ['lagtheo', 'used to feel'], ['chhau', 'are']],
    off = right.filter(([w, m]) => !(B.look(w, 0) || { mean: '' }).mean.includes(m)), none = ['hmm', 'mmm', 'the', 'so', 'a'].filter(w => B.look(w, 0));
  ok(!off.length && !none.length, 'Nepali typed in ABC the way people type it (v for bh, ey for e, tes for tyas, two verbs in one), and humming or English isn’t a word: ' + off.map(([w]) => w + ' → ' + (B.look(w, 0) || {}).mean).concat(none).join('; '));
  ok(W.abc('yo man timro') === 0 && W.abc('the party is so good yo') === 2, 'yo is यो in a Nepali line, and doesn’t make it an English one'); ok(B.spell('jau') === 'जाऊँ' && B.look('kholi', 0).from.w === 'खोल्नु', 'and one of them typed in Sung differently? comes out in Nepali letters'); }
ok(B.look('गरिदेऊ').short === 'do!' && B.look('साथीचाहिँ').short === 'friend' && B.look('ना-ना').roman === 'na-na' && B.look('ता-रा-रा').from === null, 'under a word in a line there’s only the short of it: ' + ['गरिदेऊ', 'साथीचाहिँ'].map(w => B.look(w).short).join(', '));
all('more endings', [['मौरीसरि', 'मौरी', 'like honey bee'], ['तिमीबाहेक', 'तिमी', 'except you'], ['गर्नलाई', 'गर्नु', 'in order to do'], ['भाकैमा', 'भाका', 'in melody'], ['मतिरै', 'म', 'towards me'], ['झ्यालबाटै', 'झ्याल', 'right from window'], ['मसँग', 'म', 'with me'], ['शब्दहरू', 'शब्द', 'words']]);
{ const two = [['घामछाया', 'sunshine + shadow'], ['खोलैखोला', 'stream after stream'], ['सुरुरुरुरु', 'gliding along softly'], ['धेरै-धेरै', 'a lot']], bad = two.filter(([w, m]) => !(B.look(w) || { mean: '' }).mean.startsWith(m)); ok(!bad.length, 'two words said as one, a word said twice, and a drawn-out one: ' + bad.map(([w]) => w + ' is ' + (B.look(w) || {}).mean).join('; ')); }
{ const own = [['कुन्नि', 'who knows'], ['उसै', 'him, her'], ['कसै', 'someone'], ['जुनै', 'whichever'], ['कहीँ', 'somewhere'], ['जननी', 'mother'], ['गाजले', 'with kohl']], bad = own.filter(([w, m]) => !(B.look(w) || { mean: '' }).mean.startsWith(m)); ok(!bad.length, 'little words aren’t read as a call or another word with an ending: ' + bad.map(([w]) => w + ' is ' + (B.look(w) || {}).mean).join('; ')); }
ok(W.abc('मेरो मन') === 1 && W.abc('The weather is good today') === 2 && W.abc('mero man timi lai') === 0, 'a line is known to be in Nepali letters, in English, or Nepali in ABC');
ok(B.look('man', 0).base === 'मन' && !B.look('man', 2) && !B.look('that', 0) && !B.look('need', 0) && B.look('मन', 2).base === 'मन' && W.isEng('that') && !W.isEng('man'), 'so man is मन in a Nepali line and left alone in an English one, and that is always English');
ok(W.tokens('पानी,आज  घाम').join('|') === 'पानी,|आज|घाम', 'two words with only a comma between them are two words');
ok(B.look('मनमा,').base === 'मन' && B.look('“मनमा”').base === 'मन' && B.look('…') === null, 'commas and quotes round a word don’t matter');
ok(B.look('मनमा').ends[0].x === 'मा' && B.look('मनमा').emoji === '💭' && B.look('मनमा').roman === 'manma', 'a word with an ending shows the ending, its emoji and how it’s said');
ok(B.look('love', true) === null && B.look('zzqx') === null && B.look('ठ्याङठुङ') === null, 'English in a Nepali line, and words it doesn’t know, are left alone');
ok(W.roman('घर') === 'ghar' && W.roman('गरेर') === 'garera' && W.roman('छ') === 'chha' && W.roman('प्रेम') === 'prem' && /^kath/.test(W.roman('काठमाडौँ')), 'Devanagari in roman letters: ' + ['घर', 'गरेर', 'प्रेम', 'काठमाडौँ'].map(W.roman).join(' '));
{ const t0 = Date.now(); for (let i = 0; i < 5; i++) W.bank(text); ok((Date.now() - t0) / 5 < 400, 'the bank opens quickly: ' + Math.round((Date.now() - t0) / 5) + ' ms'); }

// a word is shown the way it's sung, not in its dictionary form
{ const roman = [['बिरानी', 'birani'], ['माईली', 'maili'], ['डाली', 'daali'], ['सानी', 'sani'], ['मेरी', 'meri'], ['राम्रा', 'raamra'], ['झरी', 'jhari'], ['झर्‍यो', 'jharyo'], ['लेकको', 'lekko'], ['ज्यानले', 'jyanle'], ['घरकाे', 'gharko'], ['रैछ', 'raichha'], ['राम्री-राम्री', 'ramri-ramri'], ['भुईँतिर', 'bhuintira']];
  const bad = roman.filter(([w, r]) => { const x = B.look(w), a = x ? x.roman : W.roman(w); return a.replace(/aa/g, 'a') !== r.replace(/aa/g, 'a'); }); ok(!bad.length, 'roman letters follow the word that’s sung: ' + bad.map(([w, r]) => w + ' should be ' + r + ', is ' + (B.look(w) || {}).roman).join('; '));
  const rows = text.split('\n').filter(l => l.trim() && l[0] !== '#' && !isAbc(l)).map(l => l.split('|').map(x => x.trim())), ends = []; rows.forEach(c => c[0].split('/').forEach(w => { const x = B.look(w); if (/[ीि]$/.test(w) && x && /o$/.test(x.roman)) ends.push(w); if (/ो$/.test(w) && x && /i$/.test(x.roman)) ends.push(w); }));
  ok(!ends.length, 'no word in the bank ending in ी is shown ending in o, or the other way round: ' + ends.join(' ')); }
{ const f = w => { const x = B.look(w).from; return x ? x.w : null; };
  ok(f('बिरानी') === 'बिरानो' && f('गयो') === 'जानु' && f('मनमा') === 'मन' && f('मलाई') === 'म', 'and the dictionary word it comes from is named under it');
  ok(f('घर') === null && f('डाली') === null && f('डालीमा') === 'डाली', 'but not for the word itself, nor for another word that only means the same'); }
{ const who = (w, p) => { const x = B.forms(w).find(o => o.who === p); return x ? x.w.replace(/\u200d/g, '') : ''; }, on = w => (B.forms(w).find(o => o.on) || {}).who;
  ok(who('झर्‍यो', 'she') === 'झरी' && who('झर्‍यो', 'they') === 'झरे' && who('झरे', 'he, it') === 'झर्यो' && on('झर्‍यो') === 'he, it', 'a verb’s other forms: he, she, they…');
  ok(who('गयो', 'she') === 'गई' && who('थियो', 'they') === 'थिए' && who('गर्छ', 'she') === 'गर्छे' && who('गर्छ', 'I') === 'गर्छु' && who('आएको', 'she') === 'आएकी' && who('गर्थ्यो', 'they') === 'गर्थे', 'in the past, the present, and has done: ' + [who('गयो', 'she'), who('थियो', 'they'), who('गर्छ', 'she')]);
  ok(who('राम्री', 'he, it') === 'राम्रो' && on('राम्री') === 'she' && who('मेरो', 'they, many') === 'मेरा', 'and a describing word’s'); ok(!B.forms('घर').length && !B.forms('ठ्याङठुङ').length && !B.forms('love').length, 'a word that doesn’t change has none');
  ok(B.forms('राम्रो').map(o => o.roman).join(' ') === 'ramro ramri ramra ramrai', 'spelt alike in ABC: ' + B.forms('राम्रो').map(o => o.roman).join(' '));
  ok(B.look('झरी').mean === 'steady rain' && B.as('झरी', 'झर्नु').mean === 'she fell' && B.as('jhari', 'झर्नु').short === 'she fell' && B.as('घर', 'झर्नु') === null && B.forms('jhari', 'झर्नु').find(o => o.on).who === 'she', 'a form put in place of another keeps its word: झरी for झर्यो is she fell, not the rain');
  const abc = w => (B.forms(w).find(o => o.who === 'she') || {}).roman; ok(abc('jharyo') === 'jhari' && abc('kaatyo') === 'kaati' && abc('ramro') === 'ramri' && !B.forms('ghar').length, 'and so do words in ABC: ' + [abc('jharyo'), abc('kaatyo'), abc('ramro')].join(' ')); }

{ const bad = [['ramri', 'राम्री'], ['jhari', 'झरी'], ['jharyo', 'झर्यो'], ['birani', 'बिरानी'], ['maya', 'माया'], ['garchhu', 'गर्छु'], ['jharin', 'झरिन्'], ['garchhan', 'गर्छन्'], ['man', 'मन'], ['tintin', 'तिन्तिन']].filter(([a, b]) => W.fold(B.spell(a)) !== W.fold(b)); ok(!bad.length && B.spell('') === '', 'a word typed in ABC is written in Nepali: ' + bad.map(([a]) => a + ' → ' + B.spell(a)).join(' ')); }

{ const f = W.fill([0, null, null, 2], ['मन', 'पानी', 'मन', 'पानी']), g = W.fill([null, 1, 2, null], ['मन', 'मन', 'मन', 'मन']), h = W.fill([0.4, null], ['मन', 'मन']);
  ok(f[0] === 0 && f[3] === 2 && f[1] > 0.3 && f[2] > f[1] + 0.6 && f[2] < 2, 'words missed between two taps are placed by their syllables: ' + f.join(' '));
  ok(g.join(' ') === '0 1 2 3' && h[1] > 0.5 && W.fill([null, null], ['मन', 'मन']) === null, 'and the ones before and after at the same pace: ' + g.join(' ')); }

// the lines to study: no repeats
{ const T = W.timeline([{ t: 1, x: 'यो चिठी आज लेख्छु' }, { t: 5, x: 'पानी पर्यो आज' }, { t: 9, x: 'हे पानी पर्यो आज नि' }, { t: 13, x: 'पानी पर्यो, आज' }, { t: 17, x: 'यो चिठी आज लेख्छु पानी पर्यो आज' }, { t: 24, x: '' }, { t: 30, x: 'हो हो' }]), U = W.unique(T);
  ok(U.length === 3 && U.map(u => u.times).join() === '2,4,1' && U[1].i === 1, 'a line comes once, however often it’s sung, also with a हे in front or run together with another: ' + U.map(u => u.x + ' ×' + u.times).join(' | '));
  ok(T[2].words.map(o => (o.to ? o.to.join('.') : '-')).join(' ') === '- 1.0 1.1 1.2 -' && T[4].words.map(o => o.to.join('.')).join(' ') === '0.0 0.1 0.2 0.3 1.0 1.1 1.2' && T[3].words[2].to.join('.') === '1.2', 'and every sung word knows its place in that list');
  const T2 = W.timeline([{ t: 1, x: 'पानी पर्यो आज' }, { t: 5, x: 'हे पानी पर्यो आज' }, { t: 9, x: 'घाम लाग्यो' }], { [T[1].key]: [0.1, 1.1, 1.4] }); W.unique(T2); const w2 = T2[1].words;
  ok(T2[1].tapped === 'copy' && Math.abs((w2[2].s - w2[1].s) - 1) < 0.02 && Math.abs((w2[3].s - w2[2].s) - 0.3) < 0.02 && w2[0].e <= w2[1].s + 0.001, 'which also borrows its tapped timing'); }

// timing
{ const L = [{ t: 10, x: 'यो चिठी आज लेख्छु' }, { t: 14, x: 'पानी पर्यो आज' }, { t: 18, x: '' }, { t: 26, x: 'पानी पर्यो आज' }, { t: 30, x: 'हावा चल्यो' }], T = W.timeline(L);
  ok(T.length === 5 && T[0].words.length === 4 && T[0].words[0].s === 10 && T[0].words.every((w, i, a) => w.e > w.s && (!i || w.s === a[i - 1].e)) && T[0].words[3].e <= 14, 'without taps each word gets its share of the line, in order, inside the line');
  ok(T[1].key === T[3].key && T[1].key !== T[0].key && !T[1].tapped, 'a repeated line has the same key');
  const tp = W.timeline(L, { [T[1].key]: [0.2, 0.9, 2] });
  ok(tp[1].tapped && tp[3].tapped && Math.abs(tp[3].words[1].s - 26.9) < 0.001 && !tp[0].tapped, 'a chorus tapped once times every repeat');
  ok(tp[1].tapped === 'own' && tp[3].tapped === 'copy', 'and it’s known which one was tapped');
  const again = W.timeline(L, { [T[1].key]: [0.2, 0.9, 2], [T[1].key + '@1']: [0.5, 1.5, 3] }); ok(again[1].words[1].s === 14.9 && again[3].words[1].s === 27.5 && again[3].tapped === 'own', 'a repeat tapped on its own keeps its own timing');
  ok(!W.timeline(L, { [T[1].key]: [0.2, 0.9] })[1].tapped, 'taps that don’t match the line’s words are ignored');
  ok(W.lineKey('पानी  पर्यो, आज') === T[1].key, 'the key ignores commas and spacing');
  const fx = W.timeline(L, {}, { [T[1].key]: { 1: 'परी' } }); ok(fx[1].words[1].w === 'परी' && fx[1].words[1].was === 'पर्यो' && fx[1].x === 'पानी परी आज' && fx[3].words[1].w === 'परी' && fx[1].key === T[1].key, 'a word put right is right in every repeat, and the line keeps its key'); }
{ // the same five lines three times: as they were, a tenth slower, and with a pause after line 2 and no room after line 4
  const X = ['यो चिठी आज लेख्छु', 'पानी पर्यो आज', 'आकाशमा बादल छ', 'हावा चल्यो नि', 'घाम लाग्यो आज'], L = []; let t = 0; const put = gaps => X.forEach((x, i) => { L.push({ t: Math.round(t * 1000) / 1000, x }); t += gaps[i]; });
  put([4, 4, 4, 4, 4]); put([4.6, 4.6, 4.6, 4.6, 4.6]); put([4, 9, 4, 2, 4]); L.push({ t, x: '' }); const k = i => W.lineKey(X[i]), T = W.timeline(L, { [k(1)]: [0, 1, 3], [k(3)]: [0, 1, 3] }), rel = i => T[i].words.map(o => Math.round((o.s - T[i].t) * 100) / 100).join();
  ok(rel(1) === '0,1,3' && rel(6) === '0,1.15,3.45', 'where a whole part is sung slower, the copied timing stretches with it: ' + rel(6)); ok(rel(11) === '0,1,3' && T[11].words[2].e < T[11].t + 5.6, 'a longer pause after one line isn’t slower singing: ' + rel(11));
  ok(T[13].words[2].s < T[14].t - 0.2 && Math.abs((T[13].words[1].s - T[13].t) / (T[13].words[2].s - T[13].t) - 1 / 3) < 0.02, 'where the next line comes sooner, the words move closer together in the same proportions: ' + rel(13)); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
