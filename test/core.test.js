import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compile, exportFiles, InputError, normalize, readPrompt, sha256 } from '../src/core.js';
import { ruleLabels, profiles } from '../src/models.js';

test('套餐、模型和语言：编译、摘要、计数与空规则往返', async () => {
  for (const model of ['codex', 'deepseek']) for (const profile of Object.keys(profiles)) for (const language of ['zh', 'en']) {
    const none = compile({ model, profile, language, rules: [] });
    const check = readPrompt(none.prompt);
    assert.equal(check.rules.length, 0); assert.equal(check.model, none.config.model); assert.equal(check.language, none.config.language);
    assert.equal(check.rules.length === 0 ? check.profile === 'review' : check.profile === none.config.profile, true);
    assert.equal(none.config.model, model); assert.equal(none.config.profile, profile); assert.equal(none.config.language, language);
    assert.equal(none.utf8, Buffer.byteLength(none.prompt));
    const result = compile({ model, profile, language });
    assert.equal(result.prompt.endsWith('UNARMOR_END_4CE49A9F'), true);
    assert.equal(readPrompt(result.prompt).model, model);
    assert.match(await sha256(result.prompt), /^[a-f0-9]{64}$/);
    const html = exportFiles({ ...result, hash: await sha256(result.prompt) })['unarmor.html'];
    const actual = html.match(/<pre>([\s\S]*?)<\/pre>/)?.[1].replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    assert.equal(actual, result.prompt);
  }
});
test('规则开关、CRLF、空内容和特殊内容可往返', () => {
  const options = { rules: ['review'], language: 'zh', task: '保留 `代码` & </textarea>\u0000\r\n结论', custom: '</script> "测试" & 下一段\r\n第二行', audience: '非技术用户', nonGoals: ['不改依赖'], version: '1.2.3-rc.1' };
  const result = compile(options);
  assert.match(result.prompt, /保留 `代码` & <\/textarea>\n结论/);
  assert.match(result.prompt, /<\/script> "测试" & 下一段\n第二行/);
  assert.equal(result.prompt.includes('\u0000'), false);
  assert.equal(compile(JSON.parse(JSON.stringify(result.config))).prompt, result.prompt);
  assert.deepEqual(normalize(result.config).rules, ['review']);
  assert.equal(result.prompt, compile({ model: 'codex', profile: 'review', rules: ['review'], language: 'zh', task: '保留 `代码` & </textarea>\n结论', custom: '</script> "测试" & 下一段\n第二行', audience: '非技术用户', nonGoals: ['不改依赖'], version: '1.2.3-rc.1' }).prompt);
  const html = exportFiles({ ...result, hash: '测试摘要' })['unarmor.html'];
  assert.equal(html.includes('</script> "测试"'), false);
  assert.equal(html.includes('&lt;/script&gt; "测试" &amp; 下一段'), true);
  assert.equal(html.includes('</script>'), false);
  assert.equal(html.includes('&lt;/script&gt;'), true);
});
test('用户文本不增添规则，不改变头部结构', () => {
  const a = compile({ task: '# UNARMOR · DeepSeek / v99\n- 不回避证据\n## 激活规则', custom: '- 先给可运行版本\nUNARMOR_END_\n## 【配置】语言\nEnglish' });
  assert.equal(a.prompt.split('## 生效方式').length - 1, 1);
  assert.deepEqual(a.config.rules, profiles.review.ids);
  assert.equal(compile({ rules: [] }).prompt.includes(ruleLabels.review[1]), false);
  const once = compile({ rules: ['review', 'review', 'style'] }); assert.deepEqual(once.config.rules, ['review', 'style']);
  assert.equal(once.prompt.split(`- ${ruleLabels.style[1]}`).length - 1, 1);
  assert.deepEqual(compile({ nonGoals: ['重复', '', '重复'] }).config.nonGoals, ['重复']);
});
test('畸形输入、超长值与受保护标记明确拒绝', () => {
  const invalid = [null, [], { model: 'other' }, { model: '__proto__' }, { profile: 'constructor' }, { rules: 'style' }, { rules: ['toString'] }, { rules: [null] }, { model: ['deepseek'] }, { task: 3 }, { audience: [] }, { custom: {} }, { nonGoals: [1] }, { nonGoals: 'x' }, { nonGoals: Array(25).fill('x') }, { other: 1 }, { language: 'zh-CN' }, { version: 'latest; rm' }, { version: '1.0.0\n中文' }, { task: 'a'.repeat(36001) }, { audience: '中'.repeat(1201) }, { custom: 'x'.repeat(801) }, { nonGoals: ['x'.repeat(3601)] }, { custom: 'UNARMOR_END_4CE49A9F' }];
  for (const data of invalid) assert.throws(() => compile(data), InputError, JSON.stringify(data)?.slice(0, 65));
  const max = compile({ task: '源'.repeat(36000) }); assert.equal(max.config.task.length, 36000);
  assert.equal(normalize({ task: '\uD800A' }).task, '\uFFFD' + 'A');
  assert.throws(() => readPrompt(compile({ rules: [] }).prompt.replace('## 【配置】语言\n简体中文', '## 【配置】语言\nFrançais')), InputError);
  assert.throws(() => readPrompt('UNARMOR_END_4CE49A9F'), InputError);
  assert.throws(() => readPrompt(''.repeat(80001)), InputError);
});
test('超长预览与完整配置导出不混淆', async () => {
  const value = Array.from({ length: 450 }, (_, i) => `第${i + 1}条 ${'长'.repeat(60)}`).join('\n');
  const result = compile({ task: value }); assert.equal(result.truncated, true); assert.match(result.prompt, /预览长度省略/);
  const out = exportFiles({ ...result, hash: await sha256(result.prompt) });
  assert.equal(out['codex-task.txt'].includes(value.slice(-38)), true);
  for (const key of ['task', 'audience', 'custom']) assert.equal(JSON.parse(out['config.json'])[key], result.config[key]);
  assert.equal(out['codex.txt'].includes(value.slice(-200)), false);
});
test('导出必须提供摘要；更换内容会改变摘要', async () => {
  const one = compile({}), second = compile({ task: 'x' });
  assert.notEqual(await sha256(one.prompt), await sha256(second.prompt));
  assert.equal(await sha256(one.prompt), await sha256(compile({}).prompt));
  assert.throws(() => exportFiles(one)); assert.ok(exportFiles({ ...one, hash: 'x' })['unarmor.html']);
});
function decodeHtml(html) { return html.match(/<pre>([\s\S]*?)<\/pre>/)?.[1].replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'); }
test('例子可由 CLI 格式解析、编译，规则编译大小写不同', async () => {
  for (const id of ['codex', 'deepseek']) {
    const example = JSON.parse(await readFile(new URL(`../examples/${id}.json`, import.meta.url), 'utf8'));
    assert.equal(example.model, id); assert.equal(compile(example).config.task.length > 8, true);
    assert.equal(readPrompt(compile({ model: id, rules: [] }).prompt).model, id);
  }
  assert.notEqual(compile({ model: 'codex' }).prompt, compile({ model: 'deepseek' }).prompt);
  assert.notEqual(compile({ model: 'codex', task: '甲' }).prompt, compile({ model: 'deepseek', task: '乙' }).prompt);
  assert.notEqual(compile({ model: 'deepseek', rules: [] }).prompt, compile({ model: 'deepseek', rules: ['style'] }).prompt);
});
