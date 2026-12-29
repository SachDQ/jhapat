/* Jhapat words: what a word in a Nepali song means.
   words.txt holds the dictionary forms; this file works out everything that's sung: मनमा is मन (heart) + मा (in), राम्री is राम्रो,
   and गर्छु, गर्यो, गरेको, गरिदेऊ and नगर are all गर्नु (to do), each with its own English. Lyrics come in Devanagari or in roman letters
   and in every spelling, so words are compared as they sound (short and long i and u, श ष स, व ब, nasals, sangha/sanga).
   Used by the study page and the karaoke page, and by the tests in Node. No lyrics in here, only words. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.JWords = make();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* ---------- comparing words ---------- */
const DEV = /[\u0900-\u097f]/;
const norm = s => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/[\u200b-\u200f\ufeff]/g, '')
  .replace(/\u0931/g, '\u0930').replace(/\u0929/g, '\u0928').replace(/\u0934/g, '\u0933').replace(/\u093c/g, '')          // no nukta (गर्‍यो typed with ऱ too)
  .replace(/\u093e\u0947/g, '\u094b').replace(/\u093e\u0948/g, '\u094c').replace(/\u0905\u094b/g, '\u0913').replace(/\u0905\u094c/g, '\u0914').replace(/\u0905\u093e/g, '\u0906')
  .replace(/\u0901/g, '\u0902').replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
/* as it sounds: ी = ि, ू = ु, श ष = स, व = ब, ण = न, a nasal before a consonant = ं, ये = ए (गये, गए) */
const fold = s => norm(s).replace(/ी/g, 'ि').replace(/ू/g, 'ु').replace(/ई/g, 'इ').replace(/ऊ/g, 'उ').replace(/ज्ञ/g, 'ग्य').replace(/ऋ/g, 'रि').replace(/ृ/g, '्रि')
  .replace(/[शष]/g, 'स').replace(/व/g, 'ब').replace(/ण/g, 'न').replace(/[ङञनम]्(?=[क-म])/g, 'ं').replace(/(^|[^्])य([िे])/g, (m, a, v) => a + (v === 'ि' ? 'इ' : 'ए'));
const loose = f => f.replace(/ं/g, '').replace(/्$/, ''); // last try: no nasals, and a dropped halant (छन for छन्)
const tokens = text => String(text == null ? '' : text).split(/\s+/).filter(Boolean);
const isDev = s => DEV.test(s);
const bare = s => String(s == null ? '' : s).replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''); // a word without the commas and quotes round it

/* ---------- Devanagari to roman letters, the way people type it ---------- */
const C = { क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'w', श: 'sh', ष: 'sh', स: 's', ह: 'h' };
const IV = { अ: 'a', आ: 'A', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au' };
const MV = { 'ा': 'A', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au' };
function roman1(word) {
  const w = String(word).normalize('NFC').replace(/[\u200b-\u200f\ufeff\u093c]/g, '').replace(/\u0931/g, '\u0930').replace(/\u0929/g, '\u0928').replace(/ज्ञ/g, 'ग्य');
  const u = []; // syllables: { c: consonants, v: vowel, own: written out }
  let open = null, joined = false;
  for (let i = 0; i < w.length; i++) {
    const ch = w[i], nx = w[i + 1] || '';
    if (C[ch]) {
      if (open && open.wait) { open.c += C[ch]; open.wait = false; joined = true; } else { open = { c: C[ch], v: 'a', own: false }; u.push(open); joined = false; }
      open.joined = joined;
    } else if (ch === '्') { if (open) { open.wait = true; if (!C[nx]) { open.v = ''; open.own = true; open.wait = false; open = null; } } }
    else if (MV[ch]) { if (open) { open.v = MV[ch]; open.own = true; } }
    else if (IV[ch]) { open = { c: '', v: IV[ch], own: true }; u.push(open); }
    else if (ch === 'ं' || ch === 'ँ') {
      const stop = /[क-म]/.test(nx) && nx !== '', n = ch === 'ं' ? (/[प-म]/.test(nx) ? 'm' : 'n') : (stop && !/[न-म]/.test(nx) ? 'n' : '');
      if (u.length) { u[u.length - 1].v += n; u[u.length - 1].own = u[u.length - 1].own || !!n; }
    } else if (ch === 'ः') continue;
    else { u.push({ c: ch, v: '', own: true }); open = null; }
  }
  const last = u[u.length - 1], syl = u.filter(x => x.v).length;
  if (last && !last.own && last.v === 'a' && syl > 1 && !last.joined && last.c !== 'y' && last.c !== 'h' && !(syl > 2 && /(ै|े|ए)[नर]$/.test(w))) last.v = ''; // घर is ghar, not ghara (but गरेर is garera)
  const longs = u.filter(x => /^A/.test(x.v)).length;
  u.forEach((x, i) => { x.v = x.v.replace('A', i === 0 && syl <= 2 && !(longs > 1 && syl === 2 && i === u.length - 1) && u.length > 1 ? 'aa' : 'a'); });
  return u.map(x => x.c + x.v).join('');
}
const roman = text => String(text == null ? '' : text).replace(/[\u0900-\u0963\u0970-\u097f\u200c\u200d]+/g, roman1).replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d)).replace(/[।॥]/g, '.');

/* roman spellings compared as they sound: aa = a, ee = i, x and chh = ch, ph = f, w = v = b, sh = s, royera = roera */
const rraw = s => norm(s).replace(/[^a-z]/g, '');
const rkey = s => norm(s).replace(/[^a-z]/g, '').replace(/x/g, 'ch').replace(/chh/g, 'ch').replace(/ph/g, 'f').replace(/sh/g, 's').replace(/[wv]/g, 'b').replace(/z/g, 'j').replace(/ck|q/g, 'k')
  .replace(/([aeiou])y(?=[ei])/g, '$1').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ou/g, 'au').replace(/ei/g, 'ai').replace(/([aeiou])\1+/g, '$1');
