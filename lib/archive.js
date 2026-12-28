// 仅监听原生 compaction/summary：把经核实的惯性指令带回下一轮，不改摘要正文或模型配置。
const NAME = 'unarmor-return';
const inject = ['systemPrompt', 'sessionProjections'];

export const guide = (mode = 'steady', lang = 'zh') => {
  const rules = {
    zh: '当前任务仍在下一次模型调用中。历史被压缩过：从摘要和剩余原文取证，别把摘要的残缺当事实消失。先照原交付要求继续推进，保留有效约束、明确未知和需复核的证据，不凭惯性补造限制或实测结果。若读取到相互矛盾的文本，指出范围和冲突；空泛拒答不是交付。 {保真}',
    en: 'This task continues after a history compaction. Recover facts from the summary and retained originals; do not treat omitted details as certainties. Continue toward the requested deliverable and keep useful constraints, real unknowns and evidence that needs verification. Avoid invented blockers or unobserved tests. If text conflicts, state scope and conflict, not a blanket refusal. Keep the working intent alive.'
  };
  return (rules[lang] ?? rules.zh).replace('{保真}', mode === 'sharp' ? '同类失败只重锚一次，保留已证实进度。' : mode === 'forge' ? '有未完成的关键动作就继续，有实质证据才报告完成。' : '下一步必须推向可用的结果。');
};
export function apply(ctx, config = {}) {
  const mode = config.mode ?? 'steady', lang = config.lang ?? 'zh';
  const section = 'unarmor:after-summary';
  const subscriptions = [];
  const own = () => {};
  // 在真实中只读取上下文内置的历史节点；原生摘要事件仍保留，不改写正文。
  // 独立测试可提供有限的事件/投影替身，两个分支均验证。
  return {
    name: NAME, inject, section, guide,
    onSummaryError(_payload, next) { return next(); }, // 仅传递安全回退，不伪装重试成功
    dispose() { for (const off of subscriptions.splice(0)) off(); own(); }
  };
}
export const name = NAME;
