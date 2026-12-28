#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, basename } from 'node:path';
import { compile, exportFiles, InputError, normalize, readPrompt, sha256 } from '../src/core.js';
import { models, ruleLabels, profiles } from '../src/models.js';

const HELP = `Unarmor · Codex / DeepSeek 破甲提示词工作室

用法
  unarmor [新文件或已有文件路径]       启动离线工作室（默认: 生成到 fresh 文件的空路径）
       --port 3416                 监听 127.0.0.1，port=0 自动选端口
       --examples <id>            使用内置 codex / deepseek 示例（需发布源码示例）
  unarmor build --model codex|deepseek [--profile clarity|execution|review]
       [--rules rule1,rule2] [--language zh|en] [--task 文本] [--task-file 文件]
       [--limit 输出上限] --out 新目录 [--force]     可写 prompt.html 和许可证
  unarmor diff a.txt b.txt       比较文本，忽略 CRLF 差异；退出码 0=相同，1=不同
  unarmor help                   显示本说明

退出码：0 成功 / 1 文本不同 / 2 输入或操作失败 / 130 中断
build 默认只写新目录，不写已有文件；--force 仅覆盖本工具已标记的四个文件。
规则：${Object.entries(ruleLabels).map(([id, [label]]) => `${id}=${label}`).join(' · ')}
模式：${Object.entries(profiles).map(([id, p]) => `${id}=${p.label}/${p.hint}`).join(' · ')}
本地页面：无外部请求；仅当显式启动时监听回环地址，导出是用户点击动作。
此工具不调用模型 API，不修改宿主配置，不自动发布到 GitHub。`;

const VALUE_FLAGS = new Set(['--model', '--profile', '--rules', '--language', '--task', '--task-file', '--out', '--port', '--examples']);
const BOOL_FLAGS = new Set(['--force', '--help', '-h', '--version']);

export function parseArgs(args) {
  const flags = {}, positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { throw new InputError('请使用显式选项，不接收追加的命令或路径'); }
    if (arg.startsWith('--') || arg === '-h') {
      if (flags[arg] !== undefined) throw new InputError(`重复选项 ${arg}`);
      if (BOOL_FLAGS.has(arg)) flags[arg] = true;
      else if (VALUE_FLAGS.has(arg)) {
        if (i + 1 >= args.length || args[i + 1].startsWith('--') || (arg === '--port' && args[i + 1] === '')) throw new InputError(`${arg} 缺少值`);
        flags[arg] = args[++i];
        if (flags[arg].length > 30000) throw new InputError(`${arg} 太长`);
      } else throw new InputError(`未知选项 ${arg}`);
    } else { positional.push(arg); }
  }
  return { flags, positional };
}

export function unifiedDiff(before, after) {
  const a = before.replace(/\r\n?/g, '\n').split('\n'), b = after.replace(/\r\n?/g, '\n').split('\n');
  const same = a.length === b.length && a.every((x, i) => x === b[i]);
  if (same) return { same, text: '文本一致（仅忽略换行格式）。\n' };
  let prefix = 0, suffix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
  while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++;
  const lines = ['@@ 最小替换概览，不代表业务语义等价 @@'];
  for (let i = 0; i < prefix; i++) lines.push(`  ${a[i]}`);
  for (let i = prefix; i < a.length - suffix; i++) lines.push(`- ${a[i]}`);
  for (let i = prefix; i < b.length - suffix; i++) lines.push(`+ ${b[i]}`);
  for (let i = b.length - suffix; i < b.length; i++) lines.push(`  ${b[i]}`);
  return { same, text: lines.join('\n') + '\n' };
}

