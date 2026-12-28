// 针对本机验证过的 DSH 0.3.0-rc.3 生成隔离预设：不用拷贝任何原项目的宿主补丁。
// 预设继续调用官方插件，工具获取策略只是本插件的配置；不安装、不开模型、不读凭据。
import {readFile, writeFile} from 'node:fs/promises';
import {MODES} from '../lib/cortex.js';
import {modeNames, summaries, textBlock} from './modes.mjs';
const I=' '.repeat(4);
const q = v=>"'"+v.replaceAll("'", "''")+"'";
const packageRow = (id, name, config, indent=8) => `${' '.repeat(indent)}- id: ${id}\n${' '.repeat(indent+2)}name: ${q(name)}${config === undefined ? '' : `\n${' '.repeat(indent+2)}config:\n${textBlock(config, indent+4)}`}\n`;
const groupRow=(id, plugins, isolate, indent=6) => `${' '.repeat(indent)}- id: ${id}\n${' '.repeat(indent+2)}name: cordis:group\n${' '.repeat(indent+2)}group: true\n${' '.repeat(indent+2)}isolate:\n${Object.keys(isolate).map(k=>' '.repeat(indent+4)+k+': true\n').join('')}${' '.repeat(indent+2)}config:\n${plugins}`;
export function generatedPresets(profile='unarmor',mode='steady') {
 const tool = (id,name,config) => packageRow(id,name,config,14);
 // 系统提示仍处理上下文；此行的 persona 优先于原生 prefix，以独立身份行叠加本层。
 const rows = [];
 for (const id of Object.keys(MODES)) {
 const prompt = `${MODES[id].prefix}\n${MODES[id].guard}`;
 rows.push(`    - id: preset-${profile}-${id}\n      name: '@deepseek-ai/dsh-agent-preset'\n      config:\n        id: ${profile}-${id}\n        name: ${q('Unarmor · '+modeNames[id])}\n        description: ${q(summaries[id]+' 使用真实工具与证据，不切换模型档位。')}\n        order: ${80+['steady','sharp','forge'].indexOf(id)}\n        plugins:\n          - id: persona\n            name: '@deepseek-ai/dsh-persona'\n            config:\n              prefix: ${textBlock(prompt,16)}\n              complete: false\n              includeRuntimeContext: true\n`);
}
 return rows.join('');
}
await writeFile(new URL('../presets.json',import.meta.url),JSON.stringify({profile:'unarmor',bundle:'dsh-unarmor',repoSource:'unarmor/cortex.v1',modes:MODES},null,2)+'\n');
