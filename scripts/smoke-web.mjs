// 开发期浏览器验收辅助工具，不安装浏览器，不联网。依赖外部 playwright-core。
import { createRequire } from 'node:module';
import { pathToFileURL as localUrl } from 'node:url';
let chromium;
if (process.env.UNARMOR_PLAYWRIGHT_CORE) chromium = (await import(localUrl(process.env.UNARMOR_PLAYWRIGHT_CORE))).chromium;
else try { ({ chromium } = await import(process.env.UNARMOR_PLAYWRIGHT_CORE || 'playwright-core')); }
catch (e) { console.error('需安装 playwright-core，或用 UNARMOR_PLAYWRIGHT_CORE 指向其绝对入口。',e.message); process.exit(2); }
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const source = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ executablePath: process.env.UNARMOR_BROWSER || undefined, headless: true, args:['--no-sandbox'] }).catch(e => { console.error('需安装浏览器，或设置 UNARMOR_BROWSER 指向其可执行文件。', e.message); process.exit(2); });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(pathToFileURL(join(source, 'index.html')).href);
  await page.waitForFunction(() => !document.querySelector('#copy').disabled, null, { timeout: 10000 });
  assert.equal(await page.locator('#rule-list input:checked').count(), 6);
  assert.equal(await page.locator('#profile option:not([value=custom])').count(), 3);
  await page.locator('input[name=model][value=deepseek]').check();
  const preview = () => page.locator('#prompt').inputValue();
  const until = async (test, label) => { try { await page.waitForFunction(test,null,{timeout:15000}); } catch(e) { console.error('fail step',label,{value:(await preview()).slice(0,68), label}); throw e; } };
  await page.waitForTimeout(200);
  await until(() => document.querySelector('#prompt').value.startsWith('# UNARMOR · DeepSeek'),'model');
  await page.locator('[data-rule=execution]').uncheck(); await page.waitForTimeout(200);
  await until(() => !document.querySelector('#prompt').value.includes('以交付为准'),'uncheck');
  assert.equal(await page.locator('[data-rule=execution]').isChecked(),false);
  assert.equal(await page.locator('#profile').inputValue(),'custom');
  await page.locator('label[data-profile=clarity]').click(); await page.waitForTimeout(250);
  assert.equal(await page.locator('#rule-list input:checked').count(), 4);
  await page.locator('label[data-profile=execution]').click(); await page.waitForTimeout(1000);
  try { await until(() => document.querySelector('#prompt').value.includes('## 激活规则'),'execution preset'); } catch(e) { console.log({status:await page.locator('#guardrail').textContent(), p: await page.locator('#profile').inputValue(), model:await page.locator('input[name=model]:checked').inputValue(), checked:await page.locator('#rule-list input').evaluateAll(els=>els.map(e=>[e.value,e.checked])), partial:(await preview()).slice(160,330)}); throw e; }
  assert.equal(await page.locator('#rule-list input:checked').count(), 5);
  await page.locator('#custom').fill('</script><script>错误</script> 中文 & 末尾');
  await page.locator('#task').fill('同一任务 CRM & 验证');
  await page.waitForFunction(() => document.querySelector('#prompt').value.includes('同一任务 CRM & 验证') && document.querySelector('#prompt').value.includes('</script><script>错误</script>'),null,{timeout:7000});
  const prompt = await page.locator('#prompt').inputValue();
  assert.equal(await page.locator('input[name=model]:checked').inputValue(),'deepseek');
  assert.equal(await page.locator('#rule-list input:checked').count(),5);
  const hash = (await page.locator('#hash').textContent()).replace('…','');
  assert.match(hash,/^[a-f0-9]{64}$/);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '390px 页面不应横向滚动');
  await page.locator('#import').click();
  await page.locator('#editor-text').fill('非标准编辑\n不自行声明有效');
  await page.locator('#validate').click();
  await page.waitForFunction(() => document.querySelector('#guardrail').textContent.includes('文本不同'),null,{timeout:4500});
  assert.match(await page.locator('#guardrail').textContent(),/文本不同/);
  await page.locator('#close').click();
  assert.deepEqual(errors, []);
  console.log('离线浏览器主路径通过（模型、规则、原文、六十四位摘要、390px）。');
} finally { await browser.close(); }
