// 最小发布清单，仅计算发布资产字节摘要，不代替签名。
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const paths=['LICENSE','README.md','package.json','cordis.patch.yml','index.html','icon.svg','bin/unarmor.js','lib/cortex.js','lib/archive.js','src/core.js','src/models.js','src/index.template.html','scripts/check.js','scripts/build-web.js','scripts/smoke-web.mjs','scripts/install.mjs','scripts/modes.mjs','docs/INSTALL.md','docs/DETAIL.md','docs/QUALITY.md','docs/ACKNOWLEDGEMENTS.md','examples/codex.json','examples/deepseek.json','locale/zh.json','locale/en.json','test/core.test.js','test/cli.test.js','test/brain.test.js'];
const files=await Promise.all(paths.map(async path=>({path,sha256:createHash('sha256').update(await readFile(join(root,path))).digest('hex')})));
await writeFile(join(root,'release-manifest.json'),JSON.stringify({version:'0.1.0',scope:'selected source files; excludes runtime output and tests',files},null,2)+'\n');
console.log(`SHA-256: ${files.length} source assets`);
