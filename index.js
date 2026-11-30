/**
 * @file 自定义提示词的会话标题 provider
 * @description 注册到 ctx.sessionTitle 的 Host 插件：把用户消息交给标题模型，
 *              使用本插件配置的 systemPrompt 生成标题，复用官方
 *              @deepseek-ai/dsh-session-title-llm 的路由与执行控制。
 *
 *              Config 中的可编辑字段都是 .volatile()：插件页的配置表单保存后
 *              即时生效，不需要重启；字段通过 .get() 在本文件内读取。
 */

import z from '@deepseek-ai/schemastery'
import { normalizeSessionTitle, SessionTitleProviderId } from '@deepseek-ai/dsh-session-title'
import { executeSessionTitleLlm, resolveSessionTitleLlmConfig } from '@deepseek-ai/dsh-session-title-llm'

/** 插件名（同时作为 title provider id）。 */
export const name = 'session-title-custom'

/** 需要的 Host 服务。 */
export const inject = ['sessionTitle', 'llm', 'sessions']

/** Loader 配置 schema：全部字段都允许在插件页的配置表单里修改。 */
export const Config = z.object({
  systemPrompt: z.string().required().volatile(),
  automatic: z.union(['first-prompt', 'all-prompts']).default('all-prompts').volatile(),
  provider: z.string().default('').volatile(),
  model: z.string().default('').volatile(),
  maxInputBytes: z.number().step(1).min(1).default(4096).volatile(),
  maxOutputTokens: z.number().step(1).min(1).default(4096).volatile(),
  timeoutMs: z.number().step(1).min(1000).default(60000).volatile(),
})

/**
 * 读取一个配置字段：volatile 字段用 .get()，普通字段直接取值。
 *
 * @param {Record<string, unknown> | undefined} config - Loader 行配置。
 * @param {string} key - 字段名。
 * @param {unknown} fallback - 缺失时的默认值。
 * @returns {unknown} 当前值。
 */
function readValue(config, key, fallback) {
  const field = config?.[key]
  if (field !== undefined && typeof field.get === 'function') return field.get()
  return field ?? fallback
}

/**
 * 从当前配置快照解析执行参数。
 *
 * @param {Record<string, unknown> | undefined} config - Loader 行配置。
 * @returns {{
 *   systemPrompt: string,
 *   automatic: 'first-prompt' | 'all-prompts',
 *   maxInputBytes: number,
 *   maxOutputTokens: number,
 *   timeoutMs: number,
 *   provider?: string,
 *   model?: string,
 * }} 已校验的配置。
 */
function readConfig(config) {
  const systemPrompt = String(readValue(config, 'systemPrompt', '')).trim()
  if (systemPrompt.length === 0) {
    throw new Error('session-title-custom: systemPrompt must be a non-empty string')
  }
  const automatic = readValue(config, 'automatic', 'all-prompts')
  if (automatic !== 'first-prompt' && automatic !== 'all-prompts') {
    throw new Error('session-title-custom: automatic must be "first-prompt" or "all-prompts"')
  }
  const provider = String(readValue(config, 'provider', '')).trim()
  const model = String(readValue(config, 'model', '')).trim()
  const execution = resolveSessionTitleLlmConfig({
    maxInputBytes: Number(readValue(config, 'maxInputBytes', 4096)),
    maxOutputTokens: Number(readValue(config, 'maxOutputTokens', 4096)),
    timeoutMs: Number(readValue(config, 'timeoutMs', 60000)),
    ...(provider === '' ? {} : { provider }),
    ...(model === '' ? {} : { model }),
  })
  return { ...execution, systemPrompt, automatic }
}

/**
 * 把消息与当前标题封装成给标题模型的输入。
 *
 * @param {{ messages: readonly { seq: number, text: string }[], currentTitle?: { title: string } }} request
 *   sessionTitle 服务传入的请求快照。
 * @returns {string} 模型输入文本。
 */
function frameMessages(request) {
  if (request.currentTitle?.title !== undefined) {
    return `会话当前标题（JSON）：\n${JSON.stringify({
      currentTitle: request.currentTitle.title,
      messages: request.messages,
    })}`
  }
  return `会话消息（JSON 数组）：\n${JSON.stringify(request.messages)}`
}

/** 整行被 * / ** / *** 强调包裹时的匹配。 */
const EMPHASIS_WRAPPER = /^(?<marker>\*{1,3})(?<inner>\S(?:.*\S)?)\k<marker>$/u

/**
 * 从模型文本里取出第一行非空内容，并去掉整行的星号强调。
 *
 * @param {string} text - 模型文本输出。
 * @returns {string} 标题候选。
 */
function titleFromOutput(text) {
  const line = text.split(/\r?\n/u).map(item => item.trim()).find(item => item.length > 0) ?? ''
  const groups = EMPHASIS_WRAPPER.exec(line)?.groups
  const marker = groups?.marker
  const inner = groups?.inner
  return marker === undefined || inner === undefined || inner.includes(marker) ? line : inner
}

/**
 * 从执行结果里解析标题。
 *
 * @param {{ finish: { kind: string }, blocks: readonly { type: string, text?: string }[] }} response
 *   标题执行结果。
 * @returns {string} 规范化后的标题。
 */
function titleFromResponse(response) {
  if (response.finish.kind === 'tool-calls') {
    throw new Error('session-title-custom: title output must contain text only')
  }
  if (response.finish.kind === 'max-tokens') {
    throw new Error('session-title-custom: title output reached maxOutputTokens')
  }
  if (response.blocks.some(block => block.type === 'tool-call')) {
    throw new Error('session-title-custom: title output must contain text only')
  }
  const text = response.blocks
    .filter(block => block.type === 'text')
    .map(block => block.text ?? '')
    .join(' ')
  const title = normalizeSessionTitle(titleFromOutput(text), Number.MAX_SAFE_INTEGER)
  if (title.length === 0) {
    throw new Error('session-title-custom: title model produced no text')
  }
  return title
}

/**
 * 注册自定义标题 provider；配置的 automatic 变化时重新注册以切换生成节奏。
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host 上下文。
 * @param {Record<string, unknown> | undefined} config - Loader 行配置。
 */
export function apply(ctx, config) {
  const titleProvider = SessionTitleProviderId(name)
  let disposeProvider
  let registeredAutomatic

  const registerProvider = () => {
    const live = readConfig(config)
    if (disposeProvider !== undefined && live.automatic === registeredAutomatic) return
    if (disposeProvider !== undefined) {
      const previous = disposeProvider
      disposeProvider = undefined
      void previous()
    }
    registeredAutomatic = live.automatic
    disposeProvider = ctx.sessionTitle.register({
      id: titleProvider,
      automatic: live.automatic,
      async generate(request) {
        const current = readConfig(config)
        const messageSeqs = request.messages.map(message => message.seq)
        const response = await executeSessionTitleLlm(ctx, current, request, titleProvider, {
          system: current.systemPrompt,
          input: frameMessages(request),
          messageSeqs,
          selectReasoningEffort: model => model.reasoning?.efforts?.[0]?.id,
        })
        return { title: titleFromResponse(response), messageSeqs, model: response.model }
      },
    })
  }

  registerProvider()
  ctx.effect(() => ctx.on('loader/volatile-update', () => {
    try {
      registerProvider()
    } catch (error) {
      ctx.logger?.warn?.('session-title-custom: 配置更新后无法重建 provider', error)
    }
  }), 'session-title-custom: config update')
  ctx.effect(() => () => {
    if (disposeProvider !== undefined) void disposeProvider()
    disposeProvider = undefined
  }, 'session-title-custom: provider')
}
