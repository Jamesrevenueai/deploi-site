/**
 * Model providers behind the gateway. The gateway is the only caller: nothing else in the app may talk to
 * a model provider (tests/platform/ai-gateway.test.ts checks the source tree for that).
 *
 *  - http: one JSON POST to AI_ENDPOINT through the outbound boundary (purpose `ai`). The request carries the
 *    model id, the system text, one user message and the output cap; the reply is read from the common
 *    response shapes (content[].text or choices[0].message.content; usage.input_tokens/output_tokens or
 *    prompt_tokens/completion_tokens). Any other shape is a provider error.
 *  - anthropic: the Anthropic Messages API through the official SDK (@anthropic-ai/sdk), to api.anthropic.com only.
 *    Thinking is adaptive (always on for the current models); effort is `low` for routine work and `medium` for
 *    complex work. A refusal (stop_reason "refusal") is a provider error: nothing it returns is used.
 *  - fake: a function the tests install (setFakeProvider). Refused outside tests (aiConfigProblems).
 */
import Anthropic from '@anthropic-ai/sdk'
import { assertApprovedHost } from '../net/outbound'
import { aiConfig } from './config'

export type ProviderRequest = { model: string; system: string; input: string; maxOutputTokens: number; tier?: 'routine' | 'complex' }
export type ProviderReply = { text: string; inputTokens: number | null; outputTokens: number | null }
export type Provider = (req: ProviderRequest) => Promise<ProviderReply>

export class ProviderError extends Error { constructor(message: string, public status = 0) { super(message); this.name = 'ProviderError' } }

let fake: Provider | null = null
/** Tests only: the provider used while AI_PROVIDER=fake. */
export function setFakeProvider(p: Provider | null) { fake = p }

const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)

export function parseReply(j: Record<string, unknown>): ProviderReply {
  const content = j.content
  let text: string | null = null
  if (Array.isArray(content)) text = content.map(c => (c && typeof c === 'object' && typeof (c as { text?: unknown }).text === 'string' ? (c as { text: string }).text : '')).join('')
  const choices = j.choices as { message?: { content?: unknown } }[] | undefined
  if (text === null && Array.isArray(choices) && typeof choices[0]?.message?.content === 'string') text = choices[0].message.content as string
  if (text === null) throw new ProviderError('the model provider replied in an unexpected shape')
  const u = (j.usage ?? {}) as Record<string, unknown>
  return { text, inputTokens: int(u.input_tokens) ?? int(u.prompt_tokens), outputTokens: int(u.output_tokens) ?? int(u.completion_tokens) }
}

const httpProvider: Provider = async req => {
  const url = aiConfig.endpoint
  assertApprovedHost(url, 'ai')
  const key = aiConfig.apiKey
  if (!key) throw new ProviderError('the model provider key is not configured')
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json', ...aiConfig.extraHeaders }
  if (aiConfig.authHeader === 'authorization') headers.authorization = `Bearer ${key}`
  else headers[aiConfig.authHeader] = key
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), aiConfig.timeoutMs)
  try {
    const res = await fetch(url, { method: 'POST', headers, signal: ctl.signal, redirect: 'error',
      body: JSON.stringify({ model: req.model, max_tokens: req.maxOutputTokens, system: req.system, messages: [{ role: 'user', content: req.input }] }) })
    let j: Record<string, unknown> = {}
    try { j = await res.json() as Record<string, unknown> } catch { j = {} }
    if (!res.ok) throw new ProviderError(`the model provider answered ${res.status}`, res.status)
    return parseReply(j)
  } catch (e) {
    if (e instanceof ProviderError) throw e
    throw new ProviderError((e as Error).name === 'AbortError' ? 'the model provider timed out' : 'the model provider could not be reached')
  } finally { clearTimeout(timer) }
}

export const ANTHROPIC_API_URL = 'https://api.anthropic.com'
type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>
let anthropicFetch: FetchLike | null = null
/** Tests only: answer the Anthropic SDK's HTTP requests without the network. */
export function setAnthropicFetch(f: FetchLike | null) { anthropicFetch = f }

const anthropicProvider: Provider = async req => {
  assertApprovedHost(`${ANTHROPIC_API_URL}/v1/messages`, 'ai')
  const key = aiConfig.anthropicApiKey
  if (!key) throw new ProviderError('the Anthropic key is not configured')
  const client = new Anthropic({ apiKey: key, baseURL: ANTHROPIC_API_URL, timeout: aiConfig.timeoutMs, maxRetries: 1, ...(anthropicFetch ? { fetch: anthropicFetch } : {}) })
  try {
    const res = await client.messages.create({
      model: req.model,
      max_tokens: req.maxOutputTokens,
      system: req.system,
      thinking: { type: 'adaptive' },
      output_config: { effort: req.tier === 'complex' ? 'medium' : 'low' },
      messages: [{ role: 'user', content: req.input }],
    })
    if (res.stop_reason === 'refusal') throw new ProviderError('the model declined this request')
    const text = res.content.map(b => (b.type === 'text' ? b.text : '')).join('')
    const u = res.usage
    const inputTokens = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
    return { text, inputTokens, outputTokens: u.output_tokens ?? null }
  } catch (e) {
    if (e instanceof ProviderError) throw e
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new ProviderError('the model provider timed out')
    if (e instanceof Anthropic.APIError) throw new ProviderError(`the model provider answered ${e.status ?? 0}`, e.status ?? 0)
    throw new ProviderError('the model provider could not be reached')
  }
}

export function currentProvider(): Provider | null {
  const mode = aiConfig.provider
  if (mode === 'anthropic') return anthropicProvider
  if (mode === 'http') return httpProvider
  if (mode === 'fake') return fake
  return null
}
