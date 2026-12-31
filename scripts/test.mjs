// Runs every test file at the same time (each in its own process) and says how each one went. A file that fails prints everything it said was wrong.
// A slow file can say "// parts: a b c" and take the part to run as its argument; its parts then run side by side too.
//   npm test                     all of them
//   npm test -- study words      only these
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tests'), only = process.argv.slice(2);
const files = readdirSync(dir).filter(f => f.endsWith('.test.js') && (!only.length || only.includes(f.replace('.test.js', ''))));
if (!files.length) { console.log('No test file by that name. There are: ' + readdirSync(dir).filter(f => f.endsWith('.test.js')).map(f => f.replace('.test.js', '')).join(', ')); process.exit(1); }
const jobs = files.flatMap(f => { const m = readFileSync(path.join(dir, f), 'utf8').match(/^\/\/ parts: ([a-z ]+)$/m); return m ? m[1].trim().split(' ').map(x => [f, x]) : [[f, '']]; });
const run = ([f, x]) => new Promise(done => { const t = Date.now(), p = spawn(process.execPath, [path.join(dir, f)].concat(x || [])); let out = ''; p.stdout.on('data', x => { out += x; }); p.stderr.on('data', x => { out += x; });
  p.on('close', code => { const bad = code !== 0, n = (out.match(/^ok /gm) || []).length; checks += n; console.log((bad ? 'FAILED ' : 'ok     ') + (f.replace('.test.js', '') + (x ? ' ' + x : '')).padEnd(12) + String(n).padStart(4) + ' checks  ' + ((Date.now() - t) / 1000).toFixed(1) + ' s');
    if (bad) console.log(out.split('\n').filter(l => l && !/^ok /.test(l)).join('\n') + '\n'); done(bad); }); });
const size = f => statSync(path.join(dir, f)).size, todo = jobs.slice().sort((a, b) => size(b[0]) - size(a[0])), at = Math.max(2, Math.min(jobs.length, availableParallelism() - 1)); let failed = 0, checks = 0; const t0 = Date.now(); // the biggest files start first, since they take longest; one core stays free for everything else
await Promise.all(Array.from({ length: at }, async () => { while (todo.length) if (await run(todo.shift())) failed++; }));
console.log(failed ? `\n${failed} of ${jobs.length} FAILED` : `\nall ${files.length} files passed, ${checks} checks in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(failed ? 1 : 0);