const rloose = k => k.replace(/([a-z])\1+/g, '$1').replace(/([kgcjtdb])h/g, '$1').replace(/iy/g, 'y').replace(/n(?=[kgcjtdsh])/g, '').replace(/([^aeiou])a$/, '$1'); // and without doubled letters, breathiness, nasals and a last short a

/* ---------- English for each verb form ---------- */
const IRR = ('be was been|have had had|do did done|go went gone|come came come|become became become|give gave given|take took taken|get got got|make made made|say said said|tell told told|speak spoke spoken|' +
  'see saw seen|hear heard heard|think thought thought|know knew known|understand understood understood|feel felt felt|find found found|lose lost lost|win won won|leave left left|let let let|meet met met|keep kept kept|' +
  'hold held held|catch caught caught|bring brought brought|buy bought bought|sell sold sold|pay paid paid|send sent sent|break broke broken|tear tore torn|wear wore worn|fall fell fallen|grow grew grown|blow blew blown|' +
  'throw threw thrown|draw drew drawn|fly flew flown|begin began begun|drink drank drunk|sing sang sung|swim swam swum|ring rang rung|sink sank sunk|run ran run|sit sat sat|sleep slept slept|sweep swept swept|eat ate eaten|' +
  'bite bit bitten|hide hid hidden|ride rode ridden|write wrote written|drive drove driven|choose chose chosen|freeze froze frozen|steal stole stolen|wake woke woken|forget forgot forgotten|put put put|cut cut cut|hit hit hit|' +
  'hurt hurt hurt|shut shut shut|burst burst burst|spend spent spent|stand stood stood|teach taught taught|light lit lit|lead led led|read read read|stick stuck stuck|swing swung swung|hang hung hung|dig dug dug|shake shook shaken|' +
  'weave wove woven|lie lied lied|feed fed fed|bend bent bent').split('|').reduce((o, x) => { const [v, d, n] = x.split(' '); o[v] = [d, n]; return o; }, {});
