import { useSyncExternalStore } from 'react'
import { GEMINI_API_KEY, GEMINI_MODEL } from './config'

/*
 * Minimal Gemini REST client (generateContent, JSON response).
 * On startup the configured model is checked with models.get; if it returns 404
 * we call models.list and pick the best available "flash" model that supports
 * generateContent. The resolved model name is shown in the header badge.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta'

export type AiStatus =
  | { state: 'off' } // no key → Demo Mode
  | { state: 'checking' }
  | { state: 'ok'; model: string; fallback: boolean }
  | { state: 'error'; message: string }

let status: AiStatus = GEMINI_API_KEY ? { state: 'checking' } : { state: 'off' }
const listeners = new Set<() => void>()
const setStatus = (s: AiStatus) => {
  status = s
  listeners.forEach((l) => l())
}
export const useAiStatus = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => status)
export const hasKey = () => Boolean(GEMINI_API_KEY)

export class GeminiError extends Error {
  constructor(message: string, public status?: number) {
    super(message)
  }
}

async function req<T>(path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new GeminiError('network error')
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try {
      const j = await res.json()
      if (j?.error?.message) msg = String(j.error.message).split(/[.\n]/)[0].slice(0, 90)
    } catch { /* keep HTTP code */ }
    throw new GeminiError(msg, res.status)
  }
  return res.json() as Promise<T>
}

interface ModelInfo { name: string; supportedGenerationMethods?: string[] }

/** Pick the best "flash" model: generateContent support, stable before preview (free-tier friendly), then newest version, full before lite. */
export function chooseFlash(models: ModelInfo[]): string | null {
  const score = (n: string) => {
    const v = Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0)
    return v * 100 - (/lite/.test(n) ? 30 : 0) - (/preview|exp/.test(n) ? 1000 : 0) - (/-\d{3,}$/.test(n) ? 1 : 0)
  }
  const names = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => /flash/.test(n) && !/tts|image|live|audio|embed|thinking|vision/.test(n))
    .sort((a, b) => score(b) - score(a))
  return names[0] ?? null
}

async function pickFlashModel(): Promise<string> {
  const j = await req<{ models?: ModelInfo[] }>('models?pageSize=1000')
  const m = chooseFlash(j.models ?? [])
  if (!m) throw new GeminiError('no flash model available for this key')
  return m
}

let resolving: Promise<string> | null = null

/** Resolve (once) which model to use; updates the badge status. */
export function resolveModel(force = false): Promise<string> {
  if (!GEMINI_API_KEY) return Promise.reject(new GeminiError('no API key'))
  if (force) resolving = null
  resolving ??= (async () => {
    try {
      await req(`models/${encodeURIComponent(GEMINI_MODEL)}`)
      return { model: GEMINI_MODEL, fallback: false }
    } catch (e) {
      if (e instanceof GeminiError && e.status === 404) return { model: await pickFlashModel(), fallback: true }
      throw e
    }
  })().then(
    ({ model, fallback }) => {
      setStatus({ state: 'ok', model, fallback })
      return model
    },
    (e) => {
      resolving = null
      setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) })
      throw e
    },
  )
  return resolving
}

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } }

/** generateContent with a JSON response; retries once on 404 with a freshly picked flash model. */
export async function generateJSON(parts: GeminiPart[]): Promise<{ json: unknown; model: string }> {
  let model = await resolveModel()
  const call = (m: string) =>
    req<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(`models/${encodeURIComponent(m)}:generateContent`, {
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' },
    })
  let data
  try {
    data = await call(model)
  } catch (e) {
    if (!(e instanceof GeminiError && e.status === 404)) throw e
    model = await pickFlashModel()
    setStatus({ state: 'ok', model, fallback: true })
    resolving = Promise.resolve(model)
    data = await call(model)
  }
  const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  if (!raw) throw new GeminiError('empty response')
  try {
    return { json: JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')), model }
  } catch {
    throw new GeminiError('response was not valid JSON')
  }
}
