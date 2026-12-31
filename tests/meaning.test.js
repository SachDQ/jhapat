/* The prompt for ChatGPT about one song or several (lib/meaning.js), and reading the answer back, however it comes. Invented lines only. */
const W = require('../lib/words.js'), M = require('../lib/meaning.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const make = (id, title, artist, lines) => { const T = W.timeline(lines.map((x, i) => ({ t: 1 + i * 4, x }))), U = W.unique(T); return { song: { id, title, artist }, U, order: T.filter(l => l.x).map(l => l.u) }; };
const one = make('one', 'Test Rain', 'Band A', ['यो चिठी आज लेख्छु', 'पानी पर्यो आज', 'हे पानी पर्यो आज', 'मेरो साथी राम्रो', 'पानी पर्यो आज']), two = make('test-sun-2', 'Test Sun', 'Band B', ['हावा चल्यो', 'आकाशमा बादल छ']), U = one.U, SONGS = [one.song, two.song, { id: 'other', title: 'Test Rain', artist: 'Band C' }];

// the prompt
const q = M.prompt([one]);
ok(/“Test Rain” by Band A/.test(q) && /1 \[4 words\] यो चिठी आज लेख्छु/.test(q) && /2 \[3 words, sung 3 times\] पानी पर्यो आज/.test(q) && !/हे पानी/.test(q), 'the prompt has each different line once, numbered, with its words counted and how often it’s sung');
ok(/order they’re sung in: 1 2 2 3 2/.test(q) && /All 3 lines need an answer/.test(q) && /ID: one\n/.test(q) && /"song": "one"/.test(q), 'the order they come in, and the song’s ID, in the answer’s shape too');
ok(/First read the whole song and work out its story/.test(q) && /he, she, they, I or you/.test(q) && /give your best reading with a \?/.test(q) && /don’t copy the Nepali lines/.test(q) && /not in a canvas or a file/.test(q), 'it asks for the story first, for the form each word is in, and to say when it isn’t sure');
const qq = M.prompt([one, Object.assign({ need: [1] }, two)]);
ok(/=== Song 1 of 2 ===\nID: one\n/.test(qq) && /=== Song 2 of 2 ===\nID: test-sun-2\n“Test Sun” by Band B\nAnswer only line 2\./.test(qq) && /these 2 songs/.test(qq) && /"song": "one".*"song": "test-sun-2"/.test(qq), 'several songs go in one prompt, each under its own ID');
const few = M.prompt([Object.assign({}, one, { need: [0, 2] })]); ok(/Answer only lines 1, 3\. The others are done/.test(few) && /2 \[3 words, sung 3 times\]/.test(few) && !/need an answer/.test(few), 'an answer that stopped part way: the next prompt asks only for the lines still missing, and still shows the rest');

// the answer
const A = { song: 'one', about: 'A letter in the rain.', who: 'One friend to another', lines: { 1: { m: 'I’m writing this letter today', w: ['this', 'letter', 'today', 'I write'] }, 2: { m: 'It rained today', w: ['rain', 'fell', 'today'], n: 'Said of any rain.' }, 3: { m: 'My friend is lovely', w: ['my', 'friend', 'lovely (she)'], fix: { 3: 'राम्री' } } } };
const B = { song: 'test-sun-2', about: 'A windy day.', who: 'Nobody in particular', lines: { 1: { m: 'The wind blew', w: ['wind', 'blew'] }, 2: { m: 'There are clouds in the sky', w: ['in the sky', 'cloud', 'there is'] } } }, J = JSON.stringify({ songs: [A] }), JJ = JSON.stringify({ songs: [A, B] });
const fit = (x, s) => M.fit(x.songs[0], (s || one).U), r = fit(M.read(J)); ok(r.got === 3 && r.of === 3 && r.notes.about === 'A letter in the rain.' && r.notes.who === 'One friend to another', 'a whole answer is read');
ok(r.notes.lines[U[1].key].m === 'It rained today' && r.notes.lines[U[1].key].n === 'Said of any rain.' && r.notes.lines[U[0].key].w[3] === 'I write' && r.notes.lines[U[2].key].fix[2] === 'राम्री', 'by line, with its note, its words, and the word it thinks is wrong');
const ids = t => { const x = M.read(t); return x.error || x.songs.map(o => (M.which(o, SONGS) || { id: '?' }).id + ':' + ((M.fit(o, (M.which(o, SONGS) === two.song ? two : one).U) || {}).got || 0)).join(' '); };
ok(ids(JJ) === 'one:3 test-sun-2:2' && ids(JSON.stringify({ songs: [B, A] })) === 'test-sun-2:2 one:3', 'each song’s part goes to the song with that ID, in any order');
ok(ids('Song 1:\n```json\n' + JSON.stringify(A, null, 2) + '\n```\nand song 2:\n```json\n' + JSON.stringify(B) + '\n```\nEnjoy!') === 'one:3 test-sun-2:2', 'in one code block a song, with words round them');
ok(ids(JSON.stringify([A, B])) === 'one:3 test-sun-2:2' && ids(JSON.stringify({ songs: { one: A, 'test-sun-2': { lines: B.lines } } })) === 'one:3 test-sun-2:2' && ids(JSON.stringify(A)) === 'one:3', 'as a plain list, by name, or one song on its own');
const same = t => ids(t) === 'one:3' && fit(M.read(t)).notes.lines[U[0].key].m === 'I’m writing this letter today';
ok(same(J.replace(/\}\}\}/, '},}}').replace(/\]/, ',]')), 'with a comma too many');
ok(same(J.replace(/"/g, '”')) && same(J.replace(/"/g, '“')), 'with curly quotes for straight ones');
{ const loose = J.replace('It rained today', 'It "rained" today'); ok(ids(loose) === 'one:3' && fit(M.read(loose)).notes.lines[U[1].key].m === 'It "rained" today', 'with quote marks loose inside a line'); }
const stop = JJ.slice(0, JJ.indexOf('"2":{"m":"There are')), half = M.read(stop); ok(ids(stop) === 'one:3 test-sun-2:1' && half.songs[0].about === 'A letter in the rain.', 'cut off part way: every line that got through is kept: ' + ids(stop));
ok(ids(J.slice(0, J.indexOf('"3":'))) === 'one:2' && M.fit(M.read(J.slice(0, J.indexOf('"3":'))).songs[0], U).of === 3, 'and it knows how many are missing');
ok(ids(JSON.stringify({ songs: [Object.assign({}, A, { lines: Object.values(A.lines) })] })) === 'one:3', 'lines as a list work too');
ok(M.read(q).error === 'question' && M.read(qq).error === 'question', 'the prompt pasted back by mistake is spotted');
ok(ids(qq + '\n\n' + JJ) === 'one:3 test-sun-2:2', 'and a whole chat, prompt and answer together, still reads');
ok(ids(q + '\n\nChatGPT said:\n' + J + '\n\nYou said:\n' + M.prompt([two]) + '\n\nChatGPT said:\n' + JSON.stringify({ songs: [B] })) === 'one:3 test-sun-2:2', 'so does one with several prompts and answers in it: every answer counts');
ok(ids(q.slice(0, 900) + '… Show more\n\n' + J) === 'one:3' && M.read(q.slice(0, 2600)).error === 'question', 'a prompt that’s folded up in the chat doesn’t hide the answer under it');
ok([ 'Sorry, I can’t help with that.', '', '{"a":1}', '[1,2]', '{"songs":[]}' ].every(t => M.read(t).error === 'shape'), 'anything that isn’t an answer says so');
const by = o => (M.which(o, SONGS) || { id: null }).id; ok(by({ song: 'ID: Test-Sun-2 ' }) === 'test-sun-2' && by({ song: 'testsun2' }) === 'test-sun-2' && by({ song: 'Test Sun' }) === 'test-sun-2' && by({ title: 'test sun' }) === 'test-sun-2', 'an ID that lost its dashes or case still finds its song, and so does a title');
ok(by({ song: 'Test Rain' }) === null && by({ song: 'nope' }) === null && by({}) === null, 'a title two songs share, or an ID nobody has, finds none');
const odd = M.fit({ lines: { 1: { m: 'x', w: ['too', 'few'], fix: { 9: 'राम्री', 1: 'two words', 2: 'letter' } }, 2: { m: '' }, 7: { m: 'no such line' } } }, U); ok(odd.got === 1 && !odd.notes.lines[U[0].key].w && !odd.notes.lines[U[0].key].fix, 'words that don’t match the line, and fixes that can’t be right, are left out');
ok(M.fit({ lines: { 9: { m: 'x' } } }, U) === null && M.fit({ lines: { 1: { m: '…', w: ['…'] } } }, U) === null, 'an answer with nothing for this song’s lines, or only the prompt’s own example, brings nothing');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