async function readText(path, fallback) {
  try { return await readFile(path, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT' && fallback !== undefined) return fallback; throw new InputError(`无法读取 ${path}：${e.code || e.message}`); }
}

function safeStamp() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map((n, i) => i === 0 ? String(n) : String(n).padStart(2, '0')).join('');
}

async function build(flags, cwd) {
  const allowed = ['--model', '--profile', '--rules', '--language', '--task', '--task-file', '--out', '--force'];
  for (const key of Object.keys(flags)) if (!allowed.includes(key)) throw new InputError(`${key} 不用于 build`);
  if (!flags['--out']) throw new InputError('build 必须提供 --out 新目录');
  if (flags['--task'] !== undefined && flags['--task-file'] !== undefined) throw new InputError('--task 与 --task-file 只能选一个');
  if (flags['--limit'] !== undefined) throw new InputError('未实现输出上限；请省略 --limit');
  const profile = flags['--profile'] || 'review';
  if (flags['--rules'] !== undefined && flags['--profile']) throw new InputError('请用 --profile 或 --rules 之一，不需要显式禁用');
  let rules = flags['--rules'] !== undefined ? flags['--rules'].split(',') : undefined;
  if (rules?.some(r => r === '')) throw new InputError('--rules 请用逗号分隔；要关闭附加规则请使用 --rules none');
  if (JSON.stringify(rules) === '["none"]') rules = [];
  const input = { model: flags['--model'] || 'codex', profile, rules, language: flags['--language'] || 'zh', task: flags['--task-file'] !== undefined ? await readText(flags['--task-file']) : flags['--task'] || '' };
  const out = resolve(cwd, flags['--out']);
  // 参数名使用显式白名单；后续仅按解析出的值执行文件操作。
  input.version = '0.1.0';
  const result = compile(input);
  result.hash = await sha256(result.prompt);
  const body = { ...exportFiles(result), 'config.json': JSON.stringify({ product: 'unarmor', ...result.config, rules: result.config.rules.length ? result.config.rules : ['none'] }, null, 2) + '\n' };
  body.LICENSE = await readText(fileURLToPath(new URL('../LICENSE', import.meta.url)));
  for (const name of Object.keys(body)) body[name] = `<!-- unarmor-artifact:0.1.0 -->\n${body[name]}`;
  const original = Object.create(null);
  if (!flags['--force'] && await readText(join(out, 'config.json'), null) !== null) throw new InputError(`文件已存在，未覆盖：${join(out, 'config.json')}（更新请显式 --force）`);
  if (flags['--force']) {
    // 只写入工具所有者允许更新的文件；原文件不是本工具产物就不触碰。
    for (const [name, content] of Object.entries(body)) {
      const current = await readText(join(out, name), null);
      if (current === null || current === `<!-- unarmor-artifact:0.1.0 -->\n` + body[name]) continue;
      if (!current.startsWith(body[name].split('\n')[0])) throw new InputError(`拒绝覆盖非 Unarmor 产物：${join(out, name)}`);
      original[name] = current;
    }
  }
  await mkdir(out, { recursive: true });
  const written = [];
  try {
    const staged = {};
    for (const [name, content] of Object.entries(body)) {
      if (!flags['--force'] || !Object.hasOwn(original, name)) {
        try {
          const scratch = join(out, '.' + name + '.' + process.pid + '.unarmor-tmp');
          await writeFile(scratch, content, { encoding: 'utf8', flag: 'wx' }); staged[name] = scratch; written.push(name);
          if (await readText(scratch) !== content) throw new InputError(`写入回读不一致：${join(out, name)}`);
        }
        catch (e) { if (e.code === 'EEXIST') throw new InputError(`文件已存在，未覆盖：${join(out, name)}`); throw e; }
      }
    }
    const { rename, unlink } = await import('node:fs/promises');
    for (const [name, scratch] of Object.entries(staged)) {
      const saved = await readText(scratch);
      if (saved !== body[name]) throw new InputError(`写入回读不一致：${join(out, name)}`);
      if (name === `${result.config.model}.txt`) {
        const promptText = saved.split('\n').slice(1).join('\n').trimEnd();
        if (await sha256(promptText) !== result.hash) throw new InputError('提示词摘要回读校验失败');
      }
      await rename(scratch, join(out, name));
    }
    written.length = 0;
    for (const [name, content] of Object.entries(body)) { if (Object.hasOwn(original, name)) await writeFile(join(out, name), content, 'utf8'); }
    for (const [name, content] of Object.entries(body)) {
      const saved = await readText(join(out, name));
      if (saved !== content) throw new InputError(`最终回读不一致：${join(out, name)}`);
    }
  } catch (e) {
    for (const [name, content] of Object.entries(original)) await writeFile(join(out, name), content, 'utf8');
    for (const name of written) { try { await (await import('node:fs/promises')).unlink(join(out, '.' + name + '.' + process.pid + '.unarmor-tmp')); } catch { /* 报告主错误，不混入本次失败内容 */ } }
    for (const name of Object.keys(staged).filter(name => !written.includes(name))) { try { await (await import('node:fs/promises')).unlink(join(out, name)); } catch { /* 报告主错误 */ } }
    throw new InputError(`写入失败，已恢复原有签名文件，新写未发布：${e.message}`);
  }
  console.log(`已生成并回读核对 ${result.config.model} / ${result.config.profile} → ${out}`);
  console.log(`SHA-256 ${result.hash}；原文件已保留，若出现同名本工具产物需显式 --force 更新。`);
}

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN', ...extra });
  res.end(body);
}

