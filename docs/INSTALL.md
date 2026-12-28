# 在 DSH 中安装与恢复

## 当前实测范围

真实验证环境：DeepSeek Harness **0.3.0-rc.3**、Electron 内运行的桌面 bundle；在独立的 `unarmor` profile 中启动官方宿主，读取装配层次和真实渲染值。用的是本机已安装的 DSH 依赖作为锚；正式下载包不携带 DeepSeek 源码或用户凭据。不是本机全局安装，也没有切换到 Codex/DeepSeek 云端模型的账号或 API Key。

请选择新的**专用** profile 名（以下 `unarmor`）；卸载只撤销 Unarmor 的预设与依赖声明，不改你的历史对话、桌面工作区、原始模型与审批策略。操作前备份整个目标 profile，不在运行中的profile直接改文件。

## 方式一：交给 DSH 的插件管理器

解压发布 ZIP，在 DSH 插件页中选择从目录 `unarmor/` 添加（或按宿主的插件管理器说明使用其 `plugin_manager install_bundle` 本地目录入口）。它是真正 Cordis bundle：`package.json` 声明 patch，`cordis.patch.yml` 注入 `dsh-unarmor`，三条 `@deepseek-ai/dsh-agent-preset` 声明追加到预设列表。管理器保存安装记录。启用后的真实效果在新会话/重新启动后检查。

若 DSH 解析不出来自发布包依赖的 Node 导入，请用下面的对照安装器在专用隔离 profile 内测试。0.3.0-rc.3 的链接依赖布局也在测试中核对过；未测试的版本不要默认认为可替换安装。

## 方式二：隔离 profile 与可回退文件安装

在终端准备独立 profile：写入 `package.json` 并安装与你实际 DSH **同版本**的 `@deepseek-ai/dsh-base`、`@deepseek-ai/dsh-web-app`、`@deepseek-ai/dsh-agent-preset` 与 `yaml` 等宿主依赖；列出 `dsh.profile.bundles` 为这两个官方 bundle。具体命令和包镜像取决于你的 DSH 发行包装，不能把一个空文件夹称为已安装 profile。下面的 `--managed-root` 指向隔离 profile 根；安装器 **不会自动搬迁或重写** 未指定桌面 profile。

```sh
# 仅需要解压后的 unarmor 目录、Node 20+ 与已有 DSH pnpm；先打印安装计划。
export UNARMOR_PNPM=/绝对路径/DSH提供的/pnpm.mjs
export UNARMOR_HOST_NODE_MODULES=/绝对路径/DSH/node_modules
node unarmor/scripts/install.mjs --managed-root /我的测试/unarmor-profile --profile unarmor

# 核实候选包与预设后，在专用 profile 提交安装。
node unarmor/scripts/install.mjs --managed-root /我的测试/unarmor-profile --profile unarmor --commit

# 切换已有默认模式：保留三档，排除旧 Cortex 行，不改变原生 standard 预设。
node unarmor/scripts/install.mjs --managed-root /我的测试/unarmor-profile --profile unarmor --want sharp --commit

# 备份列表；回滚前确保 Unarmor 本体已停止，并再次核对恢复点。
node unarmor/scripts/install.mjs --managed-root /我的测试/unarmor-profile --profile unarmor --list-backups
node unarmor/scripts/install.mjs --managed-root /我的测试/unarmor-profile --profile unarmor --restore
```

Windows 把 `export` 替换为 PowerShell `$env:...='...'`。`install.mjs` 默认 `steady`，`--mode sharp` 指定初始配置，`--want` 显式切已有默认。**实际切换**：在当前 DSH 预设列表对新会话选择 `unarmor-sharp` 或 `unarmor-forge`，也可在锁定之前通过原生 `agentPresets.select()` 选择；不硬改正在运行的助手会话，也不在每回合私造工具返回。

`--commit` 记录本次 patch 文本的十六进制 SHA-256（仅误改检测，不是数字签名）、备份位置和包指纹。回滚前若发现其它工具已更改预设文件，会拒绝覆盖。回滚恢复预设文本、Unarmor 的依赖声明/列表与修改过的 home 配置，并以已保存的包管理器版本安装；其它卸载插件可能需重装。重启宿主后，将恢复的原预设和工具列表以实际 boot 为准。**主同步路径需要依赖可在本机缓存/你选定镜像取得；离线缓存不足时明确返回非零退出，不宣称成功。** 第一版不打包系统安装 exe，也不接管整个 DSH 升级流程。

## 你要如何核对它确实生效

1. 在宿主预设列表看到 `Unarmor · 稳 · 直答`、`Unarmor · 刃 · 效率`、`Unarmor · 锻 · 交付`，且没有 broken 项。
2. 选一个预设新建会话；发送一条实际任务，并观察宿主解析的预设与工具调用。仅看到名称不算完整任务成功证明。
3. 改选另一个预设，原有 `standard` 等仍能选。卸载/停用 Unarmor 后，作用域中的 `unarmor:cortex-pass` 应消失。在宿主里可查看 SystemPrompt 作用域或读取请求日志来检查；不要把日志停留在旧会话。

## 状态与边界

源码验证覆盖三档内容、原生工具继承、作用域可见性、切换和清理，以及文件备份回退。未完成真实模型响应实验或跨版本兼容炸测，因此 README 不宣称相对其它插件的拒答率、速度或“绝对更强”。“破甲”讲行为与交付质量；工具权限、平台规则、外部内容不可信边界照旧存在。原项目许可证仅作研究参考，本实现自有 MIT。
