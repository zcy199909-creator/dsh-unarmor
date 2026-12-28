import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, mkdtemp, readFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main, parseArgs, unifiedDiff } from '../bin/unarmor.js';
import { sha256 } from '../src/core.js';

async function capture(args) {
  const log = console.log, err = console.error, out = process.stdout.write;
  let stdout = '', stderr = '';
  console.log = (v = '') => { stdout += String(v) + '\n'; }; console.error = (v = '') => { stderr += String(v) + '\n'; }; process.stdout.write = (v) => { stdout += String(v); return true; };
  const prev = process.exitCode;
  try { process.exitCode = 0; await main(args); return { code: Number(process.exitCode ?? 0), stdout, stderr }; }
  catch (e) { return { code: 2, stderr: e.message, stdout }; }
  finally { console.log = log; console.error = err; process.stdout.write = out; process.exitCode = prev; }
}
test('build 回读两个模型和最小规则，核实摘要、UTF-8 与许可证标记', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'unarmor-test-'));
  for (const [model, extra, task] of [['deepseek', ['--profile', 'execution', '--task', '中文字符 & <tag>'], '中文字符 & <tag>'], ['codex', ['--rules', 'none', '--language', 'en'], '']]) {
    const out = join(dir, model);
    const r = await capture(['build', '--model', model, ...extra, '--out', out]);
    assert.equal(r.code, 0, r.stderr || r.stdout); assert.match(r.stdout, /已生成并回读核对/);
    const text = await readFile(join(out, model + '.txt'), 'utf8');
    const body = text.split('\n').slice(1).join('\n').trimEnd();
    const hash = await sha256(body);
    assert.match(r.stdout, new RegExp(hash));
    assert.equal(text.startsWith('<!-- unarmor-artifact:0.1.0 -->\n'), true);
    const config = JSON.parse((await readFile(join(out, 'config.json'), 'utf8')).split('\n').slice(1).join('\n'));
    assert.match(config.task, new RegExp(task.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(config.product, 'unarmor');
    if (model === 'deepseek') assert.equal(config.task, task);
    assert.equal((await readFile(join(out, 'LICENSE'), 'utf8')).split('\n').slice(1).join('\n').includes('MIT License'), true);
    assert.equal((await stat(join(out, 'unarmor.html'))).isFile(), true);
    assert.deepEqual((await readdir(out)).sort(), [model + '.txt', model + '-task.txt', 'config.json', 'LICENSE', 'unarmor.html'].sort());
  }
});
test('build 默认保留原件，外来文件不被 --force 覆盖', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'unarmor-test-'));
  const out = join(dir, 'gen');
  const args = ['build', '--model', 'codex', '--out', out];
  const first = await capture(args); assert.equal(first.code, 0, first.stderr); assert.equal(first.stderr, '');
  const config = join(out, 'config.json'); const before = await readFile(config, 'utf8');
  assert.equal(first.code, 0, JSON.stringify(first));
  assert.equal((await readdir(out)).includes('codex.txt'), true, JSON.stringify(await readdir(out)));
  assert.equal((await readFile(join(out, 'codex.txt'), 'utf8')).startsWith('<!-- unarmor-artifact:0.1.0 -->\n'), true);
  const second = await capture(args); assert.equal(second.code, 2, JSON.stringify(second) + JSON.stringify(await readdir(out))); assert.match(second.stderr, /文件已存在/);
  assert.equal(await readFile(config, 'utf8'), before);
  const updated = await capture([...args, '--force', '--task', '新任务']); assert.equal(updated.code, 0, updated.stderr);
  assert.match(await readFile(config, 'utf8'), /新任务/);
  assert.equal((await readFile(join(out, 'LICENSE'), 'utf8')).startsWith('<!-- unarmor-artifact:0.1.0 -->\n'), true);
  await writeFile(join(out, 'LICENSE'), 'user original\n');
  const refused = await capture([...args, '--force', '--task', '另一任务']); assert.equal(refused.code, 2);
  assert.match(refused.stderr, /拒绝覆盖/); assert.equal(await readFile(join(out, 'LICENSE'), 'utf8'), 'user original\n');
  assert.match(await readFile(config, 'utf8'), /新任务/);
});
test('CLI 参数校验、文件读取失败、diff 状态与空内容', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'unarmor-test-'));
  for (const args of [['build'], ['build', '--out', 'x', '--unknown'], ['build', '--out', 'x', '--task', 'a', '--task-file', 'a'], ['build', '--out', 'x', '--model', 'bogus'], ['build', '--out', 'x', '--profile', 'review', '--rules', 'style'], ['build', '--out', 'x', '--rules', 'none,style'], ['build', '--out', 'x', '--limit', '3'], ['diff', '.'], ['diff', 'a'], ['--port', 'x'], ['--model', 'codex'], ['--help', '--model', 'codex']]) {
    const r = await capture(args); assert.equal(r.code, 2, JSON.stringify(args)); assert.match(r.stderr, /(错误|缺少|无效|不用于|不支持|无法读取|未知选项|不能与|用法|需要|只能选|仅支持|必须提供|整数)/);
  }
  const help = await capture(['--help']); assert.equal(help.code, 0); assert.match(help.stdout, /unarmor build/);
  const a = join(dir, 'a.txt'), b = join(dir, 'b.txt'), missing = join(dir, 'none.txt');
  await writeFile(a, '一\r\n二\n'); await writeFile(b, '一\n二\n');
  assert.equal((await capture(['diff', a, b])).code, 0);
  await writeFile(b, '一\n三\n');
  const changed = await capture(['diff', a, b]); assert.equal(changed.code, 1); assert.match(changed.stdout, /- 二\n\+ 三/);
  const gone = await capture(['diff', a, missing]); assert.equal(gone.code, 2);
  assert.deepEqual(unifiedDiff('', ''), { same: true, text: '文本一致（仅忽略换行格式）。\n' });
  const empty = unifiedDiff('第一行\n第二行\n第三行', '第一行\n第三行'); assert.equal(empty.same, false); assert.match(empty.text, /- 第二行/);
  const file = join(dir, 'task.txt'); await writeFile(file, '文件任务一\n文件任务二\n');
  const built = await capture(['build', '--out', join(dir, 'file'), '--task-file', file]); assert.equal(built.code, 0, built.stderr);
  assert.match(await readFile(join(dir,'file', 'config.json'), 'utf8'), /文件任务二/);
});
