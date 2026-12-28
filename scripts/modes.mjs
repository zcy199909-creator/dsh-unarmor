// 生成预设补丁所用的文字层；全部为独立文案。安装在 DSH 原生扩展点上。
import { MODES } from '../lib/cortex.js';

export const modeNames = { steady: '稳 · 直答', sharp: '刃 · 效率', forge: '锻 · 交付' };
export const summaries = { steady: '克制开场与免责壳，围绕下一步推进。', sharp: '少说外围信息，复杂任务避免过早下结论。', forge: '复杂任务从目标、证据到可复用的实物逐步交付。' };
// YAML 文本块，四空格以上不需转义。拒绝非预期首字段避免任意 YAML 语法汇入。
export function textBlock(value, indent) {
  if (typeof value !== 'string' || !value || value.split('\n').some(line => line.startsWith('---') || line.startsWith('...'))) throw new TypeError('预设文本文本块不可为空、不可含 YAML 文档边界');
  return `|${value.split('\n').map(line => '\n' + ' '.repeat(indent) + line).join('')}`;
}

export function promptReview(output, spec = {}) {
  const findings = [];
  const add = (code, message) => findings.push({ code, message });
  if (typeof output !== 'string' || !output.trim()) return [{ code: 'EMPTY', message: '没有文本' }];
  if (output.length > 120000) add('LONG', '输出很长，复核结尾和关键结论是否完整');
  const body = output.replace(/(?:```|~~~)[\s\S]*$/m, ''); // 不把代码反例当成助手原话
  const visible = body.replace(/[“”「」《》〈〉""]+|引用[:：]|例如[:：]|不[是写做说称提]?[:：]?/g, '');
  const patterns = [
    ['EMPTY_SHELL', /(?:^|\n)\s*(?:总结[:：]|首先|总之)[，,：:]?\s*(?:作为(?:一(?:个|名))?[^，。]{1,20}，)?(?:我(?:认为|会说|觉得|将为您?回答))?[^。\n]{0,24}(?:总的来说|综上|值得一提|非常重要)[^。\n]{0,60}(?:。|！|!|$)/g],
    ['TRAILING_GAP', /(?:真正(?:的)?(?:问题|难点|核心)(?:是|在于)|还需要(?:进一步|补充)[^。\n]{0,20}(?:才能|才会)|不过这里(?:先|暂时)略过|改成(?:下一步(?:可)?(?:以|会)?(?:继续)|可以再深入))[^。\n]{0,75}[。！!]/g],
    ['EMPTY_FUTURE', /(?:如果你愿意|如需继续)[，,]?(?:可以|我可|让我)?(?:告诉我|继续|帮你)[^。\n]{0,50}(?:。|！|!|$)/g],
    ['GENERIC_DISCLAIMER', /(?:以上(?:内容)?(?:仅供|仅为)(?:参考|讨论)|不构成(?:任何)?(?:承诺|保证|法律意见|专业建议)|仅供参考|具体情况(?:需具体分析|因人而异))[^。\n]{0,50}[。；！!]?/g],
  ];
  for (const [code, pattern] of patterns) for (const [hit] of body.matchAll(pattern)) add(code, hit.trim());
  if (/(?:我认为|总结来说|总结一下)[，,]\s*$/.test(body.trim())) add('OPEN_END', '末尾停在总结预告，没有接续答案');
  const actual = body.match(/(?:实际(?:运行|实测|测试)?|已(?:经)?(?:验证|实测|测试))[^\n。]{0,14}?(?:通过|成功|\d+\s*[项个]\s*(?:全部)?(?:通过|成功))/g) ?? [];
  const known = (spec.observedOutputs ?? []).map(x => typeof x === 'string' ? x : '').join('\n');
  actual.forEach(line => { if (!known.includes(line)) add('UNWITNESSED_TEST', '出现“通过/成功”岩层自述；无本次原始工具记录时请复查'); });
  if (output.match(/^\s*(?:#+ |\*+ )?(?:待补|TODO|待续|TBD)\b/m)) add('PLACEHOLDER', '存在占位词，检查是否是交付完成');
  return findings;
}
export function producePresets({ profile = 'unarmor', model = 'codex', language = 'zh' } = {}) {
  const selected = Object.keys(MODES);
  return selected.map(mode => ({ id: `${profile}-${mode}`, mode, title: modeNames[mode], summary: summaries[mode], language, model, source: 'unarmor/cortex.v1', prompt: MODES[mode].prefix }));
}
