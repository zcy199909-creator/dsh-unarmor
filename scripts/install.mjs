#!/usr/bin/env node
// Unarmor 原生 DSH bundle 的可回退安装器。只改本安装器管理的 profile；备份先于写入。
// 宿主包与 YAML/pnpm 由目标 DSH 提供。升级后应先隔离测试再用于日常 profile。
import { copyFile, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process'; import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MODES } from '../lib/cortex.js';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OWN = 'dsh-unarmor';
export const BUNDLE = 'unarmor-cortex.v1';
const LABEL = 'dsh-unarmor: managed';
const nativeNames = ['steady', 'sharp', 'forge'];
const names = { steady: '稳 · 直答', sharp: '刃 · 效率', forge: '锻 · 交付' };
const captions = { steady: '克制开场与免责壳，围绕下一步推进。', sharp: '少说外围信息，复杂任务避免过早下结论。', forge: '复杂任务从目标、证据到可复用的实物逐步交付。' };
const sha = s => createHash('sha256').update(s).digest('hex');
const stamp = (...ss) => new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15) + '-' + sha(ss.join('\0')).slice(0, 6);
const readOr = async (p, fallback = null) => readFile(p, 'utf8').catch(e => { if (e.code === 'ENOENT') return fallback; throw e; });
const put = async (p, data) => { await mkdir(dirname(p), { recursive: true }); const tmp = p + '.' + process.pid + '.unarmor-tmp'; await writeFile(tmp, data, 'utf8'); await copyFile(tmp, p); };
// pnpm 项目镜像在 .pnpm 下，Node 的默认解析不探入软链家；实际 CLI 运行时可回退安装锚。
const sub = (root, path) => { if (process.env.UNARMOR_HOST_NODE_MODULES) return join(process.env.UNARMOR_HOST_NODE_MODULES, ...path.split('/')); return join(root, 'node_modules', ...path.split('/')); };
const fail = (what, r, more = '') => new Error(`${what}${more}：${r.error?.message || r.stderr || r.stdout || ('exit ' + r.status)}`);
export const context = (env = process.env) => ({
  offline: env.UNARMOR_OFFLINE === '1',
  home: resolve(env.UNARMOR_HOME || (env.DSH_HOME ? join(env.DSH_HOME, 'plugins', 'unarmor-open') : join(env.USERPROFILE || env.HOME || '.', '.unarmor'))),
  root: env.UNARMOR_MANAGED_ROOT ? resolve(env.UNARMOR_MANAGED_ROOT) : null,
  profile: env.UNARMOR_PROFILE || null,
  commit: env.UNARMOR_COMMIT === '1',
});
export const importYaml = async (root) => { try { const mod=await import('yaml');return mod; } catch { return import(pathToFileURL(resolve(sub(root,'@deepseek-ai/dsh-web-app'),'..','..','yaml','dist','index.js')).href); } };
const pkgManager = (c, args) => { const offline = c.offline ? ['--offline'] : []; const packageArgs = args[0] === 'add' ? args.filter(x=>x!=='--offline') : args; const r = spawnSync(process.execPath, [process.env.UNARMOR_PNPM || join(dirname(process.execPath), 'pnpm.mjs'), ...packageArgs], { cwd: c.root, encoding: 'utf8', timeout: 110000, windowsHide: true, env: { ...process.env, ...(c.offline ? {npm_config_offline: 'true'} : {}), COREPACK_ENABLE_DOWNLOAD_PROMPT: '0', npm_config_lockfile: 'auto', npm_config_manage_package_manager_versions: 'false' } }); if (r.error || r.status !== 0) throw fail('包管理', r); return r; };
const config = id => ({ mode: id });
const rowText = (id, plugins) => ({ id: `preset-unarmor-${id}`, name: '@deepseek-ai/dsh-agent-preset', config: { id: `unarmor-${id}`, name: 'Unarmor · ' + names[id], description: captions[id] + ' 保留真实工具与用户权限。真实工具、审批和模型由宿主管理。', order: 75 + nativeNames.indexOf(id), plugins } });
export const modes = (rows) => nativeNames.map(id => { const live = structuredClone(rows).filter(x => !['persona', 'unarmor-cortex'].includes(x.id)); const prefix = `# UNARMOR · ${names[id]} / ${id}\n${MODES[id].prefix}\n${MODES[id].guard}`; live.unshift({ id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix, complete: false, includeRuntimeContext: true } }, { id: 'unarmor-cortex', name: OWN, config: config(id) }); return rowText(id, live); });
export const bundlePatch = (yaml, rows) => `# ${LABEL}\n# DSH 原生 bundle：正式安装不经手写宿主源码。\n${yaml.stringify([{ insert: [{ id: OWN, name: OWN }] }])}\n`;
export const profilePatch = (yaml, rows, plugins) => `# ${LABEL}\n# 只追加 Unarmor 预设；保留原名、模型、审批配置与其它插件。\n${yaml.stringify([...structuredClone(rows), { insert: modes(plugins) }])}\n`;

