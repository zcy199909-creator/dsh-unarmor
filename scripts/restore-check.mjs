#!/usr/bin/env node
// 验证已提交安装事务能按备份恢复原始包清单与预设列表；只操作测试副本，不重跑包管理器。
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
const api = await import(pathToFileURL(fileURLToPath(new URL('./install.mjs', import.meta.url))).href);
const base = resolve(process.argv[2]);
const c = { root: join(base, 'profiles', 'unarmor'), home: join(base, 'plugins'), profile: 'unarmor', offline: true, skipDependencySync: true, commit: true };
const state = JSON.parse(await readFile(join(c.home, 'state.json'), 'utf8'));
if (!state.restored) throw new Error('fixture was not restored by a previous run');
const backup = state.backup;
const originalPkg = await readFile(join(backup, 'package.json'), 'utf8');
const originalPatch = await readFile(join(backup, 'cordis.patch.yml'), 'utf8');
const restoredPkg = await readFile(join(c.root, 'package.json'), 'utf8');
const restoredPatch = await readFile(join(c.root, 'cordis.patch.yml'), 'utf8');
assert.equal(restoredPkg, originalPkg);
assert.equal(restoredPatch, originalPatch);
assert(!originalPkg.includes(api.OWN));
assert(!originalPatch.includes(`preset-unarmor-`));
assert(!originalPatch.includes(api.BUNDLE));
console.log('ROLLBACK CHECK PASSED: restored package/preset files equal their backups; Unarmor entries removed.');
