import { useEffect, useState } from 'react'

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

export function loadArray<T>(key: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** useState persisted to localStorage. */
export function usePersisted<T>(key: string, init: () => T) {
  const [v, setV] = useState<T>(init)
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(v, (_k, x) => (typeof x === 'number' && !Number.isFinite(x) ? null : x)))
  }, [key, v])
  return [v, setV] as const
}