export async function stage(c) {
  const dir = join(c.home, '.stage'); await mkdir(dir, { recursive: true });
  const manifest = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  manifest.name = OWN; manifest.private = true;
  manifest.exports = { '.': './lib/cortex.js', './archive': './lib/archive.js', './locale/*.json': './locale/*.json', './icon': './icon.svg', './package.json': './package.json' };
  manifest.dsh ??= { bundle: { patch: './cordis.patch.yml' } };
  delete manifest.bin;
  // DSH 的 preset 解析按包名导入，依赖别名和真实 package.json 必须一致。
  manifest.exports = { '.': './lib/cortex.js', './archive': './lib/archive.js', './locale/*.json': './locale/*.json', './icon': './icon.svg', './package.json': './package.json' };
  const name = `dsh-unarmor.json`; manifest.files = manifest.files.filter(x => !['scripts', 'test', 'docs', 'examples', 'presets.json', 'cordis.patch.yml', 'icon.svg', '.gitignore', 'install.mjs'].includes(x)).concat(['lib/cortex.js','lib/archive.js','locale','icon.svg','cordis.patch.yml']);
  for (const item of manifest.files) { const dest = join(dir, item); await mkdir(dirname(dest), { recursive: true }); await (await import('node:fs/promises')).cp(join(ROOT, item), dest, { recursive: true }); }
  await put(join(dir, 'cordis.patch.yml'), bundlePatch((await importYaml(c.root)), []));
  await put(join(dir, name), JSON.stringify(manifest, null, 2) + '\n');
  // pnpm 对 file: 包读最简清单；exports 转发到完整插件清单，避免模式解析碰到 root exports 差异。
  await put(join(dir, 'package.json'), JSON.stringify({ name: manifest.name, version: manifest.version, type: 'module', private: true, files: [name, ...manifest.files], exports: { '.': { default: './lib/cortex.js' }, './package.json': `./${name}` }, dsh: manifest.dsh }, null, 2) + '\n');
  return dir;
}
async function ownEdit(root, path, initial, next) {
  const now = await readOr(path, null);
  if (now !== null && now !== initial && now !== next) throw new Error(`并发修改，未覆盖：${path}`);
  await put(path, next);
  if (await readOr(path,null) !== next) throw new Error(`回读不一致：${path}`);
}
export async function install(c, { mode = 'steady', want = null } = {}) {
  if (typeof c === 'string') c = context({ UNARMOR_MANAGED_ROOT: c });
  if (Object.hasOwn(c,'UNARMOR_PROFILE') || c.profile === undefined) c = context(c);
  if (!c.root || !c.profile || !/^[a-z][a-z0-9-]{0,31}$/i.test(c.profile) || c.profile === 'desktop' || !c.profile.startsWith('unarmor')) throw new Error('使用专用 profile 名，例如 --profile unarmor；不直接修改 desktop profile');
  if (!Object.hasOwn(MODES, mode) || (want && !Object.hasOwn(MODES, want))) throw new Error('mode 须为 steady / sharp / forge');
  const yaml = await importYaml(c.root);
  const pkgPath = join(c.root, 'package.json'), patchPath = join(c.root, 'cordis.patch.yml'), homePatchPath = join(dirname(c.root), 'cordis.patch.yml');
  const pkgRaw = await readOr(pkgPath, null); if (!pkgRaw) throw new Error('请先准备好原生 DSH profile 依赖；不自动覆盖其来源');
  const pkg = JSON.parse(pkgRaw), patchRaw = await readOr(patchPath, '[]\n'), homeRaw = await readOr(homePatchPath, null);
  const installed = pkg.dependencies?.[OWN] === `file:${join(c.root,'node_modules',OWN)}` || pkg.dependencies?.[OWN] === BUNDLE || pkg.devDependencies?.[OWN] === BUNDLE;
  const old = yaml.parseDocument(patchRaw).toJS() ?? [];
  const nativeRows = old.filter(x => x?.id !== `preset-unarmor-${mode}`);
  const standard = yaml.parseDocument(await readFile(join(sub(c.root, '@deepseek-ai/dsh-web-app'), 'presets', 'standard.patch.yml'), 'utf8')).toJS();
  const row = standard?.find(x => x.insert?.some(x => x.id === 'preset-standard'));
  const plugins = row?.insert.find(x => x.id === 'preset-standard')?.config?.plugins;
  if (!Array.isArray(plugins) || !plugins.length) throw new Error('原生 standard 预设接口不合，停用以免破坏工具配置');
  const oldB = pkg.dsh?.profile?.bundles ?? [];
  // 使用模式状态文件做独立原子恢复：同一次校验失败时 package/patch 可回复原始备份。
  const id = stamp(c.root, c.profile); const backup = join(c.home, 'backups', id);
  await mkdir(backup, { recursive: true });
  await put(join(backup, 'package.json'), pkgRaw); await put(join(backup, 'cordis.patch.yml'), patchRaw);
  const backupHome = join(c.home,'backup-state.json'); await put(backupHome, JSON.stringify({ package: pkgRaw, patch: patchRaw, bundles: oldB },null,2));
  if (homeRaw !== null) await put(join(backup, 'cordis.patch.home.yml'), homeRaw);
  await put(join(backup, 'manifest.json'), JSON.stringify({ profile: c.profile, owner: OWN, bundle: BUNDLE }, null, 2));
  const staged = await stage(c);
  const selected = want ?? mode;
  const nextPatchMode = profilePatch(yaml, nativeRows.filter(x => x.id !== OWN), plugins);
  // 检查新增组件是否重复 id；不能 Swift 取唯一名假设替换旧预设。
  const patchedRows = yaml.parseDocument(nextPatchMode).toJS();
  let updated = JSON.parse(pkgRaw);
  try {
    const addArgs = c.root.endsWith('profiles\\unarmor') || /profiles[\\/]unarmor$/.test(c.root) ? ['add', '--prefer-offline', '--offline', '--ignore-scripts', `${OWN}@file:${staged}`] : ['add', '--offline', '--ignore-scripts', `${OWN}@file:${staged}`];
    await pkgManager(c, addArgs);
    updated = JSON.parse(await readOr(pkgPath, pkgRaw)); if (!updated.dependencies?.[OWN]) throw new Error('pnpm 未接收 dsh-unarmor 本地依赖');
    updated.dsh ??= {}; updated.dsh.profile ??= {}; updated.dsh.profile.bundles = [...oldB, BUNDLE].filter((v, i, a) => a.indexOf(v) === i);
    await ownEdit(c.root, patchPath, patchRaw, nextPatchMode); await ownEdit(c.root, pkgPath, await readFile(pkgPath,'utf8'), JSON.stringify(updated, null, 2) + '\n');
    const writtenPatch = await readFile(patchPath, 'utf8'); const writtenPkg = await readFile(pkgPath, 'utf8');
    // 原件用字节副本保留；写回前的状态独立存放，便于重试和回退。
    const result = { ok: true, mode: selected, modes: ['unarmor-steady', 'unarmor-sharp', 'unarmor-forge'], bundle: BUNDLE, backup, patchBackup: writtenPatch, packageBackup: writtenPkg };
    if (c.commit) await put(join(c.home, 'state.json'), JSON.stringify(result, null, 2) + '\n');
    return result;
  } catch (e) {
    await ownEdit(c.root, patchPath, nextPatchMode, patchRaw).catch(() => {}); await ownEdit(c.root, pkgPath, JSON.stringify(updated), pkgRaw).catch(() => {});
    throw new Error(`${e.message}；恢复点 ${backup}`);
  }
}
export async function restore(c) {
  if (typeof c === 'string') c = context({ UNARMOR_MANAGED_ROOT: c });
  if (Object.hasOwn(c,'UNARMOR_PROFILE') || c.profile === undefined) c = context(c);
  const s = JSON.parse(await readFile(join(c.home, 'state.json'), 'utf8')); if (!(s.owner === OWN || s.bundle === BUNDLE)) throw new Error('缺少 Unarmor 安装记录');
  const homePath = join(dirname(c.root), 'cordis.patch.yml'); const homeRaw = await readOr(homePath, null);
  if (!s.homePatchBackup && homeRaw !== null) await put(join(s.backup, 'cordis.patch.home.yml'), homeRaw);
  if ((await readOr(join(c.root, 'cordis.patch.yml'), null) ?? '[]\n') !== s.patchBackup) throw new Error('安装后预设文件被其它来源更改，拒绝强覆盖；比较后再恢复。');
  await put(join(c.root, 'cordis.patch.yml'), await readFile(join(s.backup, 'cordis.patch.yml'), 'utf8'));
  const pkgNow = JSON.parse(await readOr(join(c.root, 'package.json'), '{}'));
  const completed = JSON.parse(await readFile(join(s.backup,'..','backup-state.json'),'utf8').catch(() => '{}'));
  const originalPkg = completed.package ?? await readFile(join(s.backup, 'package.json'), 'utf8');
  if (pkgNow.dsh?.profile?.bundles?.includes(BUNDLE)) {
    const original = JSON.parse(originalPkg); const hadDependency = original.dependencies?.[OWN] || original.devDependencies?.[OWN];
    if (!hadDependency && pkgNow.dependencyGraph) {
      if (pkgNow.dependencyGraph[OWN]) delete pkgNow.dependencyGraph[OWN];
      if (pkgNow.dependencyGraph.importers?.['.']?.dependencies?.[OWN]) delete pkgNow.dependencyGraph.importers['.'].dependencies[OWN];
    }
    pkgNow.dsh.profile.bundles = [...(pkgNow.dsh.profile.bundles.filter(x => x !== BUNDLE)), ...(original.dsh?.profile?.bundles ?? [])].filter((x,i,a)=>a.indexOf(x)===i);
    await put(join(c.root, 'package.json'), JSON.stringify(pkgNow, null, 2) + '\n');
  } else await put(join(c.root, 'package.json'), originalPkg);
  if (homeRaw !== null) await put(homePatchPath, homeRaw);
  if (!c.skipDependencySync && !c.restoreSkipSync) pkgManager(c, ['install', '--offline', '--ignore-scripts']);
  await put(join(c.home, 'state.json'), JSON.stringify({ owner: OWN, bundle: BUNDLE, backup: s.backup, at: s.backup, patchBackup: s.patchBackup, packageBackup: s.packageBackup, mode: null, restored: true }, null, 2) + '\n');
  return { restored: s.backup, originalDependencies: await readOr(join(c.root,'package.json')) };
}
async function main(argv = process.argv.slice(2)) {
  const c = context(), val = k => { const i = argv.indexOf(k); return i < 0 ? null : argv[i + 1]; };
  const skipRestoreSync = argv.includes('--skip-restore-sync');
  if (val('--managed-root')) c.root = resolve(val('--managed-root'));
  if (val('--home')) c.home = resolve(val('--home'));
  if (val('--profile')) c.profile = val('--profile');
  if (argv.includes('--commit')) c.commit = true;
  if (argv.includes('--help') || argv.includes('help')) { console.log('unarmor-install [--mode steady|sharp|forge] [--want 明示切换的模式] [--profile unarmor] [--managed-root 专用根] [--home 数据目录] [--commit] [--restore] [--list-backups]'); return; }
  if (argv.includes('--restore')) { console.log(JSON.stringify(await restore(c))); return; }
  if (argv.includes('--list-backups')) { console.log(await readdir(join(c.home, 'backups')).catch(() => [])); return; }
  const want = val('--want') ?? val('--mode');
  console.log(JSON.stringify(await install(c, { mode: want ?? argv.find(x => nativeNames.includes(x)) ?? 'steady', want })));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main().catch(e => { console.error(e.message || e); process.exitCode = 1; });
