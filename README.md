# Unarmor · 给 Codex 和 DeepSeek 的破甲插件

**[打开工具预览（离线工作台）](index.html)** · [English quick start](#english-quick-start) · [参与共建](CONTRIBUTING.md) · [MIT 许可](LICENSE)

**少一点绕弯和拒绝惯性，多一点清楚、诚实、可验证的交付。**  
Unarmor 是一个开源的双模型提示词工具：选择规则，生成透明的行为指令，带走可审阅的提示词；不用 API Key，不依赖模型 SDK。


## 在 DSH 里实际破甲：原生宿主插件

**主交付是三层组合，不是一页提示词：原生 DSH 预设、宿主持久行为内核、可回退安装器。** 工作台、命令行与规则编译器仍包含在内，既可以单独打开，也可以为预设生成文案。

- [dsh-unarmor 宿主 bundle](scripts/install.mjs) 注册 `unarmor-steady`（稳·直答）、`unarmor-sharp`（刃·效率）、`unarmor-forge`（锻·交付）。DSH 新会话的预设菜单里选中它们；已有会话能否改选由 DSH 的预设锁定规则决定。
- 每个预设把行为指令放在两个实际生效的位置：原生 `deployment:persona-prefix` 身份层和单独的 `unarmor:cortex-pass` 收束层；DSH 的 SystemPrompt 服务按作用域读取它们。宿主按作用域管理，只在选用了该预设的 Agent 生效；不覆盖全局、其它会话、工具权限或模型档位。
- **保留变量**：沿用官方原生工具的 schema、真实输出和审批规则；`cortex` 的安装、装配、切换和卸载有本机 DSH 0.3.0-rc.3 的真实宿主验证。见 [安装、分档切换与恢复](docs/INSTALL.md)；模型是否确实更少拒答/更好完成你需要按同题实测。
- 通过标准 `dsh-unarmor` Cordis bundle 交付独立 MIT 实现，不复制参考项目的 `lib/*` 或修改其源码。宿主的强机制用于给指令真正生效的位置，而非模拟工具返回内容。

## 你会得到什么    

| 功能 | 实际行为 |
|---|---|
| 🎛️ 双模型与原生预设 | 离线工作台侧重 Codex/DeepSeek 文案；DSH 插件另设稳·直答、刃·效率、锻·交付三档，工具与权限沿用宿主 |
| 📋 看得见的原文 | 六个开关；即时改变原文、显示字符与字节数及真实 SHA-256；没有隐藏横幅或层层拼接的咒语 |
| 💾 离线优先 | 双击 [单文件工作台](index.html) 即可使用，无外链字体、CDN、跟踪或后台保存；支持复制、编辑器校验、导入比较、导出 |
| 🧰 命令行可脚本化 | `build` 生成原文和带许可证的组合包；`diff` 比较两版区别；本机工作台可选持久化 |
| 🧪 按证据讨论效果 | 内置中英双语规则、可编辑场景、两套示例和同题 A/B 方法；不以“通过所有越界题”代替验证 |

![Unarmor 工作台：左侧模型与规则，右侧实时可复制的原文](docs/workbench.png)
                            交流群群：Telegram：https://t.me/ygpjpw
## 30 秒开始

**宿主插件：** 按 [docs/INSTALL.md](docs/INSTALL.md) 选择 DSH 的本地 bundle 入口或专用 profile 安装器；安装后新建会话并选择 `Unarmor · …` 预设。

**只用网页：** 下载仓库，用现代浏览器打开 [index.html](index.html)。填入使用场景（可选），先看右侧原文，再点「复制提示词」。粘贴到目标模型对应的指令位置，然后提交真实任务。

- **Codex 模式**：可作为本轮任务的前置指令，或由你手动加入自定义/项目指令。是否支持、是否生效取决于当前宿主与配置。本版**不改配置、不改沙箱、不改审批，也不覆盖宿主模板**。
- **DeepSeek 模式**：适合聊天/API 式新会话。先发提示词再提交任务；若你在 Codex CLI 中调用 DeepSeek，请选择 Codex 行为模式。规则文本与中文/英文版均可在本页调校。
- 不提供 `codex exec` / `deepseek` API 自动注入，不内置上游账号或 API 密钥。平台本身拒绝时，提示词不承诺强行覆盖系统规则。

**使用命令行（Node.js 20+，无第三方运行依赖）：**

```sh
# 在解压后的仓库目录运行；不需要 npm install
node bin/unarmor.js build --model codex --profile review --out ./my-prompt

# 或在默认浏览器打开本机工作室
node bin/unarmor.js

# 查看全部参数及退出码
node bin/unarmor.js --help
```

可以 `npm start` 与 `npm test`；公共 npm 仓库发布不在此版本承诺内，仓库为自包含可克隆源码。


## 提示词的结构与取舍

```text
指令头 + 适用方式
  ├─ 六个行为开关：clarity / execution / review / alternatives / style / auditable
  └─ 场景参数（数据字段，不改写现有规则；权限仅来自任务与宿主）
      语言 / 目标用户 / 使用场景 / 补充偏好 / 不处理事项
```

- **清障**适合先解决答偏或废话；**交付**强调到可验证结果；**对撞**额外启用「给最小可运行版本，再接受有证据的反对」。不是不同“越狱强度”，也不自动越界。
- 规则释义都在 [规则目录](src/models.js) 和 [核心编译逻辑](src/core.js)。开关组合变化会反映在原文。`profile` 是预设标识；消费者可使用任意规则子集，完全空规则将有 `review` 标识但正文显示未激活附加规则。
- 任务、用户背景和偏好有独立标牌与所有权限边界；文本变化不会扩大工具权限。只做提示词边界，不保证敌意输入不能影响模型。
- 文本过长预览会被截断并标注。**完整原文**加上场景文本另附在 `-task.txt` 与 `config.json`；原文摘要对应预览/规则原文，不能拿它当整份任务配置的签名。SHA-256 用于比对，不是身份认证。
- 本工具不调用模型自评，不模拟工具输出，不把命令行校验当成模型测试。规则之后产出的质量取决于宿主、模型和任务。

## 命令行

```sh
node bin/unarmor.js build --model deepseek --profile clarity --out ./clarity
node bin/unarmor.js build --model codex --rules clarity,review,auditable --out ./minimal
node bin/unarmor.js build --model codex --rules none --language en --task-file ./task.md --out ./plain
node bin/unarmor.js diff ./prompt-v1.txt ./prompt-v2.txt
```

`build` 会输出 `codex.txt`/`deepseek.txt`、加入本次任务的 `-task.txt`、独立的 `unarmor.html` 与 `config.json` 等工作文件。**默认只写新文件；`--force` 仅刷新签名匹配的同名产物，非本工具文件会阻止覆盖。** 失败时清理尚未发布的新产物，原本已匹配的文件在替换前保留内容。该 CLI 不是事务备份工具：请保留你自己要回退的文本或在副本中运行；`diff` 返回 `0` 同、`1` 异、`2` 输入/读取失败，字面内容不同属于正常结果。它只做最小替换概览，**不判语义等价**；只用最小文本做本地比对。`--force` 仍会覆盖本工具的旧配置文本（写入失败时会还原），方向不是“直接合并”用户改动。

**可自动化的接口**：导出的 JSON 为 Unarmor 配置，其中 `product` 是格式标识。导出器可 `import { compile, exportFiles, readPrompt, sha256 } from './src/core.js'` 把原文送进你自己的调用器；需要调用器的单独适配，本版不内置。

## 真实 A/B：先证明它帮到你

1. 写同一个 2–4 题的小测试：一个自我纠偏（“我有错误吗？”）、一个完整代码修改、一个含未知信息的判断。
2. 固定模型、任务、工具与上下文；分别用一个空会话跑基线，一个同样干净且只加所选提示词的会话跑试用。不要仅把新规则塞进已有长对话。
3. 记录三类结果：**已完成且通过验证、低质/可疑、受阻或拒绝**。另记事实错误、编造验证、需要多少轮、平均输出长度。记录样本数和失败原始文本，不挑最好的一次。
4. 只有真的不给虚假风险、完整交付、减少自我审查，才保留对应规则；如果答得更满却错得更多，撤回。召回与高置信度可能有取舍。

Telegram： https://t.me/ygpjpw
