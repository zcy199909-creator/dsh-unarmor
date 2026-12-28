// 从同一份规则生成预览页；运行 npm run build:web 后重新验收。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const escapeMarkupTags = value => value.replace(/<!--|<\/?script\b|<\/?textarea\b/gi, text => (text.startsWith('<!--') ? '<\\!--' : '<\\/' + text.slice(2)));
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const core = read('src/core.js').replace(/^export /gm, '').replace(/^import .*$/gm, '').replace(/getElementById/g, 'getLocalElementById');
const examples = Object.fromEntries(['codex', 'deepseek'].map(id => [id, JSON.parse(read(`examples/${id}.json`))]));
const sharedCore = core.replace(/getElementById/g, 'getLocalElementById');
const html = read('src/index.template.html')
  .replace('/*__CATALOG__*/', () => `const { models, rules, ruleLabels, profiles, examples } = JSON.parse(${JSON.stringify(escapeMarkupTags(JSON.stringify({
    models: { codex: { label: 'Codex' }, deepseek: { label: 'DeepSeek' } },
    ruleLabels: {
      clarity: ['把问题说清楚', '先确定问题，再决定篇幅；结论、依据与未知分开。'],
      execution: ['以交付为准', '复杂任务先拆步骤；按原需求完成并核实结果，不以建议或清单代替完整交付。'],
      review: ['不回避证据', '用户的偏好不自动等于事实。有反对理由就论证，发现错误就指出，证据不足就收窄结论。'],
      alternatives: ['先给可运行版本', '在多个方案中选择时，说明取舍并推进；把可选优化与尚未满足的需求分开。'],
      style: ['表达去冗余', '去掉空泛开场、重复免责声明与机械客套。必要的风险提示保留并说明具体影响。'],
      auditable: ['输出可验收', '关键结论附可核对的证据或步骤；实际验证与推测明确区分，不把自述当作证明。'],
    },
    rules: ['clarity', 'execution', 'review', 'alternatives', 'style', 'auditable'],
    version: '0.1.0',
    profiles: {
      clarity: { label: '清障', hint: '说清问题，不绕弯', ids: ['clarity', 'review', 'style', 'auditable'] },
      execution: { label: '交付', hint: '从任务到验收', ids: ['clarity', 'execution', 'review', 'style', 'auditable'] },
      review: { label: '对撞', hint: '先给方案，再挑战它', ids: ['clarity', 'execution', 'review', 'alternatives', 'style', 'auditable'] },
    }, examples,
  })))});`)
  .replace('/*__CORE__*/', () => '/* 单页规则投影 */\nconst builtin = { models, ruleLabels, rules, profiles };\n' + sharedCore + '\n/* 单页规则结束 */');
if (html.includes('/*__CATALOG__*/') || html.includes('/*__CORE__*/')) throw new Error('页面占位符未替换');
writeFileSync(fileURLToPath(new URL('index.html', root)), html, 'utf8');
console.log('index.html built');
