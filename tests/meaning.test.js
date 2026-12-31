/* The question for Claude about a whole song (lib/meaning.js) and reading the answer back, however it comes. Invented lines only. */
const W = require('../lib/words.js'), M = require('../lib/meaning.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const T = W.timeline([{ t: 1, x: 'यो चिठी आज लेख्छु' }, { t: 5, x: 'पानी पर्यो आज' }, { t: 9, x: 'हे पानी पर्यो आज' }, { t: 13, x: 'मेरो साथी राम्रो' }, { t: 17, x: 'पानी पर्यो आज' }]), U = W.unique(T), song = { id: 'one', title: 'Test Rain', artist: 'Band A' };
const q = M.prompt(song, U, T.filter(l => l.x).map(l => l.u));
ok(/“Test Rain” by Band A/.test(q) && /1 \[4 words\] यो चिठी आज लेख्छु/.test(q) && /2 \[3 words, sung 3 times\] पानी पर्यो आज/.test(q) && !/हे पानी/.test(q), 'the question has each different line once, numbered, with its words counted and how often it’s sung');
ok(/order they’re sung in: 1 2 2 3 2/.test(q) && /with all 3 lines/.test(q) && /"song": "one"/.test(q), 'the order they come in, and which song it is');
ok(/read the whole song and work out its story/.test(q) && /he, she, they, I or you/.test(q) && /give your best reading with a \?/.test(q) && /don’t copy the Nepali lines/.test(q), 'it asks for the story first, for the form each word is in, and to say when it isn’t sure');

const A = { song: 'one', about: 'A letter in the rain.', who: 'One friend to another', lines: { 1: { m: 'I’m writing this letter today', w: ['this', 'letter', 'today', 'I write'] }, 2: { m: 'It rained today', w: ['rain', 'fell', 'today'], n: 'Said of any rain.' }, 3: { m: 'My friend is lovely', w: ['my', 'friend', 'lovely (she)'], fix: { 3: 'राम्री' } } } }, J = JSON.stringify(A);
const r = M.read(J, U, 'one'); ok(r.got === 3 && r.of === 3 && r.notes.about === 'A letter in the rain.' && r.notes.who === 'One friend to another', 'a whole answer is read');
ok(r.notes.lines[U[1].key].m === 'It rained today' && r.notes.lines[U[1].key].n === 'Said of any rain.' && r.notes.lines[U[0].key].w[3] === 'I write', 'by line, with its note and its words');
ok(r.notes.lines[U[2].key].fix[2] === 'राम्री', 'and the word it thinks is wrong');
const same = t => { const x = M.read(t, U, 'one'); return x.got === 3 && x.notes.lines[U[0].key].m === 'I’m writing this letter today'; };
ok(same('Here you go:\n```json\n' + JSON.stringify(A, null, 2) + '\n```\nEnjoy the song!'), 'in a code block with words round it');
ok(same(J.replace(/\}\}\}$/, '},}}').replace(/\]/, ',]')), 'with a comma too many');
ok(same(J.replace(/’/g, '’').replace(/"/g, (m, i) => (i % 2 ? '“' : '”')).replace(/[“”]/g, '”')), 'with curly quotes for straight ones');
const cut = M.read(J.slice(0, J.indexOf('"3":')), U, 'one'); ok(cut.got === 2 && cut.of === 3 && cut.notes.about === 'A letter in the rain.', 'cut off part way: the finished lines are kept, and it knows how many are missing');
ok(M.read(JSON.stringify(Object.assign({}, A, { lines: Object.values(A.lines) })), U, 'one').got === 3, 'a plain list of lines works too');
ok(M.read(JSON.stringify(Object.assign({}, A, { song: 'two' })), U, 'one').error === 'song', 'an answer about another song is refused');
ok(M.read('Sorry, I can’t help with that.', U, 'one').error === 'shape' && M.read('', U).error === 'shape' && M.read('{"a":1}', U).error === 'shape', 'and so is anything that isn’t an answer');
ok(M.read(q, U, 'one').error === 'question', 'the question pasted back by mistake is spotted');
ok(same(q + '\n\n' + J), 'and a whole chat, question and answer together, still reads');
const more = M.prompt(song, U, null, [2]); ok(/for these lines only, the others are done: 3:/.test(more) && /1 \[4 words\]/.test(more) && !/with all/.test(more), 'when an answer stopped part way, the next question asks only for the lines still missing');
const odd = M.read(JSON.stringify({ lines: { 1: { m: 'x', w: ['too', 'few'], fix: { 9: 'राम्री', 1: 'two words', 2: 'letter' } }, 2: { m: '' }, 7: { m: 'no such line' } } }), U, 'one'); ok(odd.got === 1 && !odd.notes.lines[U[0].key].w && !odd.notes.lines[U[0].key].fix, 'words that don’t match the line, and fixes that can’t be right, are left out');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
