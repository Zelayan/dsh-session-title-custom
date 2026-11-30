# 标题生成（dsh bundle 插件）

用**自定义提示词**生成 DeepSeek Harness 会话标题的 Host + Client bundle 插件。复用官方
`@deepseek-ai/dsh-session-title-llm` 执行器，保留路由、输入上限、输出上限、超时与请求记录，
只替换系统提示词与解析策略。

## 安装

通过 npm 安装（插件名即 npm 包名）：

```bash
dsh plugin --profile <profile> add dsh-session-title-custom
```

或从 GitHub 安装：

```bash
dsh plugin --profile <profile> add github:Zelayan/dsh-session-title-custom
```

本地目录安装（开发/调试）：

在 dsh 的插件页用「添加插件 → 本地目录」选择本目录，或由 agent 用 `plugin_manager`
`install_bundle` 安装。

> 本地目录安装是 **link 方式**，pnpm 不会自动安装本目录的依赖，所以移动/克隆本目录后要先在
> 本目录执行 `pnpm install`（本插件依赖 `@deepseek-ai/dsh-session-title` 与
> `@deepseek-ai/dsh-session-title-llm`，版本需与 DSH 一致）。

插件会通过 `cordis.patch.yml`：

1. 禁用内置的 `session-title-llm`（首条消息标题 provider）；
2. 如果启用了实验性的「随对话更新的标题」bundle，也禁用它的
   `optional-session-title-all-prompts`；
3. 插入 `session-title-custom`，注册本插件自己的 provider。

> `ctx.sessionTitle` 同一时间只允许一个 provider，所以不要同时启用其他标题 provider。

## 配置（插件页 / 设置页）

插件启用后有两种入口，编辑的是同一份配置：

- **插件页**：**插件 → 已安装 → 标题生成**，在 `session-title-custom` 行点 **配置**；
- **设置页**：**设置 → 标题生成**（左侧设置导航里的独立分区）。

在表单里编辑 `systemPrompt`、生成时机、provider/model 与请求上限，保存后即时生效，不需要手改
`cordis.patch.yml`。Provider / Model 会从当前部署的模型目录下拉选择（取不到目录时退回文本输入）；
模型下拉带搜索框，模型很多时可以直接输入关键词过滤。

也可以直接编辑 `cordis.patch.yml` 的 `config`（字段相同）。`systemPrompt` 必填，其余有默认值；`provider` 与
`model` 必须同时留空或同时填写。

| 字段 | 必填 | 默认 | 说明 |
|---|---|---|---|
| `systemPrompt` | 是 | — | 标题生成的系统提示词，自由填写 |
| `automatic` | 否 | `all-prompts` | `first-prompt`（首条消息一次）或 `all-prompts`（每条用户消息更新） |
| `maxInputBytes` | 否 | `4096` | 标题请求输入字节上限 |
| `maxOutputTokens` | 否 | `4096` | 标题请求输出 token 上限（推理模型会占用一部分） |
| `timeoutMs` | 否 | `60000` | 端到端超时 |
| `provider` / `model` | 否 | 跟随主会话路由 | 标题模型路由，必须同时给出。例如 `magpie` / `remote-magpie/auto/glm-5.3-flash` |

修改配置后重启 dsh（或等待插件页提示的 HMR 生效）。

## 说明

- 标题请求是独立的辅助 LLM 调用，不进入主对话上下文，也不影响主对话模型。
- 用户手动重命名会 pin 标题，自动生成不会覆盖 pinned 标题。
- 标题内容最终由 `dsh-session-title` 服务做清洗与字节上限截断。

## License

[MIT](LICENSE)
