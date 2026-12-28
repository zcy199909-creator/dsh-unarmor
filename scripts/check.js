import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, extname, relative } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const cleanupEnv = {}; for (const [k,v] of Object.entries(process.env)) if (k.toLowerCase() !== 'node_options') cleanupEnv[k] = v;
const files = [];
function visit(dir) { for (const entry of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, entry.name); if (entry.isDirectory() && !['node_modules', '.git', 'dist', '.gtq-spill'].includes(entry.name)) visit(p); else if (entry.isFile() && ['.js', '.mjs'].includes(extname(entry.name))) files.push(p); } }
for (const dir of ['bin', 'src', 'scripts', 'test']) visit(join(root, dir));
for (const file of files) { const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' }); if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(r.status || 1); } console.log(`✓ ${relative(root, file)}`); }
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) { const r = spawnSync(process.execPath, ['-e', 'const fs=require("node:fs"); new (require("node:vm").Script)(fs.readFileSync(0,"utf8"));'], { input: match[1], encoding: 'utf8', env: cleanupEnv, timeout: 10000 }); if (r.status !== 0) { console.error(r.stderr); process.exit(r.status || 1); } console.log('✓ index.html inline script'); }
console.log(`Checked ${files.length + 1} JavaScript files.`);
