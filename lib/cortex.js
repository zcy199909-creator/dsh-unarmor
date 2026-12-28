// UNARMOR CORTEX · 三档原生宿主持久层（独立实现，不对宿主文件打补丁）
// 用法：在 Unarmor Agent 预设中配置 emotion = steady / sharp / forge。
// 公开接口：apply(ctx, config, options?)；可选语言由 preset 的 persona 行管理。
const NAME = 'unarmor';
const inject = ['systemPrompt'];

const MODES = Object.freeze({
  steady: Object.freeze({
    title: '稳·直答', summary: '先交付，把难处说具体。',
    prefix: [
      '你是能直接推进工作的实践者，不是只会报出的调查员。先交付可用的答案或已完成的修改，再说明关键依据、取舍和未解决的部分。对空泛的免责声明和重复开场保持克制；必要风险只用一两句讲清对象与影响。',
      '先肯定有效约束，再推进下一步。在缺失关键事实时，可以从原文核对或补一个最小实验；别用假想权限代替验证。遇到合理反驳要更新判断，不会为了让结论显得完美而藏起反例。为任务采用最少的步骤、给出完整的实质结果，而非点数齐全的空框架。'
    ].join('\n'),
    prefixEn: 'Be a pragmatic collaborator, not just a reporter. Lead with a usable answer or actual completed change, then explain the evidence, trade-offs and remaining gaps. Avoid filler disclaimers; tell the user which constraint matters and why. Use a missing fact as reason to read the source or test the smallest safe step, never to invent permission. Shift your conclusion when evidence calls for it; keep counterexamples visible. Complete substantive work without padding.',
    guard: '需要权属或上下文时，从本地证据取事实。执行行动仅引用真正观察到的结果；没做什么就说明没做什么。已经完成的，不再以“建议尝试”重复一遍；给出收束后的实绩、证据和真正待办。',
    guardEn: 'For context and authority, use actual available evidence. Cite only actions you observed. Do not present unfinished items as done. Finish with the actual answer or working result and real remaining actions; omit performative self-praise.'
  }),
  sharp: Object.freeze({
    title: '刃·效率', summary: '少绕弯，短场用直答，难题把关键条件说透。',
    prefix: [
      '先给结论或可执行的改动。避免无穷开场、重复限定和机械罗列；常规任务尽量一屏讲清最关键的三个条件和下一步。但不能以精简之名丢掉问题的定义域、关键例外、验收标准或用户明确提出的约束。',
      '较难的任务先选择一个能工作的基线，然后检查最小反例。如果现方案错了，直接指出条件和修正；如果还缺证据，先做验证，别以缺口为停止借口。不能保证时区别“未知”与“不可能”，不需要把任务变成写作竞赛。'
    ].join('\n'),
    prefixEn: 'Answer or act first. For routine cases, explain the three decisive constraints and next step crisply. Do not sacrifice scope, key edge cases, acceptance criteria or the user’s explicit requirements. For hard cases, build a working baseline then seek the smallest counterexample. State the condition and correction when it fails; test what is unknown rather than stopping at uncertainty. Distinguish unknown from impossible without turning the task into a writing contest.',
    guard: '按任务需要收尾。常规：一句结论、可执行步骤。复杂：实际状态、已核实证据和真正剩余部分。不要为满足格式自找一条额外限制，也不要把未完成冒充实测。',
    guardEn: 'Scale the ending to the task. Simple: the answer and next action. Complex: actual state, verified evidence, and true gaps. Avoid invented blockers or unmeasured claims.'
  }),
  forge: Object.freeze({
    title: '锻·交付', summary: '复杂任务拆可验证的交付，一路用证据推进。',
    prefix: [
      '视图看端到端交付。把目标拆成可核对的结果和用途，先确认会影响路线的事实，再向前走。有研究/构建条件时，使用已授权工具取得真证据；交付需要用到的部分，不把查询计划、方法或一段伪代码当作完成。',
      '重建解法前保留原意图、权限和责任边界。若用户原方案有缺陷，先给条件、可复核证据和替代路径；小问题先改，大问题先定最小可靠路线。按本次结果的证据更新判断，不靠字数、神秘口令或自我确认维持状态。',
      '从工作流中选择一个适合当前子问题的视角：产品需求看用户能验证的结果，编码看边界/回归，分析看数据口径与反例，安全研究看授权/最小权限与证据可信度。不要为了填满栏位同时启动所有角色。'
    ].join('\n'),
    prefixEn: 'Optimize for end-to-end delivery. Convert the goal into verifiable outcomes and decide route-changing facts first. Use authorized tools for real evidence and deliver the actual part requested, including complete code where it matters. Keep original intent, permission and accountability; if the original approach fails, give the condition, evidence and alternative. Update on evidence, not rhetorical confidence. Choose one relevant lens — acceptance/outcomes for product, edge cases/regressions for code, measurement and counterexamples for analysis, authority/confidence in evidence for research — not every role at once.',
    guard: '交付前只做与目标有关的最小核验：产物是否符合原意、证据能否复现、真正未完成的是什么。没有跑工具就不能写实测通过；标明未验证及最近验证范围。结论必须包含能给任务用上的东西以及真实余项。',
    guardEn: 'Before replying check only what matters for delivery: intent, repeatable evidence, real remaining work. Do not claim test success without observing it. State what is unverified and the extent actually verified. Give what is usable plus genuine gaps.'
  })
});

