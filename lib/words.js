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
const tokens = text => String(text == null ? '' : text).replace(/,(?=\p{L})/gu, ', ').split(/\s+/).filter(Boolean); // also where a comma has no space after it
const isDev = s => DEV.test(s);
const bare = s => String(s == null ? '' : s).replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''); // a word without the commas and quotes round it

/* ---------- Devanagari to roman letters, the way people type it ---------- */
const C = { क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'w', श: 'sh', ष: 'sh', स: 's', ह: 'h' };
const IV = { अ: 'a', आ: 'A', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au' };
const MV = { 'ा': 'A', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au' };
function roman1(word) {
  const w = String(word).normalize('NFC').replace(/[\u200b-\u200f\ufeff\u093c]/g, '').replace(/\u0931/g, '\u0930').replace(/\u0929/g, '\u0928').replace(/ज्ञ/g, 'ग्य')
    .replace(/\u093e\u0947/g, '\u094b').replace(/\u093e\u0948/g, '\u094c');                                                              // ो typed as ा + े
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
  if (last && !last.own && last.v === 'a' && syl > 1 && !last.joined && last.c !== 'y' && last.c !== 'h' && last.c !== 'chh' && !(syl > 2 && /(ै|े|ए)[नर]$/.test(w))) last.v = ''; // घर is ghar, not ghara (but गरेर is garera, रैछ is raichha)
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

/* ---------- English in the songs ----------
   Words in ABC can be Nepali (timi) or English (that). ENG: never Nepali. MAYBE_ENG: Nepali in a Nepali line (man is मन, yo is यो), English in an English one. */
const ENG = new Set(('that this these those with what when which who whose you your yours you’re love baby girl girls boy boys want need think tell got and but for from of it its it’s is be we we’re my me i’m i’ll i’ve ' +
  'don’t won’t can’t ain’t can will would could should must might were was had have having does did done not now never always ever every other another just like only really very about because around into than then there their they them she let let’s ' +
  'make makes made come comes came going gonna wanna gotta give gave know knew see saw look looking feel feeling feelings hold keep call one two three first last time times night nights world life live heart hearts music song sing dance party beat drop drops stop ' +
  'wait right left good great new old big little long high still up out off down over back away again tonight today tomorrow yeah whoa wow bro sister friend friends money check positivity til puff vibe vibes chill crazy pretty beautiful sweet hands body eyes ' +
  'forever together alone inside outside everybody somebody nobody everything something nothing please sorry thank thanks welcome yes luck suck outta kinda ' +
  'the so well day days dream dreams smile home queen birthday happy hello alright okay fine call calling called talk talked talking walk walking walked hold holding dance dancing fall falling fell play playing run running move moving show get getting ' +
  'really nice some somehow somewhere someone each more most much many any why how where when since even everynight everyday near far through hot cold ice stuff hit shot sound noise full fills green change cook pass pain fallin tacklin party info reason ' +
  'truth true liar believe destiny crush dear lost lose win won game tears beaten paris veins listen simply leave married colors last cause group background society').split(' '));
const MAYBE_ENG = new Set('yo a an i in on or do to if us as at are he her him his has no all say take been go here man may day too hey oh ah uh hmm la na low bad fun sun run way get'.split(' '));
const plainEng = w => String(w).toLowerCase().replace(/'/g, '’').replace(/[^a-z’]/g, '');
/* How to read a word in ABC in this line: 1 it's English (the line is in Devanagari), 2 most likely English (the line mostly is), 0 it's Nepali. */
function abc(line) {
  if (isDev(line)) return 1; const ws = tokens(line).map(w => plainEng(bare(w))).filter(Boolean), sure = ws.filter(w => ENG.has(w)).length;
  return sure && (sure + ws.filter(w => MAYBE_ENG.has(w)).length) / ws.length >= 0.5 ? 2 : 0;
}
const isEng = (w, line) => { if (isDev(w)) return false; const x = plainEng(bare(w)); return line === 1 || line === true || ENG.has(x) || (line === 2 && MAYBE_ENG.has(x)); };

/* ---------- English for each verb form ---------- */
const IRR = ('be was been|have had had|do did done|go went gone|come came come|become became become|give gave given|take took taken|get got got|make made made|say said said|tell told told|speak spoke spoken|' +
  'see saw seen|hear heard heard|think thought thought|know knew known|understand understood understood|feel felt felt|find found found|lose lost lost|win won won|leave left left|let let let|meet met met|keep kept kept|' +
  'hold held held|catch caught caught|bring brought brought|buy bought bought|sell sold sold|pay paid paid|send sent sent|break broke broken|tear tore torn|wear wore worn|fall fell fallen|grow grew grown|blow blew blown|' +
  'throw threw thrown|draw drew drawn|fly flew flown|begin began begun|drink drank drunk|sing sang sung|swim swam swum|ring rang rung|sink sank sunk|run ran run|sit sat sat|sleep slept slept|sweep swept swept|eat ate eaten|' +
  'bite bit bitten|hide hid hidden|ride rode ridden|write wrote written|drive drove driven|choose chose chosen|freeze froze frozen|steal stole stolen|wake woke woken|forget forgot forgotten|put put put|cut cut cut|hit hit hit|' +
  'hurt hurt hurt|shut shut shut|burst burst burst|spend spent spent|stand stood stood|teach taught taught|light lit lit|lead led led|read read read|stick stuck stuck|swing swung swung|hang hung hung|dig dug dug|shake shook shaken|' +
  'weave wove woven|lie lied lied|feed fed fed|bend bent bent|set set set|spread spread spread|spin spun spun|rise rose risen|build built built|beat beat beaten|swell swelled swollen|shine shone shone|sew sewed sewn|' +
  'cling clung clung|sting stung stung|spring sprang sprung|swear swore sworn|lend lent lent|deal dealt dealt|grind ground ground|split split split|bear bore borne').split('|').reduce((o, x) => { const [v, d, n] = x.split(' '); o[v] = [d, n]; return o; }, {});
const DOUBLE = /^(stop|beg|hug|grab|drop|plan|wrap|slip|rob|trap|step|snap|jog|chat|tap|pat|hum|flap|blot|sob|dip|stab|slam|fit|set|sit|run|cut|put|hit|shut|get|let|win|dig|swim|begin|forget|grit|stir|rot|spin|split|nod|pin|rub|scrub|skip|trip|tip|zip|dim|chop|mop|pop|hop|top|throb|strum|drum|hem|tug|tag|knit|spit|slap|clap|strap|fan|jam|ram|scar|star|blur|occur)$/;
function eng(mean) { // "to do; to make" → { v: 'do', s: 'does', d: 'did', n: 'done', g: 'doing' }, inflecting the first word of the first meaning
  const m = String(mean).replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').split(/[;,]/)[0].replace(/^\s*to\s+/, '').trim(), [v, ...rest] = m.split(' '), r = rest.length ? ' ' + rest.join(' ') : '';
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
  ['थ्यौं', 'thyau', 'we used to {v}'], ['थिस्', 'this', 'you used to {v}'], ['दैनथ्यो', 'dainathyo', 'didn’t use to {v}'], ['दैनथें', 'dainathe', 'I didn’t use to {v}'], ['दिनथें', 'dinathe', 'I didn’t use to {v}'],
  ['छ्यौ', 'chhyau', 'you {v}'], ['दछु', 'dachhu', 'I {v}'], ['दछौ', 'dachhau', 'you {v}'], ['दछौं', 'dachhau', 'we {v}'], ['दछ', 'dachha', 'he/she/it {s}'], ['दछन्', 'dachhan', 'they {v}']];
const SHORTNO = [['न्न', 'nna', 'won’t {v}, don’t {v}'], ['न्नौ', 'nnau', 'you won’t {v}'], ['न्नौं', 'nnau', 'we won’t {v}'], ['न्नन्', 'nnan', 'they won’t {v}']];
const INF = [['नु', 'nu', 'to {v}', 'not to {v}'], ['न', 'na', 'to {v}', 'not to {v}'], ['नै', 'nai', 'to {v} at all, just to {v}', 'not to {v} at all'], ['ने', 'ne', 'will {v}; one who {s}', 'won’t {v}; one who doesn’t {v}'], ['नि', 'ni', 'to {v}; one who {s}', 'won’t {v}'], ['ना', 'na', '{g}', 'not {g}'],
  ['नेछु', 'nechhu', 'I will {v}'], ['नेछौ', 'nechhau', 'you will {v}'], ['नेछ', 'nechha', 'he/she/it will {v}'], ['नेछिन्', 'nechhin', 'she will {v}'], ['नेछन्', 'nechhan', 'they will {v}'], ['नेछौं', 'nechhau', 'we will {v}'], ['नेछैन', 'nechhaina', 'won’t {v}'], ['नेछैनं', 'nechhaina', 'I won’t {v}'], ['नेछैनौ', 'nechhainau', 'you won’t {v}'], ['नेछैनन्', 'nechhainan', 'they won’t {v}'],
  ['नुपर्छ', 'nuparchha', 'must {v}', 'must not {v}'], ['नुपर्ने', 'nuparne', 'should have {n}, that must be {n}'], ['नुपर्यो', 'nuparyo', 'had to {v}'], ['नुपर्ला', 'nuparla', 'may have to {v}'], ['नुपर्दैन', 'nupardaina', 'don’t have to {v}'], ['नुपर्थ्यो', 'nuparthyo', 'should have {n}'],
  ['नुहोस्', 'nuhos', 'please {v}', 'please don’t {v}'], ['नुस्', 'nus', 'please {v}', 'please don’t {v}'], ['नोस्', 'nos', 'please {v}', 'please don’t {v}'], ['नुहोला', 'nuhola', 'please {v}', 'please don’t {v}'], ['नुहुन्छ', 'nuhunchha', '(politely) {s}'],
  ['नुहुन्न', 'nuhunna', '(politely) doesn’t {v}'], ['नुभयो', 'nubhayo', '(politely) {d}'], ['नुभएको', 'nubhaeko', '(politely) has {n}'], ['नुहुने', 'nuhune', '(politely) will {v}'], ['नुहुन्थ्यो', 'nuhunthyo', '(politely) used to {v}'],
  ['नैपर्छ', 'naiparchha', 'just have to {v}'], ['नैपर्यो', 'naiparyo', 'just had to {v}'], ['नैपर्ने', 'naiparne', 'that just has to be {n}'],
  ['नपर्छ', 'naparchha', 'must {v}'], ['नपर्यो', 'naparyo', 'had to {v}'], ['नपर्ने', 'naparne', 'should have {n}, that must be {n}'], ['नपर्ला', 'naparla', 'may have to {v}'], ['नपर्दैन', 'napardaina', 'don’t have to {v}'], ['नपर्थ्यो', 'naparthyo', 'should have {n}']];
const PAST = [ // [after a consonant, after a vowel, roman, English, with न]
  ['्यो', 'यो', 'yo', 'he/she/it {d}'], ['्यौ', 'यौ', 'yau', 'you {d}'], ['्यौं', 'यौं', 'yau', 'we {d}'], ['ें', 'एं', 'e', 'I {d}'], ['े', 'ए', 'e', 'they {d}; if (you) {v}', 'if not {g}'], ['ि', 'इ', 'i', 'having {n}; she {d}', 'without {g}'],
  ['िकन', 'इकन', 'ikana', 'having {n}', 'without {g}'], ['िन्', 'इन्', 'in', 'she {d}'], ['िस्', 'इस्', 'is', 'you {d}'], ['ेस्', 'एस्', 'es', '{v}!', 'don’t {v}!'], ['ेको', 'एको', 'eko', 'has {n}, that {d}', 'not {n}'],
  ['ेछ', 'एछ', 'echha', 'it turns out (he/she) {d}'], ['ेछु', 'एछु', 'echhu', 'it turns out I {d}'], ['ेछौ', 'एछौ', 'echhau', 'it turns out you {d}'], ['ेछन्', 'एछन्', 'echhan', 'it turns out they {d}'], ['िछ', 'इछ', 'ichha', 'it turns out she {d}'], ['िछन्', 'इछन्', 'ichhan', 'it turns out she {d}'], ['ेनछ', 'एनछ', 'enachha', 'it turns out (he/she) didn’t {v}'], ['ेनछु', 'एनछु', 'enachhu', 'it turns out I didn’t {v}'], ['ेनछौ', 'एनछौ', 'enachhau', 'it turns out you didn’t {v}'], ['ेनछन्', 'एनछन्', 'enachhan', 'it turns out they didn’t {v}'],
  ['ेर', 'एर', 'era', 'after {g}, by {g}', 'without {g}'], ['ेन', 'एन', 'ena', 'didn’t {v}'], ['ेनन्', 'एनन्', 'enan', 'they didn’t {v}'], ['ेनौ', 'एनौ', 'enau', 'you didn’t {v}'], ['ेनौं', 'एनौं', 'enau', 'we didn’t {v}'], ['ेनस्', 'एनस्', 'enas', 'you didn’t {v}'],
  ['िनौ', 'इनौ', 'inau', 'you didn’t {v}'], ['ुन्जेलि', 'उन्जेलि', 'unjeli', 'while {g}, until … {s}'], ['िन', 'इन', 'ina', 'I didn’t {v}'], ['िनं', 'इनं', 'ina', 'I didn’t {v}'], ['िनन्', 'इनन्', 'inan', 'she didn’t {v}'], ['ेथें', 'एथें', 'ethe', 'I had {n}'], ['ेथ्यो', 'एथ्यो', 'ethyo', 'had {n}'], ['ेथे', 'एथे', 'ethe', 'they had {n}'], ['ेथ्यौ', 'एथ्यौ', 'ethyau', 'you had {n}'],
  ['ेसि', 'एसि', 'esi', 'after {g}'], ['ुन्जेल', 'उन्जेल', 'unjel', 'while {g}, until … {s}'], ['िंछ', 'इंछ', 'inchha', 'is {n}, gets {n}'], ['ियो', 'इयो', 'iyo', 'was {n}'], ['िने', 'इने', 'ine', 'that can be {n}'], ['िएको', 'इएको', 'ieko', 'that was {n}'], ['िएर', 'इएर', 'iera', 'being {n}'],
  ['िंन', 'इंन', 'inna', 'isn’t {n}, can’t be {n}'], ['िंदैन', 'इंदैन', 'idaina', 'isn’t {n}'], ['िंदा', 'इंदा', 'ida', 'while being {n}']];
const FUT = [['ुंला', 'उंला', 'ula', 'I will {v}, I may {v}'], ['ौंला', 'औंला', 'aula', 'we will {v}'], ['ौला', 'औला', 'aula', 'you will {v}'], ['ौलि', 'औलि', 'auli', 'you will {v}'], ['ुं', 'उं', 'u', 'let me {v}, shall I {v}?', 'I’d better not {v}'], ['ौं', 'औं', 'au', 'let’s {v}', 'let’s not {v}'],
  ['ोस्', 'ओस्', 'os', 'may (it) {v}', 'may (it) not {v}'], ['ुन्', 'उन्', 'un', 'may they {v}', 'may they not {v}'], ['म्', 'म्', 'am', 'let’s {v}', 'let’s not {v}'],
  ['म्ला', 'म्ला', 'amla', 'we’ll {v}, let’s {v}'], ['ुम्ला', 'उम्ला', 'umla', 'we’ll {v}, let’s {v}'], ['ुम्', 'उम्', 'um', 'let’s {v}', 'let’s not {v}']];
const MAYBE = [['ला', 'la', 'will {v}, might {v}'], ['लान्', 'lan', 'they will {v}, might {v}'], ['लिन्', 'lin', 'she will {v}, might {v}'], ['लास्', 'las', 'you might {v}'], ['लि', 'li', 'she might {v}']];

/* Each ending once, as it sounds, with the kind of stem it goes on. A verb's stems go in maps, so a word is read as ending + stem. */
const VEND = [];
/* late: only when nothing else fits (1 please do, or काटुला typed for काटुँला; 2 is done), so सकियो is सकिनु (ended) before सक्नु (was finished), and आउन is to come */
const vend = (kind, list, late) => list.forEach(([x, r, en, no]) => VEND.push({ kind, f: fold('क' + x).slice(1), r, en, no, late: late || 0 })); // (the क keeps ये after a vowel sign from turning into ए)
vend('P', PRES); vend('N', SHORTNO); vend('I', INF); vend('M', MAYBE); vend('C', [['्या', 'ya', 'has {n}, that {d}'], ['्याछ', 'yachha', 'has {n}'], ['्याछु', 'yachhu', 'I have {n}'], ['्याछौ', 'yachhau', 'you have {n}'], ['्याछन्', 'yachhan', 'they have {n}'], ['्याछैन', 'yachhaina', 'hasn’t {n}'], ['्याछैनौ', 'yachhainau', 'you haven’t {n}'],
  ['्याथें', 'yathe', 'I had {n}'], ['्याथ्यो', 'yathyo', 'had {n}'], ['्याथ्यौ', 'yathyau', 'you had {n}'], ['्याथे', 'yathe', 'they had {n}'], ['्याको', 'yako', 'has {n}, that {d}'], ['्याका', 'yaka', 'have {n}, that {d}'], ['्याकि', 'yaki', 'has {n}, that {d}']]); [['A', 0], ['B', 1]].forEach(([k, late]) => vend(k, [['को', 'ko', 'has {n}, that {d}'], ['का', 'ka', 'have {n}, that {d}'], ['कि', 'ki', 'has {n}, that {d}']], late)); // B: रोको (has cried), only when nothing else fits, so रोकी is having stopped
vend('J', INF.filter(x => /^(ने|नि|नै|नु)$/.test(x[0])), 1);                                          // बोलनी, हेरने, typed without the halant
PAST.forEach(([c, v, r, en, no], i) => { const late = /^(ि(ं|यो|ने|ए))/.test(c) ? 2 : 0; vend('Q', [[c, r, en, no]], late); vend('W', [[v, r, en, no]], late); });
FUT.forEach(([c, v, r, en, no]) => { vend('F', [[c, r, en, no]]); vend('G', [[v, r, en, no]]); });
vend('F', [['न', 'ana', 'please {v}', 'please don’t {v}'], ['ुला', 'ula', 'I will {v}, I may {v}']], 1); vend('G', [['उला', 'ula', 'I will {v}, I may {v}']], 1); vend('G', [['उ', 'u', '{v}!', 'don’t {v}!']]); vend('G', [['उन', 'una', 'please {v}', 'please don’t {v}']], 1);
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
  if (inherent) { add('P', stem + 'िं', rq + 'in'); add('M', stem, ri); add('M', stem + 'े', rq + 'e'); add('W', stem, rq); }        // सम्झिन्छु beside सम्झन्छु
  if (cons) { add('M', s0 + 'े', ri + 'e'); add('C', s0, rq); add('J', s0, ri); }
  if (like) { add('Q', s0, rq); add('F', s0, rq); add('0', s0, rq + 'a'); } else {
    add('W', Q, rQ); if (/[ाआ]$/.test(Q)) add('A', Q, rQ); if (/ो$/.test(Q)) add('B', Q, rQ);                                           // आको, खाको, said for आएको, खाएको
    [...new Set([F, vowelU ? Q : stem])].forEach((f, k) => add('G', f, k ? ri : rF));
    if (vowelU) { add('M', stem, ri); if (/[ाआ]$/.test(F)) add('Z', F, rF); } else { [...new Set([F, stem])].forEach((f, k) => add('M', f, k ? ri : rF)); add('0', F, rF); }
  }
  const link = [like ? s0 + 'ि' : Q + 'इ', ...(!like && /ि$/.test(Q) ? [Q] : []), ...(!like && /[क-ह]$/.test(Q) ? [Q + 'ै'] : [])].map(fold); // before another verb: गरि(देऊ), आइ(पुग्यो), भै(सक्यो)
  return { list: out, link, rlink: rQ + 'i', hard: cons ? [...nasal(fold(stem)), fold(s0)] : [] };                   // गर्(देऊ), the short way
}

/* ---------- endings on nouns ----------
   [as it sounds, roman, what it means, English put before (b) or after (a) the word] */
const ENDS = [['हरु', 'haru', 'more than one', 'a', '(many)'], ['को', 'ko', 'of, ’s', 'b', 'of'], ['का', 'ka', 'of, ’s', 'b', 'of'], ['कि', 'ki', 'of, ’s', 'b', 'of'], ['कै', 'kai', 'of (that very one)', 'b', 'of'], ['ले', 'le', 'by, with, because of; marks who did it', 'b', 'by'],
  ['लाइ', 'lai', 'to, for', 'b', 'to'], ['मा', 'ma', 'in, on, at', 'b', 'in'], ['मै', 'mai', 'right in, right on', 'b', 'right in'], ['बाट', 'bata', 'from', 'b', 'from'], ['बाटै', 'batai', 'right from', 'b', 'right from'], ['देखि', 'dekhi', 'from, since', 'b', 'since'], ['देखिन्', 'dekhin', 'from, since', 'b', 'since'], ['सम्म', 'samma', 'until, as far as', 'b', 'until'],
  ['संग', 'sanga', 'with', 'b', 'with'], ['संगै', 'sangai', 'together with', 'b', 'together with'], ['सित', 'sita', 'with', 'b', 'with'], ['तिर', 'tira', 'towards', 'b', 'towards'], ['तर्फ', 'tarpha', 'towards', 'b', 'towards'], ['पछि', 'pachhi', 'after', 'b', 'after'],
  ['अघि', 'aghi', 'before', 'b', 'before'], ['पारि', 'pari', 'across, beyond', 'b', 'beyond'], ['वारि', 'wari', 'this side of', 'b', 'this side of'], ['माथि', 'mathi', 'above, on', 'b', 'above'], ['मुनि', 'muni', 'under', 'b', 'under'], ['भित्र', 'bhitra', 'inside', 'b', 'inside'],
  ['भित्रै', 'bhitrai', 'right inside', 'b', 'right inside'], ['बाहिर', 'bahira', 'outside', 'b', 'outside'], ['बिच', 'bich', 'between, in the middle of', 'b', 'between'], ['बिना', 'bina', 'without', 'b', 'without'], ['नेर', 'nera', 'near', 'b', 'near'], ['भरि', 'bhari', 'all over, full of', 'b', 'all over'],
  ['भर', 'bhar', 'all through', 'b', 'all through'], ['भन्दा', 'bhanda', 'than', 'b', 'than'], ['जस्तो', 'jasto', 'like', 'b', 'like'], ['जस्ता', 'jasta', 'like', 'b', 'like'], ['जस्ति', 'jasti', 'like', 'b', 'like'], ['जस्तै', 'jastai', 'just like', 'b', 'just like'], ['झैं', 'jhai', 'like, as if', 'b', 'like'],
  ['पनि', 'pani', 'too, even', 'a', 'too'], ['नि', 'ni', 'too; you know', 'a', '(you know)'], ['नै', 'nai', 'the very, only', 'a', '(that very one)'], ['त', 'ta', 'as for', 'a', '(as for)'], ['चाहिं', 'chahi', 'that one', 'a', '(that one)'], ['वाला', 'wala', 'the one with', 'b', 'the one with'], ['वालि', 'wali', 'the one with', 'b', 'the one with'],
  ['निर', 'nira', 'near', 'b', 'near'], ['समेत', 'samet', 'even, including', 'b', 'including'], ['हो', 'ho', 'oh …!', 'a', '(calling out)'], ['लाग्दो', 'lagdo', '-looking, -inducing', 'a', '-like'], ['हिन', 'hin', 'without', 'b', 'without'],
  ['सरि', 'sari', 'like', 'b', 'like'], ['तिरै', 'tirai', 'right towards', 'b', 'right towards'], ['निरै', 'nirai', 'right by', 'b', 'right by'], ['चैं', 'chai', 'that one', 'a', '(that one)'], ['बाहेक', 'bahek', 'except', 'b', 'except'], ['छेउ', 'chheu', 'beside', 'b', 'beside'], ['जति', 'jati', 'as many as there are', 'b', 'all the']]
  .map(([x, r, m, at, en]) => ({ x, f: fold(x), r, m, at, en })).sort((a, b) => b.f.length - a.f.length);
const SMALLS = new Set(['small joining words', 'to be', 'calls and fillers', 'I, you, we', 'this, that, who, where']); // too short and too common to be half of another word
const HELP = { 'दिनु': '(for someone)', 'हाल्नु': '(right then)', 'सक्नु': '(already)', 'राख्नु': '(and keep it that way)', 'छाड्नु': '(for good)', 'छोड्नु': '(for good)', 'बस्नु': '(and stay)', 'रहनु': 'keep', 'माग्नु': '(asking for it)', 'हेर्नु': '(to see)', 'पठाउनु': '(and send)', 'जानु': '(and that’s that)', 'आउनु': '(coming this way)' };

/* What someone's in the middle of doing: गाइरहेछ, and the short गाइराछ and गाइरैछ people really say */
const ONGOING = ['रहे', 'रा', 'रै'].flatMap(s => [['छु', 'chhu', 'I am {g}'], ['छौं', 'chhau', 'we are {g}'], ['छौ', 'chhau', 'you are {g}'], ['छन्', 'chhan', 'they are {g}'], ['छिन्', 'chhin', 'she is {g}'], ['छ', 'chha', 'he/she/it is {g}'],
  ...(s === 'रै' ? [] : [['को', 'ko', 'been {g}, that is {g}'], ['का', 'ka', 'been {g}, that are {g}'], ['कि', 'ki', 'been {g}, that is {g}'], ['थ्यो', 'thyo', 'was {g}'], ['थें', 'the', 'I was {g}'], ['थे', 'the', 'they were {g}'], ['थ्यौ', 'thyau', 'you were {g}'], ['थ्यौं', 'thyau', 'we were {g}']])]
  .map(([x, r, en]) => ({ f: fold(s + x), r: { रहे: 'rahe', रा: 'ra', रै: 'rai' }[s] + r, en })));

/* ---------- the word bank ---------- */
const brief = m => { const x = m.split(/[;,]/)[0].replace(/^he\/she\/it /, ''); return x.replace(/^\([^)]*\)\s*|\s*\([^)]*\)$/g, '') || x; }; // under a word in a line: came, not he/she/it came; do!, not do! (for someone)
const first = m => { const x = String(m).replace(/\s*\(.*?\)\s*/g, ' ').split(/[;,]/).map(y => y.trim()).find(Boolean); return x || String(m).replace(/[()]/g, ''); };
const MANY = { person: 'people', child: 'children', man: 'men', woman: 'women', leaf: 'leaves', foot: 'feet', tooth: 'teeth', wife: 'wives', life: 'lives' };
const many = w => (MANY[w] || (/[^s]s$|^(i|you|we|they|he|she|me|people|money|water)$/i.test(w) || /[^a-z]/i.test(w) ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|sh|ch|x)$/.test(w) ? w + 'es' : w + 's'));
function bank(text) {
  const list = [], X = new Map(), F = new Map(), L = new Map(), N = new Map(), S = {}, link = new Map(), hard = new Map();
  const put = (m, k, v) => { if (k && !m.has(k)) m.set(k, v); }, stem = (map, kind, f, v) => { const m = map[kind] = map[kind] || new Map(); put(m, f, v); };
  let group = ''; const ABC = new Map(); // jau = जाऊँ: an ABC spelling that would be read as something else (जौ, barley)
  for (const line of String(text).split(/\r?\n/)) {
    const head = line.match(/^#\s*-{4,}\s*(.*?)\s*-{4,}/); if (head) group = head[1];                            // # ---------- animals ----------
    if (!line.trim() || line[0] === '#') continue;
    const to = line.match(/^([a-z/-]+)\s*=\s*([^|]*?)\s*(?:\|\s*(.*?)\s*)?$/); if (to) { to[1].split('/').forEach(x => put(ABC, rraw(x), { w: to[2], mean: to[3] || '' })); continue; }
    const [w, r, m, e, k] = line.split('|').map(x => (x || '').trim()); if (!w || !m) continue;
    const ws = w.split('/').map(x => x.trim()).filter(Boolean), rs = (r || '').split('/').map(x => x.trim()).filter(Boolean);
    const it = { w: ws[0], alt: ws, roman: rs[0] || roman(ws[0]), romans: rs, mean: m, emoji: e || '', verb: /^v\b/.test(k || ''), kind: k || '', group };
    if (it.verb) it.e = eng(m);
    it.short = it.verb ? 'to ' + it.e.v : first(m); list.push(it);
    if (it.kind !== 'n') ws.forEach(x => put(X, norm(x), it));
  }
  const alone = it => it.kind !== 'n'; // a thing that sounds just like a command (खोज) counts only with an ending on it: N
  list.forEach(it => alone(it) && it.alt.forEach(x => put(F, fold(x), it)));
  list.forEach(it => alone(it) && it.alt.forEach(x => put(L, loose(fold(x)), it)));
  list.forEach(it => !it.verb && it.kind[0] !== '=' && !SMALLS.has(it.group) && it.alt.forEach(x => put(N, fold(x), it)));
  list.forEach(it => { if (!it.verb) return;
    it.alt.forEach((x, i) => { const s = stems(x, i ? it.romans[i] : it.roman, it.kind);
      s.list.forEach(([kind, f, r]) => stem(S, kind, f, { it, r })); s.link.forEach(k => put(link, k, { it, r: s.rlink })); s.hard.forEach(k => put(hard, k, { it, r: s.rlink.replace(/i$/, '') })); });
  });

  const joined = (stem, end) => (/^am/.test(end) && /[eiou]$|aa$/.test(stem) ? stem + end.slice(1) : stem + end); // दिम्ला is dimla, आम्ला aamla
  const plain = it => { // kind '= पर्नु' marks a form with a meaning of its own (पर्छ: must); it still counts as its dictionary word
    const of = it.kind[0] === '=' ? X.get(norm(it.kind.slice(1))) : null, b = of || it;
    return { src: it, roman: it.roman, mean: it.mean, short: it.short, emoji: it.emoji || b.emoji, base: b.w, baseRoman: b.roman, baseMean: b.mean, ends: [], verb: b.verb, given: !!of, it: b }; };
  const ofVerb = (v, end, no) => { const m = say(no ? end.no || 'not: ' + end.en : end.en, v.it.e);
 return { roman: (no ? 'na' : '') + joined(v.r, end.r), mean: m, short: brief(m), emoji: v.it.emoji, base: v.it.w, baseRoman: v.it.roman, baseMean: v.it.mean, ends: [], verb: true, not: !!no, call: /^(\{v\}|don’t \{v\})!/.test(end.en), it: v.it }; };
  function verb(f, only) { // a verb form as [stem, ending], the likeliest reading first (गर्छु: गर् + छु); only: this verb and no other
    const at = (kind, k) => { const v = S[kind] && S[kind].get(k); return v && (!only || v.it === only) ? v : null; };
    let late = null;
    for (const e of VEND) if (f.length > e.f.length && f.endsWith(e.f)) { const v = at(e.kind, f.slice(0, f.length - e.f.length)); if (v) { if (!e.late) return [v, e]; late = late || [v, e]; } }
    const v = at('0', f); return v ? [v, NOW] : late;
  }
  const them = m => m.replace(/^(I|he, she|he|she|they|we, us|we)\b/, x => ({ I: 'me', he: 'him', she: 'her', they: 'them', we: 'us', 'we, us': 'us', 'he, she': 'him, her' })[x]);
  function ended(r, end) { // put a noun ending's meaning round what the word means
    if (end.r === 'lai' && /^to /.test(r.short) && r.verb) end = Object.assign({}, end, { m: 'for, in order to', en: 'in order' });     // गर्नलाई: in order to do
    const base = end.f === 'हरु' ? many(r.short) : r.short, s = end.f === 'हरु' ? base : end.at === 'b' ? end.en + ' ' + them(base) : r.short + (end.en === '-like' ? '-like' : end.en[0] === '(' ? '' : ' ' + end.en);
    return Object.assign({}, r, { roman: r.roman + end.r, short: s, mean: end.f === 'हरु' ? many(first(r.mean)) + (first(r.mean) === r.mean ? '' : ' (' + r.mean + ')') : end.at === 'b' ? end.en + ' ' + them(SMALLS.has((r.it || {}).group) ? r.mean.split(';')[0] : r.mean) : r.mean + ' ' + end.en, ends: r.ends.concat({ x: end.x, r: end.r, m: end.m }) });
  }
  const VOWELS = [['ा', 'ो'], ['ि', 'ो'], ['े', 'ो'], ['ो', 'ा'], ['ा', 'ि']]; // राम्रा, राम्री → राम्रो; a called-out साथी हो
  function core(f) { // the word itself: dictionary form, then verb form
    const x = F.get(f); if (x) return plain(x);
    const v = verb(f); return v ? ofVerb(v[0], v[1]) : null;
  }
  function near(f) { // the same word with another last vowel, or stressed with ै (मनै, तिम्रै)
    for (const [a, b] of VOWELS) if (f.endsWith(a) && f.length > 2) { const r = core(f.slice(0, -1) + b); if (r) return Object.assign(r, { near: true }); }
    if (f.endsWith('ै') && f.length > 2) for (const own of [2, 1, 0]) for (const b of ['', 'ो', 'ा', 'ि', 'े']) { const g = f.slice(0, -1) + b, x = F.get(g), r = own ? x && (own < 2 || noun(x)) && plain(x) : core(g); // a thing first, then any word in the bank, then a verb form
      if (r) return Object.assign(r, { roman: r.roman.replace(/[aeiou]*$/, '') + 'ai', ends: r.ends.concat({ x: 'ै', r: 'ai', m: 'stress: that very one, only' }) }); }
    return null;
  }
  /* How the word that's sung is said. बिरानी is found under बिरानो, but it's sung birani: the entry's own roman spelling if one of them sounds
     like the word, else the word read letter by letter. Endings come off first, so लेकको is lek + ko, not lekako. */
  function sayAs(it, w) {
    const k = rkey(roman1(w)), at = f => it.romans.findIndex(f), nth = it.romans.length === it.alt.length ? it.alt.findIndex(x => norm(x) === norm(w)) : -1; if (nth > -1) return it.romans[nth];
    let i = at(r => rkey(r) === k); if (i > -1) return it.romans[i];
    if (norm(w) === norm(it.w)) return it.roman;
    i = at(r => rloose(rkey(r)) === rloose(k)); if (i > -1) return it.romans[i]; if (fold(w) === fold(it.w)) return it.roman;
    const V = { 'ा': 'a', 'ि': 'i', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ु': 'u' }, cut = x => fold(x).replace(/[ािेैोु]$/, ''), end = V[fold(w).slice(-1)];             // another last vowel: ramro → ramri, ramra
    return end && V[fold(it.w).slice(-1)] && cut(w) === cut(it.w) && /[aeiou]$/.test(it.roman) ? it.roman.replace(/[aeiou]+$/, '') + end : roman1(w);
  }
  /* → { roman, from }. from: the dictionary word to show under it, when what's sung is a form of that word ({ w, roman, mean }); null for the
     word itself and for a different word that means the same (डाली isn't a form of हाँगा, only another word for a branch). */
  function sung(w, r) {
    const dict = { w: r.base, roman: r.baseRoman, mean: r.baseMean }; if (!r.src) return { roman: r.near ? roman1(w) : r.roman, from: fold(w) === fold(r.base) ? null : dict }; // a verb form is put together from what's sung already
    let n = norm(w).replace(/\s+/g, ''), tail = '';
    for (let k = r.ends.length - 1; k >= 0; k--) { const e = r.ends[k]; if (e.x === 'ै') break; const f = fold(e.x); let i = n.length - 1; while (i > 0 && fold(n.slice(i)) !== f) i--; if (i < 1) break; tail = e.r + tail; n = n.slice(0, i); }
    const say = sayAs(r.src, n), a = fold(n), b = fold(r.src.w), kin = a === b || a.replace(/[ािेैोु]$/, '') === b.replace(/[ािेैोु]$/, '') || r.ends.some(e => e.x === 'ै');
    return { roman: say + tail, from: r.given || r.verb ? (fold(w) === fold(r.base) ? null : dict) : kin ? (a === b && !tail ? null : dict) : tail ? { w: n, roman: say, mean: r.baseMean } : null };
  }
  const HELPERS = Object.keys(HELP).map(w => list.find(it => it.verb && it.alt.includes(w))).filter(Boolean);
  const twoVerbs = (no, b, r, m, end, call) => ({ roman: (no ? 'na' : '') + r, mean: m, short: brief(m), emoji: b.it.emoji, base: b.it.w, baseRoman: b.it.roman, baseMean: b.it.mean, ends: [end], verb: true, not: no, call, it: b.it });
  const ongoing = (no, b, e) => twoVerbs(no, b, b.r + e.r, say(no ? e.en.replace(/^(I am|(?:he\/she\/it|she) is|(?:you|we|they) are|was|(?:I) was|(?:you|we|they) were)/, '$1 not') : e.en, b.it.e), { x: 'रहनु', r: 'rahanu', m: 'to keep on doing it' });
  function helped(no, b, it, v) { // भइगयो: it became
    const been = b.it.w === 'हुनु' && it.w === 'जानु', note = been ? 'keep' : HELP[it.alt.find(w => HELP[w])], e = been ? eng('become') : note === 'keep' ? eng('keep ' + b.it.e.g) : b.it.e, m = say(no ? v[1].no || 'not: ' + v[1].en : v[1].en, e) + (note === 'keep' ? '' : ' ' + note);
    return twoVerbs(no, b, b.r + joined(v[0].r, v[1].r), m, { x: it.w, r: it.roman, m: been ? 'to become' : note === 'keep' ? 'to keep on doing it' : note.replace(/[()]/g, '') }, /^\{v\}!/.test(v[1].en));
  }
  function pair(f) { // two verbs in one word: गरिदेऊ, हेरिरहन्छु, भैसक्यो, and गर्देऊ for गरिदेऊ
    for (const no of f[0] === 'न' ? [false, true] : [false]) { const g = no ? f.slice(1) : f;
      for (const e of ONGOING) if (g.length > e.f.length + 1 && g.endsWith(e.f)) { const b = link.get(g.slice(0, -e.f.length)); if (b && b.it.w !== 'रहनु') return ongoing(no, b, e); }
      for (let i = g.length - 1; i > 1; i--) {
        const l = g.slice(0, i), a = link.get(l), h = a ? null : hard.get(l); if (!a && !h) continue;
        for (const it of a ? HELPERS : HELPERS.filter(x => x.w === 'दिनु')) { const v = verb(g.slice(i), it); if (v) return helped(no, a || h, it, v); }
      } }
    return null;
  }
  /* An ending goes on a thing, a person, a verb's -नु, -ने or -एको form: not on a call (ना + मै isn't नामै), nor on "it became" (भाकै is भाका, a tune),
     nor on a command (बोलमा is in the words, not in speak!) or a tiny joining word (भोको is hungry, not of भो). */
  const TINY = new Set(['small joining words', 'to be', 'calls and fillers', 'more words from songs and everyday talk']), tiny = it => !it.verb && TINY.has(it.group) && (fold(it.w).match(/[क-ह]/g) || []).length < 2;
  const canEnd = (b, e) => !(b.call && !b.ends.length && e.r !== 'ta') && !(/^(ko|ka|ki|kai|le|ma|mai|lai)$/.test(e.r) && !b.ends.length && tiny(b.it)) && norm(b.it.w) !== norm(e.x) && !(b.it.group === 'calls and fillers' && e.r !== 'ho') && !(b.verb && e.r === 'jati') && !(b.given && b.verb && e.at === 'b' && /(छ|छे|छु|छौ|छौं|छन्|यो|यौ|थे|भा|गो|भने)$/.test(norm(b.src.w)));
  function dev(f, depth) {
    let r = core(f) || pair(f); if (r) return r;
    if (f[0] === 'न' && f.length > 2) { const v = verb(f.slice(1)); if (v && v[1].late < 2) return ofVerb(v[0], v[1], true); }
    let late = null; // an ending on a word that's only nearly there (परा for परी) waits: परानै is परान + ै
    if (depth < 3) for (const e of ENDS) if (f.length > e.f.length && f.endsWith(e.f)) { const g = f.slice(0, -e.f.length); let b = dev(g, depth + 1); if (e.at === 'b' && (!b || !canEnd(b, e) || SMALLS.has(b.it.group))) { const x = N.get(g); b = x ? plain(x) : b; } // जूनमा: on the moon, not in which
      if (b && canEnd(b, e)) { if (!b.near) return ended(b, e); late = late || ended(b, e); } }
    const n = near(f); if (n && !n.near) return n; if (late) return late;
    const z = (f.match(/[क-ह]/g) || []).length > 1 && S.Z && S.Z.get(f); return z && (!n || n.verb) ? ofVerb(z, NOW) : n;                      // बना!, जगा!: a rough command, after everything else
  }
  const noun = it => it && !it.verb && it.kind[0] !== '=' && !SMALLS.has(it.group) ? it : null;
  function two(f) { // two words said as one: फूलपाती is flower + leaf, जूनतारा moon + star. Both have to be words of their own; the second can have an ending
    const two = x => (x.match(/[अ-ह]/g) || []).length > 1; for (let i = f.length - 2; i > 1; i--) { if (!/^[अ-ह]/.test(f.slice(i)) || !two(f.slice(0, i)) || !two(f.slice(i))) continue; const a = noun(F.get(f.slice(0, i))); if (!a) continue;
      const b = dev(f.slice(i), 2); if (!b || b.verb || !noun(b.it)) continue; const m = first(a.mean) + ' + ' + first(b.baseMean);
      const say = sayAs(a, f.slice(0, i)) + sung(f.slice(i), b).roman; return Object.assign({}, b, { roman: say, mean: b.ends.length ? m + ' (' + b.ends.map(e => e.m).join('; ') + ')' : m, short: m, emoji: a.emoji || b.emoji, base: a.w + b.base, baseRoman: a.roman + b.baseRoman, baseMean: m, src: null }); }
    return null;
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
    list.forEach(it => alone(it) && it.romans.forEach(r => { put(R.raw, rraw(r), it); put(R.x, rkey(r), it); }));
    list.forEach(it => { if (!alone(it)) return; put(R.x, rkey(it.roman), it); it.alt.forEach(w => put(R.x, rkey(roman(w)), it)); });
    R.x.forEach((it, k) => { if (!/^(small joining words|calls and fillers)$/.test(it.group)) put(R.l, rloose(k), it); });
    const rank = e => (e.en === '{v}!' ? 0 : 1);                                                    // aau is आऊ (come!) before आउँ (let me come)
    const ends = VEND.map((e, i) => ({ e, i })).concat({ e: Object.assign({ kind: '0' }, NOW), i: 0 });
    for (const [name, key] of [['raw', rraw], ['snd', rkey]]) {
      const st = {}; list.forEach(it => { if (it.verb) it.alt.forEach((w, i) => new Set((i ? [] : it.romans).concat(it.romans[i] || [], roman(w))).forEach(r => stems(w, r, it.kind).list.forEach(([kind, , x]) => { if (kind === 'Z') return; stem(st, kind, key(x), { it, r: x }); if (kind === 'P' && /u$/.test(x)) stem(st, kind, key(x + 'n'), { it, r: x + 'n' }); }))); });
      R[name + 'v'] = { st, ends: ends.flatMap(x => [x.e.r].concat(/ौं/.test(x.e.f) ? x.e.r.replace(/au(?=$|la$)/, 'aun') : []).map(r => ({ e: x.e, i: x.i, k: key(r) }))).sort((a, b) => a.e.late - b.e.late || b.k.length - a.k.length || rank(a.e) - rank(b.e) || a.e.f.length - b.e.f.length || a.i - b.i) };
    }
    R.n = new Map(); list.forEach(it => !it.verb && it.kind[0] !== '=' && !SMALLS.has(it.group) && it.romans.concat(it.alt.map(roman)).forEach(r => put(R.n, rkey(r), it))); // a thing, for an ending to go on: palma, palama
    R.nouns = ENDS.map(e => ({ e, k: rkey(e.r) })).sort((a, b) => b.k.length - a.k.length);
    R.link = new Map(); link.forEach(b => b.r && put(R.link, rkey(b.r), b)); R.hard = new Map(); hard.forEach(b => b.r && put(R.hard, rkey(b.r), b));
    R.on = ONGOING.map(e => ({ e, k: rkey(e.r) })).sort((a, b) => b.k.length - a.k.length);
  }
  function rpair(k) { // gardeu, banaidiula, herirachu
    for (const no of /^na/.test(k) ? [false, true] : [false]) { const g = no ? k.slice(2) : k;
      for (const { e, k: x } of R.on) if (g.length > x.length + 1 && g.endsWith(x)) { const b = R.link.get(g.slice(0, -x.length)); if (b && b.it.w !== 'रहनु') return ongoing(no, b, e); }
      for (let i = g.length - 2; i > 1; i--) { const l = g.slice(0, i), a = R.link.get(l), b = a || R.hard.get(l), v = b && rverb(g.slice(i), 'sndv'); if (v && !v[1].late && (a ? HELPERS.includes(v[0].it) : v[0].it.w === 'दिनु')) return helped(no, b, v[0].it, v); } }
    return null;
  }
  function rverb(k, how) {
    const T = R[how]; let late = null;
    for (const { e, k: x } of T.ends) if (k.length > x.length && k.endsWith(x)) { const m = T.st[e.kind], v = m && m.get(k.slice(0, k.length - x.length)); if (v) { if (!e.late) return [v, e]; late = late || [v, e]; } }
    return late;
  }
  const stressed = it => Object.assign(plain(it), { ends: [{ x: 'ै', r: 'ai', m: 'stress: that very one, only' }] });
  function rom(raw, k, depth) {
    let x = raw && R.raw.get(raw); if (x) return plain(x);
    let v = raw && raw.length > 2 && rverb(raw, 'rawv'); if (v && !v[1].late) return ofVerb(v[0], v[1]);
    x = R.x.get(k); if (x) return plain(x);
    v = rverb(k, 'sndv') || v; if (v) return ofVerb(v[0], v[1]);
    const two = !depth && k.length > 4 && rpair(k); if (two) return two;
    if (/^na/.test(k) && k.length > 4) { const n = rverb(k.slice(2), 'sndv'); if (n && n[1].late < 2) return ofVerb(n[0], n[1], true); }
    if (/[^l]ai$/.test(k) && k.length > 5) for (const b of ['', 'o', 'a', 'i']) { const z = R.x.get(k.slice(0, -2) + b); if (z) return stressed(z); }                   // muskanai: the smile itself, not of a mouse
    if (depth < 3) for (const { e, k: s } of R.nouns) if (k.length > s.length + 1 && k.endsWith(s)) { const g = k.slice(0, -s.length); let b = rom('', g, depth + 1); if (b && !canEnd(b, e)) { const n = R.n.get(g) || (g.length > 3 && /a$/.test(g) && R.n.get(g.slice(0, -1))); b = n && plain(n); } if (b && canEnd(b, e)) return ended(b, e); }
    const y = k.length > 2 && R.l.get(rloose(k)); if (y) return plain(y);
    if (/[aieo]$/.test(k) && k.length > 3) { const z = R.x.get(k.slice(0, -1) + (k.endsWith('o') ? 'a' : 'o')); if (z) return plain(z); }
    if (k.endsWith('ai') && k.length > 4) for (const b of ['', 'o', 'a', 'i']) { const z = R.x.get(k.slice(0, -2) + b); if (z) return stressed(z); }
    return null;
  }
  /* Other ways people type it, tried when nothing else fits: bolney (bolne), mailay (maile), tesaile (tyasaile), yesto (yasto), lyayeu (lyayau). */
  const HEAD = [[/^te(?=[sth])/, 'tya'], [/^ye(?=[sth])/, 'ya']], TAIL = [[/ey(?=$|ko$)/, 'e'], [/lay$/, 'le'], [/ay$/, 'e'], [/yew$|yeu$/, 'yau'], [/the[uw]$/, 'thyau'], [/theo$/, 'thyo'], [/aw$/, 'au'], [/nch$/, 'ncha'], [/hru(?=$|ko$|lai$|ma$|le$)/, 'haru']];
  function retyped(t) {
    const h = HEAD.reduce((x, [a, b]) => x.replace(a, b), t), ends = x => TAIL.filter(([a]) => a.test(x)).map(([a, b]) => x.replace(a, b));
    for (const x of new Set([...ends(t), h, ...ends(h)])) if (x !== t) { const r = abcWord(x, 0, true); if (r) return r; } return null;
  }
  /* A word in ABC letters. v is often bh (vanda, bhanda: than); a word with no vowel (hmm, mmm) is a sound unless the bank has it just so (k). */
  function abcWord(w, mode, again) {
    if (!R) romans(); const raw = rraw(w), own = ABC.get(raw);
    if (own) { const r = own.w === '-' ? null : own.w ? look(own.w) : sound(own.mean); return r && own.w && own.mean ? Object.assign({}, r, { mean: own.mean, short: brief(own.mean) }) : r; }
    const x = R.raw.get(raw); if (x) return plain(x); if (mode === 2 || !/[aeiouy]/.test(raw)) return null;
    const bh = /v/.test(raw) && raw.replace(/v/g, 'bh'), v = bh && (R.raw.get(bh) || R.x.get(rkey(bh))); if (v) return plain(v); const vb = bh && (rverb(bh, 'rawv') || rverb(rkey(bh), 'sndv')); if (vb && !vb[1].late) return ofVerb(vb[0], vb[1]);
    if (bh && /^nabh/.test(bh)) { const n = rverb(rkey(bh.slice(2)), 'sndv'); if (n && !n[1].late) return ofVerb(n[0], n[1], true); }
    return rom(raw, rkey(w), 0) || (again ? null : retyped(raw));
  }
  const NOTES = new Set('सा रे ग गा म मा प पा ध धा नि'.split(' ').map(fold)), SCAT = new Set([...NOTES, ...'ता त रा र ना न ला ल नन नाना हा ह हे हो हु ओ आ अ उ दा दि दे टा टु डा डु झ्या'.split(' ').map(fold)]);
  const sound = (mean, emoji) => ({ src: null, roman: '', mean, short: first(mean), emoji, base: '', baseRoman: '', baseMean: mean, ends: [], verb: false, sound: true, it: { w: '', group: 'calls and fillers', kind: '' } });
  const memo = new Map();
  /* look('मनमा') → { word, roman, mean: 'in heart, mind', short: 'in heart', emoji, base: 'मन', baseMean, ends: [{ x: 'मा', m: 'in, on, at' }], verb }, or null.
     devLine: what abc() says about the line, for a word in ABC: 1 it's English, 2 it's English unless it's spelled just like a Nepali word. */
  function look(raw, devLine) {
    const w = bare(raw); if (!w) return null;
    const key = (devLine === 2 ? '2' : devLine ? '1' : '0') + w; if (memo.has(key)) return memo.get(key);
    let r = null;
    if (isDev(w)) {
      const n = norm(w).replace(/\s+/g, ''), f = fold(n), bits = w.split(/[-–]/).filter(Boolean), ex = X.get(n), again = !ex && bits.length > 1 && bits.every(x => norm(x) === norm(bits[0])) ? look(bits[0], devLine) : null; // ना-ना, निला-निला: the same word again
      const half = n.slice(0, n.length / 2), twice = n.length > 3 && half + half === n; let say = null;
      if (bits.length > 1 && !ex && !again && bits.every(x => SCAT.has(fold(x)))) r = bits.every(x => NOTES.has(fold(x))) ? sound('notes of the scale (sa re ga ma, like do re mi)', '🎼') : sound('(a sung sound)', '🎶');
      else if (again) { r = again; say = bits.map(() => again.roman).join('-'); } else
      r = ex ? plain(ex) : (twice && n.length > 7 && !/[-–]/.test(w) && look(half, devLine)) || dev(f, 0); if (!ex && !again && twice && r && r.word === half) say = r.roman + r.roman;                                                  // कहाँकहाँ, said twice in one word
      if (!r && /[-–]/.test(w)) { const ps = w.split(/[-–]/).filter(Boolean), rs = ps.map(x => look(x, devLine)); r = rs.find(Boolean) || null; if (r) say = ps.map((x, i) => (rs[i] ? rs[i].roman : roman(x))).join('-'); } // झन्-झन्, हाँसी-हाँसी
      if (!r && twice) { r = look(half, devLine); if (r) say = r.roman + r.roman; }
      if (!r) { const m = n.match(/^(.{2,})ै(\1.*)$/), y = m && look(m[2], devLine); if (y) { const one = first(y.baseMean).replace(/^to /, ''); r = Object.assign({}, y, { mean: one + ' after ' + one, short: one + ' after ' + one }); say = roman1(m[1]) + 'ai' + y.roman; } } // खोलैखोला: river after river
      if (!r) { const m = n.replace(/(..?)\1{2,}/g, '$1$1'); if (m !== n) { r = look(m, devLine); if (r) say = roman1(n); } }                       // सुरुरुरुरु, drawn out
      r = r || lax(f) || two(f);
      if (r && r.sound) { say = bits.map(x => roman(x)).join('-'); r = Object.assign({}, r, { word: w, roman: say, base: w, baseRoman: say, from: null }); } else
      if (r) { const o = sung(say ? r.word : w, r); r = Object.assign({}, r, { word: w, roman: say || o.roman, from: o.from }); }
    } else if (/[a-z]/i.test(w) && !isEng(w, devLine)) { r = abcWord(w.toLowerCase(), devLine); if (r) r = Object.assign({}, r, { word: w, roman: w.toLowerCase(), from: rkey(w) === rkey(r.baseRoman) ? null : { w: r.base, roman: r.baseRoman, mean: r.baseMean } }); }
    memo.set(key, r);
    return r;
  }
  /* The same word for other people: झर्‍यो (he, it) → झरी (she), झरे (they), झरेँ (I)… and राम्री → राम्रो, राम्रा. [{ w, roman, who, on }], or [] for a word
     that doesn't change. on: the one asked about. Used to show a word's family, and to put a line right when something else is sung. */
  function forms(raw, base) { // base: the dictionary word it's known to come from, where it could be read two ways
    let w = norm(bare(raw)).replace(/\s+/g, ''), r = (base && as(w, base)) || look(w); if (r && !isDev(w)) { w = nepali(w, r.base); r = w ? (base && as(w, base)) || look(w) : null; } if (!r) return [];
    const out = (list, stem) => { const L = list.map(([who, x]) => ({ who, w: stem + x })); return L.some(o => fold(o.w) === fold(w)) ? L.map(o => ({ who: o.who, w: tidy(o.w), roman: (look(o.w) || { roman: roman(o.w) }).roman, on: fold(o.w) === fold(w) })) : []; };
    if (r.verb || (r.it && r.it.group === 'to be')) for (const [re, list] of PEOPLE) { const m = w.match(re); if (m) { const L = out(list(m), w.slice(0, m.index)); if (L.length) return L; } }
    if (!r.verb && /ो$/.test(norm(r.base)) && /[ोािीै]$/.test(w) && fold(w).slice(0, -1) === fold(r.base).slice(0, -1)) return out([['he, it', 'ो'], ['she', 'ी'], ['they, many', 'ा'], ['stressed', 'ै']], w.slice(0, -1));
    return [];
  }
  /* A word sung in place of another form of the same verb: झरी for झर्‍यो is "she fell", not झरी the steady rain. null if it isn't a form of it. */
  function as(raw, base) {
    const b = bare(raw), w = norm(isDev(b) ? b : spell(b)), it = base && w ? list.find(x => x.verb && x.w === base) : null, v = it ? verb(fold(w), it) : null; if (!v) return null;
    const r = ofVerb(v[0], v[1]), she = r.mean.match(/^having [^;]+; (she .+)$/); if (she) { r.mean = she[1]; r.short = brief(she[1]); }
    return Object.assign(r, { word: b, roman: isDev(b) ? r.roman : b.toLowerCase(), from: fold(w) === fold(base) ? null : { w: base, roman: r.baseRoman, mean: r.baseMean } });
  }
  /* A word of a timed line: what's sung there, read as a form of the word it was put in place of ({ w, was }). mode: abc() of its line */
  const inLine = (o, mode) => { const b = bare(o.w); return (o.was && as(b, (look(bare(o.was), mode) || {}).base)) || look(b, mode); };
  function nepali(w, base) { // a word in ABC, written in Nepali: a t or d is ट or ड where the word it comes from has one (katyo → काट्यो)
    const d = spell(w), of = x => { const y = look(x); return (!!y && y.base === base) || !!as(x, base); }; if (!d || of(d)) return d;
    const cs = [...base].filter(c => C[c]), hard = { त: 'ट', थ: 'ठ', द: 'ड', ध: 'ढ', न: 'ण' }; let i = 0; const e = [...d].map(c => { if (!C[c]) return c; const b = cs[i++]; return hard[c] === b ? b : c; }).join(''); return of(e) ? e : '';
  }
  /* One word typed in ABC → how it's written in Nepali: ramri → राम्री, jhari → झरी. A form the bank knows if one sounds like it, else letter by letter. */
  function spell(t) {
    const own = ABC.get(rraw(t)); if (own && isDev(own.w)) return own.w;
    const k = rkey(t), r = k ? look(k === norm(t) ? k : norm(t)) : null; if (!k) return '';
    if (r) for (const w of [r.base].concat(r.src ? r.src.alt : [], forms(r.base).map(f => f.w))) { const x = look(w); if (x && rkey(x.roman) === k) return w; }
    const d = toDev(t), x = /[क-ह]$/.test(d) ? look(d + '्') : null; return x && x.verb && rkey(x.roman) === k ? d + '्' : d;   // a verb that ends in a consonant: jharin → झरिन्
  }
  return { list, look, as, inLine, forms, spell, size: list.length };
}
const TC = { chh: 'छ', kh: 'ख', gh: 'घ', ch: 'च', jh: 'झ', th: 'थ', dh: 'ध', ph: 'फ', bh: 'भ', sh: 'श', ng: 'ङ', k: 'क', g: 'ग', j: 'ज', z: 'ज', t: 'त', d: 'द', n: 'न', p: 'प', f: 'फ', b: 'ब', m: 'म', y: 'य', r: 'र', l: 'ल', w: 'व', v: 'व', s: 'स', h: 'ह', x: 'छ', c: 'क', q: 'क' };
const TV = { aa: ['आ', 'ा'], ai: ['ऐ', 'ै'], au: ['औ', 'ौ'], ou: ['औ', 'ौ'], ee: ['ई', 'ी'], oo: ['ऊ', 'ू'], a: ['अ', ''], i: ['इ', 'ि'], u: ['उ', 'ु'], e: ['ए', 'े'], o: ['ओ', 'ो'] };
function toDev(t) {
  const s = norm(t).replace(/[^a-z]/g, ''); let out = '', open = false;                                      // open: the last letter is a consonant still waiting for its vowel
  for (let i = 0; i < s.length;) {
    if (/[aeiou]/.test(s[i])) { const v = TV[s.substr(i, 2)] ? s.substr(i, 2) : s[i], last = i + v.length === s.length; out += open ? (v === 'a' && last ? 'ा' : v === 'i' && last ? 'ी' : TV[v][1]) : TV[v][0]; open = false; i += v.length; continue; }
    const c = [3, 2, 1].map(n => s.substr(i, n)).find(x => TC[x]); if (!c) { i++; continue; }
    out += (open ? '्' : '') + TC[c]; open = true; i += c.length;
  }
  return out;
}
/* Who a verb form is about, by its last part. [what it ends in, the endings that can stand there] */
const tidy = s => s.replace(/र्य/g, 'र्\u200dय').replace(/([ेैोौिी])ं$/, '$1ँ').replace(/([एुौ])ं$/, '$1ँ');                                         // झर्‍यो, झरेँ, as they're usually written
const CHHA = [['he, it', 'छ'], ['she', 'छे'], ['they', 'छन्'], ['she (polite)', 'छिन्'], ['I', 'छु'], ['you', 'छौ'], ['we', 'छौं']], THYO = [['he, it', 'थ्यो'], ['she', 'थी'], ['they', 'थे'], ['she (polite)', 'थिन्'], ['I', 'थें'], ['you', 'थ्यौ'], ['we', 'थ्यौं']];
const PEOPLE = [
  [/(छ|छे|छन्|छिन्|छु|छौ|छौं)$/, () => CHHA], [/(थ्यो|थी|थि|थे|थिन्|थें|थ्यौ|थ्यौं)$/, () => THYO],
  [/(को|की|कि|का)$/, () => [['he, it', 'को'], ['she', 'की'], ['they', 'का']]], [/(ला|ली|लि|लान्|लिन्)$/, () => [['he, it', 'ला'], ['she', 'ली'], ['they', 'लान्'], ['she (polite)', 'लिन्']]],
  [/(?:्यो|्यौ|्यौं|(?<=[क-ह])(?:ी|ि|े|ें|िन्))$/, () => [['he, it', '्यो'], ['she', 'ी'], ['they', 'े'], ['she (polite)', 'िन्'], ['I', 'ें'], ['you', '्यौ'], ['we', '्यौं']]],
  [/(?:यो|यौ|यौं|ई|इ|ए|एं|इन्)$/, () => [['he, it', 'यो'], ['she', 'ई'], ['they', 'ए'], ['she (polite)', 'इन्'], ['I', 'एं'], ['you', 'यौ'], ['we', 'यौं']]]];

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
/* Starts tapped for some of a line's words (null for the rest): the ones between two taps are placed by their syllables, the ones before the first
   or after the last at the pace of the ones that were tapped. */
function fill(at, ws) {
  const out = at.slice(0, ws.length), syl = ws.map(w => syllables(w) + 0.35), sum = (a, b) => syl.slice(a, b).reduce((x, y) => x + y, 0), has = ws.map((w, i) => i).filter(i => isFinite(parseFloat(out[i]))); if (!has.length) return null;
  const a = has[0], b = has[has.length - 1], pace = b > a ? (out[b] - out[a]) / sum(a, b) : 0.28;
  has.forEach((p, k) => { const q = has[k + 1]; if (q) for (let i = p + 1; i < q; i++) out[i] = out[p] + (out[q] - out[p]) * sum(p, i) / sum(p, q); });
  for (let i = a - 1; i >= 0; i--) out[i] = out[i + 1] - pace * syl[i];
  for (let i = b + 1; i < ws.length; i++) out[i] = out[i - 1] + pace * syl[i - 1];
  return out.map(r2);
}
/* A line's timing is kept under a short code of its words, so a chorus tapped once times every repeat, and timings survive a song's lines being timed again. */
function lineKey(text) {
  const s = norm(text); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/* Small words singers throw in: a line that only differs by these is the same line to someone learning it. */
const FILL = new Set('हे ए ओ ओइ होइ हो हा हाइ हाय नि है आ उ ह ऐ रे अरे अहो ओहो लौ ल ला त अनि he ye e o oi hoi ho ha hai haay ni aa u re are aha oho lau la ta'.split(' ').map(fold));
/* The lines worth learning: each different line once, in the order they're first sung, with how often it comes. A line with only हे or नि added, and
   a line that is two others put together, count as repeats. Gives every sung word its place: word.to = [which line in the list, which word], or null. */
function unique(T) {
  const U = [], at = new Map(), core = l => l.words.map(o => fold(bare(o.w))), keep = c => c.map((w, j) => j).filter(j => c[j] && !FILL.has(c[j])), sig = c => keep(c).map(j => c[j]).join(' ') || c.join(' ');
  const S = T.map(l => (l.x ? core(l) : null)), G = new Map(); // G: signature → line numbers
  S.forEach((c, i) => { if (!c) return; const g = sig(c); G.set(g, (G.get(g) || []).concat(i)); });
  const split = g => { const ws = g.split(' '); for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), b = ws.slice(i).join(' '); if (a !== g && b !== g && i > 1 && ws.length - i > 1 && G.has(a) && G.has(b)) return [a, b]; } return null; };
  G.forEach((is, g) => { if (split(g)) return; const n = new Map(); is.forEach(i => n.set(T[i].key, (n.get(T[i].key) || 0) + 1)); const k = [...n.keys()].sort((a, b) => n.get(b) - n.get(a) || T[is.find(i => T[i].key === a)].words.length - T[is.find(i => T[i].key === b)].words.length)[0], i = is.find(i => T[i].key === k);
    at.set(g, { i, first: is[0], key: k, x: T[i].x, idx: is.slice() }); });
  G.forEach((is, g) => { const p = split(g); if (p) p.forEach(h => { const u = at.get(h) || null; if (u) u.idx.push(...is); }); });
  [...at].sort((a, b) => a[1].first - b[1].first).forEach(([g, u]) => { u.u = U.length; u.idx.sort((a, b) => a - b); u.times = u.idx.length; U.push(u); });
  T.forEach((l, i) => { const c = S[i]; if (!c) return; const g = sig(c), ps = (split(g) || [g]).map(h => at.get(h)).filter(Boolean), js = keep(c).length ? keep(c) : c.map((w, j) => j); let k = 0;
    l.words.forEach(o => { o.to = null; });
    ps.forEach(u => { const d = S[u.i], r = keep(d).length ? keep(d) : d.map((w, j) => j); if (l.key === u.key) { l.words.forEach((o, j) => { o.to = [u.u, j]; }); return; } r.forEach(q => { if (js[k] != null) l.words[js[k++]].to = [u.u, q]; }); });
    l.u = ps.length ? ps[0].u : -1; });
  /* a line with a हे in front, or two lines in one, borrows the tapped timing of the lines it's made of */
  T.forEach(l => { if (!l.x || l.tapped) return; const ws = l.words; let any = false;
    for (let j = 0; j < ws.length;) { const to = ws[j].to, src = to && T[U[to[0]].i]; if (!src || !src.tapped || src === l) { j++; continue; }
      let k = j; while (k + 1 < ws.length && ws[k + 1].to && ws[k + 1].to[0] === to[0] && ws[k + 1].to[1] > ws[k].to[1]) k++;
      const a = src.words, from = a[to[1]].s, at = j ? ws[j].s : l.t + from - src.t, room = (k + 1 < ws.length ? ws[k + 1].s : l.end) - at, need = a[ws[k].to[1]].e - from, r = need > room && room > 0.3 ? room / need : 1;
      if (j) ws[j - 1].e = Math.max(ws[j - 1].s + 0.05, at); for (let q = j; q <= k; q++) { const o = a[ws[q].to[1]]; ws[q].s = at + (o.s - from) * r; ws[q].e = at + (o.e - from) * r; } any = true; j = k + 1; }
    if (any) l.tapped = 'copy'; });
  return U;
}
/* How fast the stretch round line b is sung next to the same stretch round line a: 1 the same, 1.1 a tenth slower. One line with a longer gap is
   only a pause before the next line, so it takes at least three lines that agree. */
function tempo(L, K, a, b) {
  const gap = i => (L[i + 1] ? L[i + 1].t - L[i].t : 0), rs = [];
  for (let d = -3; d <= 3; d++) if (K[a + d] && K[a + d] === K[b + d]) { const x = gap(a + d), y = gap(b + d); if (x > 0.4 && y > 0.4 && x < 12 && y < 12) rs.push(y / x); }
  if (rs.length < 3) return 1; rs.sort((x, y) => x - y); const m = rs[rs.length >> 1], near = rs.filter(r => Math.abs(r - m) < 0.05).length;
  return near < 3 || Math.abs(m - 1) < 0.03 ? 1 : Math.max(0.7, Math.min(1.4, m));
}
/* Every line of a song with its words timed. times: tapped starts in seconds after the line starts, { lineKey: […] } for a line tapped the first time
   it's sung, { 'lineKey@2': […] } for its third time. A tapped line times every repeat, at the speed that part of the song is sung, and closer
   together where the next line comes sooner. The rest are estimates. fixes: { lineKey: { word number: what's really sung } }. */
function timeline(lines, times, fixes) {
  times = times || {}; fixes = fixes || {};
  const L = (Array.isArray(lines) ? lines : []).filter(l => l && isFinite(l.t)).map(l => ({ t: Number(l.t), x: String(l.x || '').trim() })), usual = typical(L), K = L.map(l => (l.x ? lineKey(l.x) : '')), nth = [], idx = new Map();
  K.forEach((k, i) => { if (!k) return; const a = idx.get(k) || []; nth[i] = a.length; a.push(i); idx.set(k, a); });
  const gapOf = i => (i + 1 < L.length ? L[i + 1].t - L[i].t : usual), good = (k, m, n) => { const a = times[m ? k + '@' + m : k]; return Array.isArray(a) && a.length === n && a.every(x => isFinite(x)) ? a : null; };
  const lastEnd = (at, ws, gap) => { const n = at.length, syl = ws.slice(0, -1).reduce((a, w) => a + syllables(w), 0), pace = n > 1 && syl ? (at[n - 1] - at[0]) / syl : 0.28; return Math.min(Math.max(gap, at[n - 1] + 0.3), at[n - 1] + Math.max(0.4, Math.min(2.5, pace * (syllables(ws[n - 1]) || 1) * 1.3))); }; // the last word is drawn out a little
  const T = L.map((l, i) => {
    const gap = gapOf(i), ws = tokens(l.x), k = K[i], n = ws.length; let at = null, tapped = '';
    if (k) { at = good(k, nth[i], n); if (at) tapped = 'own'; else for (let m = 0; m < idx.get(k).length && !at; m++) { const a = good(k, m, n); if (!a) continue;
      const r = tempo(L, K, idx.get(k)[m], i), last = a[n - 1] * r, fit = last > gap - 0.3 && last > 0 ? Math.max(0.35, (gap - 0.3) / last) : 1; at = a.map(x => r2(x * r * fit)); tapped = 'copy'; } }
    const est = at ? null : spread(l.x, gap, usual), end = at ? lastEnd(at, ws, gap) : est.end, fx = fixes[k] || {}; if (!at) at = est.at;
    return { i, t: l.t, x: Object.keys(fx).length ? ws.map((w, j) => fx[j] || w).join(' ') : l.x, key: k, n: nth[i] || 0, end: l.t + gap, tapped, words: ws.map((w, j) => Object.assign({ w: fx[j] || w, s: l.t + at[j], e: l.t + (j + 1 < n ? at[j + 1] : end) }, fx[j] ? { was: w } : {})) };
  });
  return T;
}

return { norm, fold, roman, tokens, bare, isDev, abc, isEng, bank, eng, syllables, typical, spread, fill, lineKey, timeline, unique, tempo, toDev };
});