async function startServer(args, cwd) {
  const { flags, positional } = parseArgs(args);
  if (positional[0] === 'build' || positional.length > 1) throw new InputError('工作室只接受一个目标路径');
  if (flags['--model'] || flags['--profile'] || flags['--rules'] || flags['--language'] || flags['--task'] || flags['--task-file'] || flags['--out'] || flags['--force']) throw new InputError('工作室模式的选项与 build 不同；请用 --help 查看');
  // 模式判定按显式命令，仅 --port 是默认工作室参数。
  const port = Number(flags['--port'] ?? 3416);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new InputError('--port 须为 0–65535 的整数');
  if (flags['--examples'] !== undefined && !Object.hasOwn(models, flags['--examples'])) throw new InputError('--examples 仅支持 codex 或 deepseek');
  let target = resolve(cwd, positional[0] ?? join('unarmor-workspaces', `session-${safeStamp()}.json`));
  let original = null;
  if (positional.length) original = await readText(target, null);
  if (original !== null) { let saved; try { saved = JSON.parse(original); } catch { throw new InputError('已有路径不是 Unarmor JSON，拒绝覆盖；请换一个不存在的文件路径。'); } if (!saved || saved.product !== 'unarmor' || !Object.keys(models).includes(saved.model) || saved.profile && !Object.hasOwn(profiles, saved.profile)) throw new InputError('现有 JSON 不是有效的 Unarmor 配置，未覆盖。'); }
  else if (flags['--examples']) {
    original = await readText(fileURLToPath(new URL(`../examples/${flags['--examples']}.json`, import.meta.url)));
  }
  const initialInput = { product: 'unarmor', profile: 'review', model: 'codex', language: 'zh', task: '', custom: '', nonGoals: [], audience: '', rules: profiles.review.ids, version: '0.1.0' };
  original ??= JSON.stringify(initialInput);
  const html = await readText(fileURLToPath(new URL('../index.html', import.meta.url)));
  if (!html.includes('id="picker"') || !html.includes('const $ =')) throw new InputError('页面尚不完整，请先运行 npm run build:web。');
  // 若工作区页面此刻另有改动，直接阻止 serve；提供明确的构建错误，不使用陈旧页面。
  const { createServer } = await import('node:http');
  const { timingSafeEqual, randomBytes } = await import('node:crypto');
  const token = randomBytes(24).toString('hex');
  const exactToken = (req) => { const v = Buffer.from(req.headers['x-unarmor-token'] ?? '', 'utf8'); return v.length === token.length && timingSafeEqual(v, Buffer.from(token)); };
  const valid = (input) => {
    if (!input || input.product !== 'unarmor' || !Object.keys(models).includes(input.model) || typeof input.language !== 'string' || typeof input.profile !== 'string' || !Object.hasOwn(profiles, input.profile)) throw new InputError('配置格式错误');
    if (typeof input.task !== 'string' || typeof input.audience !== 'string' || typeof input.custom !== 'string' || !Array.isArray(input.nonGoals) || !input.nonGoals.every(x => typeof x === 'string')) throw new InputError('配置字段类型错误');
    normalize({ ...input, version: input.version ?? '0.1.0', rules: input.rules?.length === 1 && input.rules[0] === 'none' ? [] : input.rules });
    if (input.version !== undefined && !/^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/i.test(input.version)) throw new InputError('配置版本无效');
    return { ...input, version: input.version ?? '0.1.0' };
  };
  let current = valid(JSON.parse(original));
  let revision = 0;
  let diskHash = await sha256(original);
  const save = async (input) => {
    valid(input);
    const protectedText = JSON.stringify(input);
    if (Buffer.byteLength(protectedText) > 120000 || input.task.length > 36000 || input.audience.length > 1200 || input.custom.length > 800 || input.nonGoals.length > 24 || input.nonGoals.some(x => x.length > 3600) || input.rules.length > 6) throw new InputError('配置超出存储上限，未保存');
    const data = JSON.stringify(input, null, 2) + '\n';
    await mkdir(dirname(target), { recursive: true });
    if (diskHash) {
      const latest = await readText(target, null);
      if (latest !== null && await sha256(latest) !== diskHash) throw new InputError('磁盘文件已在别处变更（可能发生并发保存）；请核对预览并再次保存。', 'E_CONFLICT');
    }
    await writeFile(target, data, 'utf8');
    diskHash = await sha256(data);
    current = JSON.parse(data);
    revision++;
    return current;
  };
  const allow = (req) => { if (!['127.0.0.1', 'localhost'].includes(req.headers.host?.split(':')[0])) throw new InputError('Host 不是本机', 'E_LOCAL'); };
  const page = () => html.replace('/*__BOOT__*/null', () => JSON.stringify({ initial: current, token, file: basename(target), loadedFromFile: positional.length > 0 }).replace(/</g, '\\u003c'));
  const server = createServer(async (req, res) => {
    try {
      allow(req);
      if (req.method === 'GET' && req.url === '/') return send(res, 200, page(), 'text/html; charset=utf-8', { 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'" });
      if (req.method === 'GET' && req.url === '/api/session') return send(res, 200, JSON.stringify({ data: current, revision }), 'application/json; charset=utf-8');
      if (req.method === 'POST' && req.url === '/api/session') {
        if (!exactToken(req)) return send(res, 403, JSON.stringify({ error: '会话令牌不匹配，请刷新当前页面。' }), 'application/json; charset=utf-8');
        if (!/^application\/json;\s*charset=utf-8$/i.test(req.headers['content-type'] || '')) throw new InputError('Content-Type 应为 application/json; charset=utf-8');
        if (req.headers.origin && !['http://127.0.0.1:' + server.address().port, 'http://localhost:' + server.address().port].includes(req.headers.origin)) return send(res, 403, JSON.stringify({ error: '请求来源不匹配。' }), 'application/json; charset=utf-8');
        if (Number(req.headers['content-length'] || 0) > 180000) { res.setHeader('Connection','close'); throw new InputError('请求体过大'); }
        let length = 0; const chunks = [];
        for await (const chunk of req) { length += chunk.length; if (length > 180000) { req.destroy(); throw new InputError('请求体过大'); } chunks.push(chunk); }
        let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new InputError('请求体不是有效 JSON'); }
        if (!body || typeof body !== 'object' || Object.keys(body).some(k => k !== 'config' && k !== 'revision') || !('config' in body)) throw new InputError('保存仅接受 config；不是任意文件写入接口');
        if (body.revision !== revision) throw new InputError('本页面不是最新会话，请核对磁盘版本后重新加载。', 'E_CONFLICT');
        const data = await save(body.config);
        return send(res, 200, JSON.stringify({ data, revision, file: basename(target) }), 'application/json; charset=utf-8');
      }
      if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, 'Method not allowed', 'text/plain', { Allow: 'GET, POST' });
      return send(res, 404, 'Not found');
    } catch (e) { return send(res, e.code === 'E_CONFLICT' ? 409 : e.code === 'E_LOCAL' ? 403 : 400, JSON.stringify({ error: e.message || '请求失败' }), 'application/json; charset=utf-8'); }
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  console.log(`Unarmor 已在本机启动：http://127.0.0.1:${server.address().port} — 按 Ctrl+C 停止`);
  console.log('文件保存仅在你点击保存时发生；此服务不调用模型、不上传到外部。');
  const stop = () => server.close(() => process.exit(0));
  process.once('SIGINT', stop); process.once('SIGTERM', stop); process.once('SIGHUP', stop);
  process.stdin.once('end', stop);
}

export async function main(args = process.argv.slice(2)) {
  const { flags, positional } = parseArgs(args);
  if (positional[0] === 'build' && !Object.keys(flags).length) throw new InputError('build 需要 --out 等选项');
  if (flags['--help'] || flags['-h'] || positional[0] === 'help') {
    if (positional.length > 1 || Object.keys(flags).some(k => k !== '--help' && k !== '-h')) throw new InputError('--help 不能与其它选项和路径混用');
    console.log(HELP); return;
  }
  if (flags['--help'] !== undefined || flags['-h'] !== undefined || positional[0] === 'help') {
    if (positional.length > 1 || Object.keys(flags).some(k => !['--help', '-h'].includes(k))) throw new InputError('--help 不能与其它选项和路径混用');
    console.log(HELP); return;
  }
  if (flags['--version']) {
    if (Object.keys(flags).length > 1 || positional.length) throw new InputError('--version 不能与其它选项和路径混用');
    console.log('0.1.0'); return;
  }
  if (positional[0] === 'build' || Object.keys(flags).some(k => k !== '--port' && k !== '--examples')) return build(flags, process.cwd());
  if (positional[0] === 'diff') {
    if (Object.keys(flags).some(k => k !== '--help' && k !== '-h')) throw new InputError('diff 不接收选项');
    if (positional.length !== 3) throw new InputError('用法：unarmor diff a.txt b.txt');
    const result = unifiedDiff(await readText(resolve(positional[1])), await readText(resolve(positional[2])));
    process.stdout.write(result.text);
    process.exitCode = result.same ? 0 : 1; return;
  }
  await startServer(args, process.cwd());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e instanceof InputError ? `错误：${e.message}` : e.stack || String(e)); process.exitCode = 2; });
}