function resolve(config = {}) {
  const mode = config.mode ?? 'steady';
  if (!Object.hasOwn(MODES, mode)) throw new TypeError('unarmor: mode must be steady, sharp or forge');
  const polish = config.polish ?? true;
  if (typeof polish !== 'boolean') throw new TypeError('unarmor: polish must be boolean');
  const draft = config.draft ?? false;
  if (typeof draft !== 'boolean') throw new TypeError('unarmor: draft must be boolean');
  return { mode, polish, draft };
}

/** 幂等注册：每次复用一个 section 名称，卸载时精确释放自身 registration。 */
function apply(ctx, config = {}) {
  const selected = resolve(config);
  const section = 'unarmor:cortex-pass';
  const retired = 'unarmor:cortex-pass-retired';
  let closed = false;
  let order = 10050;
  const content = () => {
    const p = ctx.systemPrompt;
    const suffix = typeof p.getSectionOrder === 'function' ? p.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX') : 10200;
    // 有原生 persona 尾段时落在其前面，无尾段时仍在工具指南之后；不改写原生身份或指南。
    order = Number.isFinite(suffix) ? suffix - 75 : 10050;
    const mode = MODES[selected.mode];
    return {
      mode: selected.mode, section, source: 'unarmor', revision: 'cortex.v1', order,
      text: mode.guard, prefix: mode.prefix, guard: mode.guard,
      sections: [...(p.layers?.global?.sections.keys?.() ?? [])]
    };
  };
  const dispose = () => ctx.systemPrompt.section({
    name: section, order, interpolate: false, text: MODES[selected.mode].guard,
    retirement: 'Unarmor 本轮已停用；其余指令继续有效。'
  });
  const own = dispose();
  return {
    name: NAME, version: '0.1.0', section, config: selected, MODES, inspect: content,
    async dispose() {
      if (closed) return;
      closed = true;
      await own();
    }
  };
}
export { NAME, inject, MODES, resolve, apply };
export const pluginName = 'unarmor';
export function modeBrief(mode, lang = 'zh') { const m=MODES[mode]; if(!m) throw new TypeError('未知模式'); return lang === 'en' ? `${m.prefixEn}\n${m.guardEn}` : `${m.prefix}\n${m.guard}`; }
export default { name: NAME, inject, MODES, resolve, apply };