const DOUBLE = /^(stop|beg|hug|grab|drop|plan|wrap|slip|rob|trap|step|snap|jog|chat|tap|pat|hum|flap|blot|sob|dip|stab|slam|fit|set|sit|run|cut|put|hit|shut|get|let|win|dig|swim|begin|forget)$/;
function eng(mean) { // "to do; to make" → { v: 'do', s: 'does', d: 'did', n: 'done', g: 'doing' }, inflecting the first word of the first meaning
  const m = String(mean).replace(/\(.*?\)/g, '').split(/[;,]/)[0].replace(/^\s*to\s+/, '').trim(), [v, ...rest] = m.split(' '), r = rest.length ? ' ' + rest.join(' ') : '';
  const irr = IRR[v], dbl = DOUBLE.test(v) ? v.slice(-1) : '';
  const s = v === 'be' ? 'is' : v === 'have' ? 'has' : /(s|sh|ch|x|z|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's';
  const reg = /e$/.test(v) ? v + 'd' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ied' : v + dbl + 'ed';
  const g = v === 'be' ? 'being' : v === 'lie' || v === 'die' || v === 'tie' ? v.slice(0, -2) + 'ying' : /[^eo]e$/.test(v) ? v.slice(0, -1) + 'ing' : v + dbl + 'ing';
  return { v: v + r, s: s + r, d: (irr ? irr[0] : reg) + r, n: (irr ? irr[1] : reg) + r, g: g + r };
}
const say = (t, e) => t.replace(/\{(\w)\}/g, (m, k) => e[k] || '').replace(/\bI be\b/g, 'I am').replace(/\b(you|we|they) be\b/g, '$1 are').replace(/\b(you|we|they) was\b/g, '$1 were')
  .replace(/\bI don’t be\b/g, 'I am not').replace(/\b(you|we|they) don’t be\b/g, '$1 are not').replace(/\bdoesn’t be\b/g, 'isn’t').replace(/\bdidn’t be\b/g, 'wasn’t');

/* ---------- verb endings ----------
   [Nepali, roman, English, English when it starts with न (don't)]. The stem comes in up to four shapes:
   P before छ, द, थ (गर्, खां, आउं), I before न (गर्, खा, आउ), Q in the past (गर, खा, आ, ग, भ) and F in the future (गर, जा, दे, हो). */
const PRES = [['छु', 'chhu', 'I {v}'], ['छौ', 'chhau', 'you {v}'], ['छौं', 'chhau', 'we {v}'], ['छस्', 'chhas', 'you {v}'], ['छेस्', 'chhes', 'you {v}'], ['छ', 'chha', 'he/she/it {s}'], ['छे', 'chhe', 'she {s}'],
  ['छिन्', 'chhin', 'she {s}'], ['छन्', 'chhan', 'they {v}'], ['दिन', 'dina', 'I don’t {v}'], ['दिनं', 'dina', 'I don’t {v}'], ['दैन', 'daina', 'he/she/it doesn’t {v}'], ['दैनस्', 'dainas', 'you don’t {v}'],
  ['दैनौ', 'dainau', 'you don’t {v}'], ['दिनौ', 'dinau', 'you don’t {v}'], ['दैनौं', 'dainau', 'we don’t {v}'], ['दैनन्', 'dainan', 'they don’t {v}'], ['दिनन्', 'dinan', 'she doesn’t {v}'],
  ['दा', 'da', 'while {g}', 'while not {g}'], ['दाखेरि', 'dakheri', 'while {g}'], ['दै', 'dai', '{g}', 'before {g}'], ['दैछु', 'daichhu', 'I am {g}'], ['दैछौ', 'daichhau', 'you are {g}'], ['दैछ', 'daichha', 'he/she/it is {g}'],
  ['दैछिन्', 'daichhin', 'she is {g}'], ['दैछन्', 'daichhan', 'they are {g}'], ['दैछौं', 'daichhau', 'we are {g}'], ['दैथें', 'daithe', 'I was {g}'], ['दैथ्यो', 'daithyo', 'was {g}'], ['दैथे', 'daithe', 'they were {g}'],
  ['दो', 'do', '{g}', 'not {g}'], ['थें', 'the', 'I used to {v}, I would {v}'], ['थ्यो', 'thyo', 'used to {v}, would {v}'], ['थे', 'the', 'they used to {v}, would {v}'], ['थिन्', 'thin', 'she used to {v}'], ['थ्यौ', 'thyau', 'you used to {v}'],
  ['थ्यौं', 'thyau', 'we used to {v}'], ['थिस्', 'this', 'you used to {v}'], ['दैनथ्यो', 'dainathyo', 'didn’t use to {v}'], ['दैनथें', 'dainathe', 'I didn’t use to {v}'], ['दिनथें', 'dinathe', 'I didn’t use to {v}']];
const SHORTNO = [['न्न', 'nna', 'won’t {v}, don’t {v}'], ['न्नौ', 'nnau', 'you won’t {v}'], ['न्नौं', 'nnau', 'we won’t {v}'], ['न्नन्', 'nnan', 'they won’t {v}']];
const INF = [['नु', 'nu', 'to {v}', 'not to {v}'], ['न', 'na', 'to {v}', 'not to {v}'], ['ने', 'ne', 'will {v}; one who {s}', 'won’t {v}; one who doesn’t {v}'], ['नि', 'ni', 'to {v}; one who {s}', 'won’t {v}'], ['ना', 'na', '{g}', 'not {g}'],
  ['नेछु', 'nechhu', 'I will {v}'], ['नेछौ', 'nechhau', 'you will {v}'], ['नेछ', 'nechha', 'he/she/it will {v}'], ['नेछिन्', 'nechhin', 'she will {v}'], ['नेछन्', 'nechhan', 'they will {v}'], ['नेछौं', 'nechhau', 'we will {v}'],
  ['नुपर्छ', 'nuparchha', 'must {v}', 'must not {v}'], ['नुपर्ने', 'nuparne', 'should have {n}, that must be {n}'], ['नुपर्यो', 'nuparyo', 'had to {v}'], ['नुपर्ला', 'nuparla', 'may have to {v}'], ['नुपर्दैन', 'nupardaina', 'don’t have to {v}'], ['नुपर्थ्यो', 'nuparthyo', 'should have {n}'],
  ['नुहोस्', 'nuhos', 'please {v}', 'please don’t {v}'], ['नुस्', 'nus', 'please {v}', 'please don’t {v}'], ['नोस्', 'nos', 'please {v}', 'please don’t {v}'], ['नुहोला', 'nuhola', 'please {v}', 'please don’t {v}'], ['नुहुन्छ', 'nuhunchha', '(politely) {s}'],
  ['नुहुन्न', 'nuhunna', '(politely) doesn’t {v}'], ['नुभयो', 'nubhayo', '(politely) {d}'], ['नुभएको', 'nubhaeko', '(politely) has {n}'], ['नुहुने', 'nuhune', '(politely) will {v}'], ['नुहुन्थ्यो', 'nuhunthyo', '(politely) used to {v}']];
const PAST = [ // [after a consonant, after a vowel, roman, English, with न]
  ['्यो', 'यो', 'yo', 'he/she/it {d}'], ['्यौ', 'यौ', 'yau', 'you {d}'], ['्यौं', 'यौं', 'yau', 'we {d}'], ['ें', 'एं', 'e', 'I {d}'], ['े', 'ए', 'e', 'they {d}; if (you) {v}', 'if not {g}'], ['ि', 'इ', 'i', 'having {n}; she {d}', 'without {g}'],
  ['िकन', 'इकन', 'ikana', 'having {n}', 'without {g}'], ['िन्', 'इन्', 'in', 'she {d}'], ['िस्', 'इस्', 'is', 'you {d}'], ['ेस्', 'एस्', 'es', '{v}!', 'don’t {v}!'], ['ेको', 'एको', 'eko', 'has {n}, that {d}', 'not {n}'],
  ['ेछ', 'एछ', 'echha', 'it turns out (he/she) {d}'], ['ेछु', 'एछु', 'echhu', 'it turns out I {d}'], ['ेछौ', 'एछौ', 'echhau', 'it turns out you {d}'], ['ेछन्', 'एछन्', 'echhan', 'it turns out they {d}'], ['िछ', 'इछ', 'ichha', 'it turns out she {d}'], ['िछन्', 'इछन्', 'ichhan', 'it turns out she {d}'],
  ['ेर', 'एर', 'era', 'after {g}, by {g}', 'without {g}'], ['ेन', 'एन', 'ena', 'didn’t {v}'], ['ेनन्', 'एनन्', 'enan', 'they didn’t {v}'], ['ेनौ', 'एनौ', 'enau', 'you didn’t {v}'], ['ेनौं', 'एनौं', 'enau', 'we didn’t {v}'], ['ेनस्', 'एनस्', 'enas', 'you didn’t {v}'],
  ['िन', 'इन', 'ina', 'I didn’t {v}'], ['िनं', 'इनं', 'ina', 'I didn’t {v}'], ['िनन्', 'इनन्', 'inan', 'she didn’t {v}'], ['ेथें', 'एथें', 'ethe', 'I had {n}'], ['ेथ्यो', 'एथ्यो', 'ethyo', 'had {n}'], ['ेथे', 'एथे', 'ethe', 'they had {n}'], ['ेथ्यौ', 'एथ्यौ', 'ethyau', 'you had {n}'],
  ['ेसि', 'एसि', 'esi', 'after {g}'], ['ुन्जेल', 'उन्जेल', 'unjel', 'while {g}, until … {s}'], ['िंछ', 'इंछ', 'inchha', 'is {n}, gets {n}'], ['ियो', 'इयो', 'iyo', 'was {n}'], ['िने', 'इने', 'ine', 'that can be {n}'], ['िएको', 'इएको', 'ieko', 'that was {n}'], ['िएर', 'इएर', 'iera', 'being {n}'],
  ['िंन', 'इंन', 'inna', 'isn’t {n}, can’t be {n}'], ['िंदैन', 'इंदैन', 'idaina', 'isn’t {n}'], ['िंदा', 'इंदा', 'ida', 'while being {n}']];
const FUT = [['ुंला', 'उंला', 'ula', 'I will {v}, I may {v}'], ['ौंला', 'औंला', 'aula', 'we will {v}'], ['ौला', 'औला', 'aula', 'you will {v}'], ['ुं', 'उं', 'u', 'let me {v}, shall I {v}?', 'I’d better not {v}'], ['ौं', 'औं', 'au', 'let’s {v}', 'let’s not {v}'],
  ['ोस्', 'ओस्', 'os', 'may (it) {v}', 'may (it) not {v}'], ['ुन्', 'उन्', 'un', 'may they {v}', 'may they not {v}'], ['म्', 'म्', 'am', 'let’s {v}', 'let’s not {v}']];
const MAYBE = [['ला', 'la', 'will {v}, might {v}'], ['लान्', 'lan', 'they will {v}, might {v}'], ['लिन्', 'lin', 'she will {v}, might {v}'], ['लास्', 'las', 'you might {v}'], ['लि', 'li', 'she might {v}']];

/* Each ending once, as it sounds, with the kind of stem it goes on. A verb's stems go in maps, so a word is read as ending + stem. */
const VEND = [];
/* late: only when nothing else fits (1 please do, 2 is done), so सकियो is सकिनु (ended) before सक्नु (was finished), and आउन is to come */
const vend = (kind, list, late) => list.forEach(([x, r, en, no]) => VEND.push({ kind, f: fold('क' + x).slice(1), r, en, no, late: late || 0 })); // (the क keeps ये after a vowel sign from turning into ए)
vend('P', PRES); vend('N', SHORTNO); vend('I', INF); vend('M', MAYBE); vend('C', [['्या', 'ya', 'has {n}, that {d}']]); vend('A', [['को', 'ko', 'has {n}, that {d}'], ['का', 'ka', 'have {n}, that {d}'], ['कि', 'ki', 'has {n}, that {d}']]);
PAST.forEach(([c, v, r, en, no], i) => { const late = /^(ि(ं|यो|ने|ए))/.test(c) ? 2 : 0; vend('Q', [[c, r, en, no]], late); vend('W', [[v, r, en, no]], late); });
FUT.forEach(([c, v, r, en, no]) => { vend('F', [[c, r, en, no]]); vend('G', [[v, r, en, no]]); });
vend('F', [['न', 'ana', 'please {v}', 'please don’t {v}']], 1); vend('G', [['उ', 'u', '{v}!', 'don’t {v}!']]); vend('G', [['उन', 'una', 'please {v}', 'please don’t {v}']], 1);
const NOW = { f: '', r: '', en: '{v}!', no: 'don’t {v}!', late: 0 };                              // the bare stem: गर, भन, जा, दे
VEND.sort((a, b) => a.late - b.late || b.f.length - a.f.length);

/* One verb's stems by kind, as they sound: { P: [गर्], I: [गर्], Q: [गर], F: [गर], … }, with the roman to go in front of each ending. */
function stems(inf, rom, kind) {
  const w = norm(inf), ri = String(rom || roman(inf)).replace(/nu$/, ''), out = [], add = (k, f, r) => out.push([k, fold(f), r]);
  if (!/नु$/.test(w)) return { list: out, link: [], rlink: '', hard: [] };
  const stem = w.slice(0, -2), alt = String(kind || '').split(/\s+/).slice(1).map(norm);
  const cons = /्$/.test(stem), s0 = cons ? stem.slice(0, -1) : stem, vowelU = !cons && /[ाििीेोआइईएओ]उ$/.test(stem), inherent = !cons && /[क-ह]$/.test(stem), like = cons || inherent;
  const nasal = f => (/[ङञनम]्$/.test(f) ? [f, f.replace(/[ङञनम]्$/, 'ं')] : [f]);              // भन् + छु sounds भंछु
  const rq = inherent ? ri.replace(/a$/, '') : ri, Q = alt[0] || (vowelU ? stem.slice(0, -1) : stem), F = alt[1] || alt[0] || (vowelU ? stem.slice(0, -1) : stem);
  const rQ = like ? rq : alt[0] ? roman1(alt[0]).replace(/^(.*[^a])$/, '$1') : vowelU ? ri.replace(/u$/, '') : ri, rF = like ? rq : alt[1] || alt[0] ? roman1(alt[1] || alt[0]) : rQ;
  if (cons) nasal(stem).forEach(f => { add('P', f, ri); add('I', f, ri); add('M', f, ri); }); else { add('P', stem + 'ं', vowelU ? ri : ri + 'n'); add('N', stem, ri); add('I', stem, ri); }
  if (inherent) { add('P', stem + 'िं', rq + 'in'); add('M', stem, ri); add('M', stem + 'े', rq + 'e'); }        // सम्झिन्छु beside सम्झन्छु
  if (cons) { add('M', s0 + 'े', ri + 'e'); add('C', s0, rq); }
  if (like) { add('Q', s0, rq); add('F', s0, rq); add('0', s0, rq + 'a'); } else {
    add('W', Q, rQ); if (/[ाआ]$/.test(Q)) add('A', Q, rQ);                                           // आको, खाको, said for आएको, खाएको
    [...new Set([F, vowelU ? Q : stem])].forEach((f, k) => add('G', f, k ? ri : rF));
    if (vowelU) add('M', stem, ri); else { [...new Set([F, stem])].forEach((f, k) => add('M', f, k ? ri : rF)); add('0', F, rF); }
  }
  const link = [like ? s0 + 'ि' : Q + 'इ', ...(!like && /ि$/.test(Q) ? [Q] : []), ...(!like && /[क-ह]$/.test(Q) ? [Q + 'ै'] : [])].map(fold); // before another verb: गरि(देऊ), आइ(पुग्यो), भै(सक्यो)
  return { list: out, link, rlink: rQ + 'i', hard: cons ? nasal(fold(stem)) : [] };                   // गर्(देऊ), the short way
}

/* ---------- endings on nouns ----------
   [as it sounds, roman, what it means, English put before (b) or after (a) the word] */
const ENDS = [['हरु', 'haru', 'more than one', 'a', '(many)'], ['को', 'ko', 'of, ’s', 'b', 'of'], ['का', 'ka', 'of, ’s', 'b', 'of'], ['कि', 'ki', 'of, ’s', 'b', 'of'], ['कै', 'kai', 'of (that very one)', 'b', 'of'], ['ले', 'le', 'by, with, because of; marks who did it', 'b', 'by'],
  ['लाइ', 'lai', 'to, for', 'b', 'to'], ['मा', 'ma', 'in, on, at', 'b', 'in'], ['मै', 'mai', 'right in, right on', 'b', 'right in'], ['बाट', 'bata', 'from', 'b', 'from'], ['देखि', 'dekhi', 'from, since', 'b', 'since'], ['देखिन्', 'dekhin', 'from, since', 'b', 'since'], ['सम्म', 'samma', 'until, as far as', 'b', 'until'],
  ['संग', 'sanga', 'with', 'b', 'with'], ['संगै', 'sangai', 'together with', 'b', 'together with'], ['सित', 'sita', 'with', 'b', 'with'], ['तिर', 'tira', 'towards', 'b', 'towards'], ['तर्फ', 'tarpha', 'towards', 'b', 'towards'], ['पछि', 'pachhi', 'after', 'b', 'after'],
  ['अघि', 'aghi', 'before', 'b', 'before'], ['पारि', 'pari', 'across, beyond', 'b', 'beyond'], ['वारि', 'wari', 'this side of', 'b', 'this side of'], ['माथि', 'mathi', 'above, on', 'b', 'above'], ['मुनि', 'muni', 'under', 'b', 'under'], ['भित्र', 'bhitra', 'inside', 'b', 'inside'],
  ['भित्रै', 'bhitrai', 'right inside', 'b', 'right inside'], ['बाहिर', 'bahira', 'outside', 'b', 'outside'], ['बिच', 'bich', 'between, in the middle of', 'b', 'between'], ['बिना', 'bina', 'without', 'b', 'without'], ['नेर', 'nera', 'near', 'b', 'near'], ['भरि', 'bhari', 'all over, full of', 'b', 'all over'],
  ['भर', 'bhar', 'all through', 'b', 'all through'], ['भन्दा', 'bhanda', 'than', 'b', 'than'], ['जस्तो', 'jasto', 'like', 'b', 'like'], ['जस्ता', 'jasta', 'like', 'b', 'like'], ['जस्ति', 'jasti', 'like', 'b', 'like'], ['जस्तै', 'jastai', 'just like', 'b', 'just like'], ['झैं', 'jhai', 'like, as if', 'b', 'like'],
  ['पनि', 'pani', 'too, even', 'a', 'too'], ['नि', 'ni', 'too; you know', 'a', '(you know)'], ['नै', 'nai', 'the very, only', 'a', '(that very one)'], ['त', 'ta', 'as for', 'a', '(as for)'], ['चाहिं', 'chahi', 'that one', 'a', '(that one)'], ['वाला', 'wala', 'the one with', 'b', 'the one with'], ['वालि', 'wali', 'the one with', 'b', 'the one with'],
  ['निर', 'nira', 'near', 'b', 'near'], ['समेत', 'samet', 'even, including', 'b', 'including'], ['हो', 'ho', 'oh …!', 'a', '(calling out)'], ['लाग्दो', 'lagdo', '-looking, -inducing', 'a', '-like'], ['हिन', 'hin', 'without', 'b', 'without']]
  .map(([x, r, m, at, en]) => ({ x, f: fold(x), r, m, at, en })).sort((a, b) => b.f.length - a.f.length);
const HELP = { 'दिनु': '(for someone)', 'हाल्नु': '(right then)', 'सक्नु': '(already)', 'राख्नु': '(and leave it so)', 'छाड्नु': '(for good)', 'छोड्नु': '(for good)', 'बस्नु': '(and stay)', 'रहनु': 'keep', 'माग्नु': '(asking for it)', 'हेर्नु': '(to see)', 'पठाउनु': '(and send)' };

/* ---------- the word bank ---------- */
const brief = m => m.split(/[;,]/)[0].replace(/^he\/she\/it /, ''); // under a word in a line: came, not he/she/it came
const first = m => { const x = String(m).replace(/\s*\(.*?\)\s*/g, ' ').split(/[;,]/).map(y => y.trim()).find(Boolean); return x || String(m).replace(/[()]/g, ''); };
const MANY = { person: 'people', child: 'children', man: 'men', woman: 'women', leaf: 'leaves', foot: 'feet', tooth: 'teeth', wife: 'wives', life: 'lives' };
const many = w => (MANY[w] || (/[^s]s$|^(i|you|we|they|he|she|me|people|money|water)$/i.test(w) || /[^a-z]/i.test(w) ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|sh|ch|x)$/.test(w) ? w + 'es' : w + 's'));
function bank(text) {
  const list = [], X = new Map(), F = new Map(), L = new Map(), S = {}, link = new Map(), hard = new Map();
  const put = (m, k, v) => { if (k && !m.has(k)) m.set(k, v); }, stem = (map, kind, f, v) => { const m = map[kind] = map[kind] || new Map(); put(m, f, v); };
  let group = '';
  for (const line of String(text).split(/\r?\n/)) {
    const head = line.match(/^#\s*-{4,}\s*(.*?)\s*-{4,}/); if (head) group = head[1];                            // # ---------- animals ----------
    if (!line.trim() || line[0] === '#') continue;
    const [w, r, m, e, k] = line.split('|').map(x => (x || '').trim()); if (!w || !m) continue;
    const ws = w.split('/').map(x => x.trim()).filter(Boolean), rs = (r || '').split('/').map(x => x.trim()).filter(Boolean);
    const it = { w: ws[0], alt: ws, roman: rs[0] || roman(ws[0]), romans: rs, mean: m, emoji: e || '', verb: /^v\b/.test(k || ''), kind: k || '', group };
    if (it.verb) it.e = eng(m);
    it.short = it.verb ? 'to ' + it.e.v : first(m); list.push(it);
    ws.forEach(x => put(X, norm(x), it));
  }
  list.forEach(it => it.alt.forEach(x => put(F, fold(x), it)));
  list.forEach(it => it.alt.forEach(x => put(L, loose(fold(x)), it)));
  list.forEach(it => { if (!it.verb) return;
    it.alt.forEach((x, i) => { const s = stems(x, i ? it.romans[i] : it.roman, it.kind);
      s.list.forEach(([kind, f, r]) => stem(S, kind, f, { it, r })); s.link.forEach(k => put(link, k, { it, r: s.rlink })); s.hard.forEach(k => put(hard, k, { it, r: s.rlink.replace(/i$/, '') })); });
  });

  const plain = it => { // kind '= पर्नु' marks a form with a meaning of its own (पर्छ: must); it still counts as its dictionary word
    const of = it.kind[0] === '=' ? X.get(norm(it.kind.slice(1))) : null, b = of || it;
    return { roman: it.roman, mean: it.mean, short: it.short, emoji: it.emoji || b.emoji, base: b.w, baseRoman: b.roman, baseMean: b.mean, ends: [], verb: b.verb, given: !!of, it: b }; };
  const ofVerb = (v, end, no) => { const m = say(no ? end.no || 'not: ' + end.en : end.en, v.it.e);
    return { roman: (no ? 'na' : '') + v.r + end.r, mean: m, short: brief(m), emoji: v.it.emoji, base: v.it.w, baseRoman: v.it.roman, baseMean: v.it.mean, ends: [], verb: true, not: !!no, it: v.it }; };
  function verb(f, only) { // a verb form as [stem, ending], the likeliest reading first (गर्छु: गर् + छु); only: this verb and no other
    const at = (kind, k) => { const v = S[kind] && S[kind].get(k); return v && (!only || v.it === only) ? v : null; };
    let late = null;
    for (const e of VEND) if (f.length > e.f.length && f.endsWith(e.f)) { const v = at(e.kind, f.slice(0, f.length - e.f.length)); if (v) { if (!e.late) return [v, e]; late = late || [v, e]; } }
    const v = at('0', f); return v ? [v, NOW] : late;
  }
  function ended(r, end) { // put a noun ending's meaning round what the word means
    const base = end.f === 'हरु' ? many(r.short) : r.short, s = end.f === 'हरु' ? base : end.at === 'b' ? end.en + ' ' + base : r.short + (end.en === '-like' ? '-like' : ' ' + end.en);
    return Object.assign({}, r, { roman: r.roman + end.r, short: s, mean: end.f === 'हरु' ? many(first(r.mean)) + (first(r.mean) === r.mean ? '' : ' (' + r.mean + ')') : end.at === 'b' ? end.en + ' ' + r.mean : r.mean + ' ' + end.en, ends: r.ends.concat({ x: end.x, r: end.r, m: end.m }) });
  }
  const VOWELS = [['ा', 'ो'], ['ि', 'ो'], ['े', 'ो'], ['ो', 'ा'], ['ा', 'ि']]; // राम्रा, राम्री → राम्रो; a called-out साथी हो
  function core(f) { // the word itself: dictionary form, then verb form
    const x = F.get(f); if (x) return plain(x);
    const v = verb(f); return v ? ofVerb(v[0], v[1]) : null;
  }
  function near(f) { // the same word with another last vowel, or stressed with ै (मनै, तिम्रै)
    for (const [a, b] of VOWELS) if (f.endsWith(a) && f.length > 2) { const r = core(f.slice(0, -1) + b); if (r) return r; }
    if (f.endsWith('ै') && f.length > 2) for (const b of ['', 'ो', 'ा', 'ि', 'े']) { const r = core(f.slice(0, -1) + b); if (r) return Object.assign(r, { roman: r.roman.replace(/[aeiou]*$/, '') + 'ai', ends: r.ends.concat({ x: 'ै', r: 'ai', m: 'stress: that very one, only' }) }); }
    return null;
  }
  const HELPERS = Object.keys(HELP).map(w => list.find(it => it.verb && it.alt.includes(w))).filter(Boolean);
  function pair(f) { // two verbs in one word: गरिदेऊ, हेरिरहन्छु, भैसक्यो, and गर्देऊ for गरिदेऊ
    for (const no of f[0] === 'न' ? [false, true] : [false]) { const g = no ? f.slice(1) : f;
      for (let i = g.length - 1; i > 1; i--) {
        const l = g.slice(0, i), a = link.get(l), h = a ? null : hard.get(l); if (!a && !h) continue;
        for (const it of a ? HELPERS : HELPERS.filter(x => x.w === 'दिनु')) {
          const v = verb(g.slice(i), it); if (!v) continue;
          const b = a || h, note = HELP[it.alt.find(w => HELP[w])], e = note === 'keep' ? eng('keep ' + b.it.e.g) : b.it.e, m = say(no ? v[1].no || 'not: ' + v[1].en : v[1].en, e) + (note === 'keep' ? '' : ' ' + note);
          return { roman: (no ? 'na' : '') + b.r + v[0].r + v[1].r, mean: m, short: brief(m), emoji: b.it.emoji, base: b.it.w, baseRoman: b.it.roman, baseMean: b.it.mean, ends: [{ x: it.w, r: it.roman, m: note === 'keep' ? 'to keep on doing it' : note.replace(/[()]/g, '') }], verb: true, not: no, it: b.it };
        }
      } }
    return null;
  }
  function dev(f, depth) {
    let r = core(f) || pair(f); if (r) return r;
    if (f[0] === 'न' && f.length > 2) { const v = verb(f.slice(1)); if (v && v[1].late < 2) return ofVerb(v[0], v[1], true); }
    if (depth < 3) for (const e of ENDS) if (f.length > e.f.length && f.endsWith(e.f)) { const b = dev(f.slice(0, -e.f.length), depth + 1); if (b) return ended(b, e); }
    return near(f);
  }
  const DL = new Map(); // last try, without nasals and a dropped halant
  function lax(f) {
    const k = loose(f); if (k.length < 2) return null;
    const x = L.get(k); if (x) return plain(x);
    for (const g of [k, k + '्']) { const r = core(g) || (g !== f && dev(g, 1)); if (r) return r; }
    const put1 = k.replace(/([ािीुूेैोौ]|[आइउएओ])(?=[छदथ])/, '$1ं'); return put1 !== f ? core(put1) || core(put1 + '्') : null;               // आउछु typed for आउँछु
  }

  /* roman lyrics: the same words by how they're spelled in ABC, then by how they sound. Built the first time a roman word is looked up. */
  let R = null;
  function romans() {
    R = { raw: new Map(), x: new Map(), l: new Map() };
    list.forEach(it => it.romans.forEach(r => { put(R.raw, rraw(r), it); put(R.x, rkey(r), it); }));
    list.forEach(it => { put(R.x, rkey(it.roman), it); it.alt.forEach(w => put(R.x, rkey(roman(w)), it)); });
    R.x.forEach((it, k) => put(R.l, rloose(k), it));
    const rank = e => (e.en === '{v}!' ? 0 : 1);                                                    // aau is आऊ (come!) before आउँ (let me come)
    const ends = VEND.map((e, i) => ({ e, i })).concat({ e: Object.assign({ kind: '0' }, NOW), i: 0 });
    for (const [name, key] of [['raw', rraw], ['snd', rkey]]) {
      const st = {}; list.forEach(it => { if (it.verb) it.alt.forEach((w, i) => new Set((i ? [] : it.romans).concat(it.romans[i] || [], roman(w))).forEach(r => stems(w, r, it.kind).list.forEach(([kind, , x]) => { stem(st, kind, key(x), { it, r: x }); if (kind === 'P' && /u$/.test(x)) stem(st, kind, key(x + 'n'), { it, r: x + 'n' }); }))); });
      R[name + 'v'] = { st, ends: ends.map(x => ({ e: x.e, i: x.i, k: key(x.e.r) })).sort((a, b) => a.e.late - b.e.late || b.k.length - a.k.length || rank(a.e) - rank(b.e) || a.e.f.length - b.e.f.length || a.i - b.i) };
    }
    R.nouns = ENDS.map(e => ({ e, k: rkey(e.r) })).sort((a, b) => b.k.length - a.k.length);
  }
  function rverb(k, how) {
    const T = R[how]; let late = null;
    for (const { e, k: x } of T.ends) if (k.length > x.length && k.endsWith(x)) { const m = T.st[e.kind], v = m && m.get(k.slice(0, k.length - x.length)); if (v) { if (!e.late) return [v, e]; late = late || [v, e]; } }
    return late;
  }
  function rom(raw, k, depth) {
    let x = raw && R.raw.get(raw); if (x) return plain(x);
    let v = raw && raw.length > 2 && rverb(raw, 'rawv'); if (v && !v[1].late) return ofVerb(v[0], v[1]);
    x = R.x.get(k); if (x) return plain(x);
    v = rverb(k, 'sndv') || v; if (v) return ofVerb(v[0], v[1]);
    if (/^na/.test(k) && k.length > 4) { const n = rverb(k.slice(2), 'sndv'); if (n && n[1].late < 2) return ofVerb(n[0], n[1], true); }
    if (depth < 3) for (const { e, k: s } of R.nouns) if (k.length > s.length + 1 && k.endsWith(s)) { const b = rom('', k.slice(0, -s.length), depth + 1); if (b) return ended(b, e); }
    const y = k.length > 2 && R.l.get(rloose(k)); if (y) return plain(y);
    if (/[aie]$/.test(k) && k.length > 3) { const z = R.x.get(k.slice(0, -1) + 'o'); if (z) return plain(z); }
    if (k.endsWith('ai') && k.length > 4) for (const b of ['', 'o', 'a', 'i']) { const z = R.x.get(k.slice(0, -2) + b); if (z) { const r = plain(z); r.ends = [{ x: 'ै', r: 'ai', m: 'stress: that very one, only' }]; return r; } }
    return null;
  }
  const memo = new Map();
  /* look('मनमा') → { word, roman, mean: 'in heart, mind', short: 'in heart', emoji, base: 'मन', baseMean, ends: [{ x: 'मा', m: 'in, on, at' }], verb }, or null.
     devLine: the rest of the line is in Devanagari, so a word in ABC is English, not Nepali. */
  function look(raw, devLine) {
    const w = bare(raw); if (!w) return null;
    const key = (devLine ? '1' : '0') + w; if (memo.has(key)) return memo.get(key);
    let r = null;
    if (isDev(w)) {
      const n = norm(w).replace(/\s+/g, ''), f = fold(n), ex = X.get(n);
      r = ex ? plain(ex) : dev(f, 0);
      if (!r && /[-–]/.test(w)) r = w.split(/[-–]/).map(x => look(x, devLine)).filter(Boolean)[0] || null;                            // झन्-झन्, हाँसी-हाँसी
      if (!r && n.length > 3 && n.length % 2 === 0 && n.slice(0, n.length / 2) === n.slice(n.length / 2)) r = look(n.slice(0, n.length / 2), devLine); // said twice in one word
      r = r || lax(f);
      if (r) { const other = !r.verb && !r.given && !r.ends.length && r.it && !r.it.alt.some(x => fold(x) === f); r = Object.assign({}, r, { word: w, roman: other ? roman(w) : r.roman }); }
    } else if (/[a-z]/i.test(w) && !devLine) { if (!R) romans(); r = rom(rraw(w), rkey(w), 0); if (r) r = Object.assign({}, r, { word: w, roman: w.toLowerCase() }); }
    memo.set(key, r);
    return r;
  }
  return { list, look, size: list.length };
}

/* ---------- when each word is sung ----------
   The lyrics are timed line by line. Until someone taps a song's words in, each word's start is estimated: the line's words share the time to
   the next line (at most the song's usual line), by how many syllables they have. */
function syllables(w) {
  const s = bare(w); if (!s) return 0;
  if (isDev(s)) { let n = 0; for (let i = 0; i < s.length; i++) if ((C[s[i]] && s[i + 1] !== '्') || IV[s[i]]) n++; return Math.max(1, n > 1 && C[s[s.length - 1]] ? n - 0.5 : n); }
  return Math.max(1, (s.toLowerCase().match(/[aeiou]+/g) || []).length);
}
const r2 = x => Math.round(x * 100) / 100;
function typical(lines) { // the song's usual time from one line to the next
  const g = lines.slice(1).map((l, i) => l.t - lines[i].t).filter(x => x > 0.4 && x <= 12).sort((a, b) => a - b);
  return g.length ? g[Math.floor(g.length / 2)] : 4.5;
}
function spread(text, gap, usual) { // starts of each word, in seconds after the line starts, plus where the last one ends
  const ws = tokens(text).map(w => syllables(w) + 0.35), sum = ws.reduce((a, b) => a + b, 0) || 1, d = Math.max(0.4, Math.min(gap, usual * 1.1)) * 0.94;
  let at = 0; const out = ws.map(x => { const s = at; at += x / sum * d; return r2(s); });
  return { at: out, end: r2(d) };
}
/* A line's timing is kept under a short code of its words, so a chorus tapped once times every repeat, and timings survive a song's lines being timed again. */
function lineKey(text) {
  const s = norm(text); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/* Every line of a song with its words timed: tapped times where there are any (times: { lineKey: [seconds after the line starts, …] }), else estimates. */
function timeline(lines, times) {
  const L = (Array.isArray(lines) ? lines : []).filter(l => l && isFinite(l.t)).map(l => ({ t: Number(l.t), x: String(l.x || '').trim() })), usual = typical(L);
  return L.map((l, i) => {
    const gap = i + 1 < L.length ? L[i + 1].t - l.t : usual, ws = tokens(l.x), k = l.x ? lineKey(l.x) : '', tap = k && times && Array.isArray(times[k]) && times[k].length === ws.length ? times[k] : null;
    const est = spread(l.x, gap, usual), at = tap || est.at, end = tap ? Math.min(Math.max(gap, tap[tap.length - 1] + 0.3), tap[tap.length - 1] + Math.max(0.6, usual / Math.max(2, ws.length) * 1.4)) : est.end;
    return { i, t: l.t, x: l.x, key: k, end: l.t + gap, tapped: !!tap, words: ws.map((w, j) => ({ w, s: l.t + at[j], e: l.t + (j + 1 < ws.length ? at[j + 1] : end) })) };
  });
}

return { norm, fold, roman, tokens, bare, isDev, bank, eng, syllables, typical, spread, lineKey, timeline };
});
