// 规则目录与模板预览；local 模式表示用户定义的组合。
export const LIMITS = { custom: 800, title: 48, document: 60000, value: 1200 };
export const modes = Object.freeze({
  codex: Object.freeze({ label: 'Codex', note: '面向可验证交付：需求、工程约束、验证动作。', install: '将生成内容作为本轮任务指令、自定义指令或项目指令。宿主可追加自己的指令，提示词不改变沙箱或审批配置。' }),
  deepseek: Object.freeze({ label: 'DeepSeek', note: '面向清晰推理：事实、判断、表达和不丢失约束。', install: '适合 API/聊天式用法；新会话粘贴生成的提示词，再提交任务。若已用 Codex CLI 接入 DeepSeek，选择 Codex 模式。' }),
});
export const models = modes;
export const ruleLabels = Object.freeze({
  clarity: ['把问题说清楚', '先确定问题，再决定篇幅；结论、依据与未知分开。'],
  execution: ['以交付为准', '复杂任务先拆步骤；按原需求完成并核实结果，不以建议或清单代替完整交付。'],
  review: ['不回避证据', '用户的偏好不自动等于事实。有反对理由就论证，发现错误就指出，证据不足就收窄结论。'],
  alternatives: ['先给可运行版本', '在多个方案中选择时，说明取舍并推进；把可选优化与尚未满足的需求分开。'],
  style: ['表达去冗余', '去掉空泛开场、重复免责声明与机械客套。必要的风险提示保留并说明具体影响。'],
  auditable: ['输出可验收', '关键结论附可核对的证据或步骤；实际验证与推测明确区分，不把自述当作证明。'],
});
export const rules = Object.freeze(Object.keys(ruleLabels));
export const profiles = Object.freeze({
  clarity: Object.freeze({ label: '清障', hint: '说清问题，不绕弯', ids: ['clarity', 'review', 'style', 'auditable'] }),
  execution: Object.freeze({ label: '交付', hint: '从任务到验收', ids: ['clarity', 'execution', 'review', 'style', 'auditable'] }),
  review: Object.freeze({ label: '对撞', hint: '先给方案，再挑战它', ids: ['clarity', 'execution', 'review', 'alternatives', 'style', 'auditable'] }),
});
