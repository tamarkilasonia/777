/**
 * The only place that reads environment variables.
 * Local demo only: VITE_ vars are bundled into the client — never deploy with a real key.
 */
export const GEMINI_API_KEY = ((import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ?? '').trim()
export const GEMINI_MODEL = ((import.meta.env.VITE_GEMINI_MODEL as string | undefined) ?? '').trim() || 'gemini-3.5-flash'
