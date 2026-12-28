import { successResponse, errorResponse } from '../utils/apiResponse.js'

const MAX_CACHE = 5000
const cache = new Map()

const HAS_LATIN = /[A-Za-z]/
const HAS_DEVANAGARI = /[\u0900-\u097F]/

const setCache = (key, value) => {
  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, value)
}

export const needsTranslation = (text, target) => {
  const s = String(text || '').trim()
  if (!s || s.length > 500) return false
  if (target === 'hi') return HAS_LATIN.test(s)
  if (target === 'en') return HAS_DEVANAGARI.test(s)
  return false
}

const translateSingle = async (text, target) => {
  const key = `${target}:${text}`
  if (cache.has(key)) return cache.get(key)

  if (!needsTranslation(text, target)) {
    setCache(key, text)
    return text
  }

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      target
    )}&dt=t&q=${encodeURIComponent(text)}`
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5000)
    const res = await globalThis.fetch(url, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return text
    const json = await res.json()
    if (Array.isArray(json?.[0])) {
      const translated = json[0]
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim()
      if (translated) {
        setCache(key, translated)
        return translated
      }
    }
  } catch {
    // Keep original text on transient translation failure
  }
  return text
}

export const translateBatch = async (req, res) => {
  try {
    const { texts, target = 'hi' } = req.body || {}
    if (target !== 'hi' && target !== 'en') {
      return errorResponse(res, 'target must be "hi" or "en"', 400)
    }
    if (!Array.isArray(texts)) {
      return errorResponse(res, 'texts array is required', 400)
    }

    const unique = [
      ...new Set(
        texts
          .filter((t) => typeof t === 'string')
          .map((t) => t.trim())
          .filter(Boolean)
      ),
    ].slice(0, 60)

    const entries = await Promise.all(
      unique.map(async (item) => [item, await translateSingle(item, target)])
    )

    return successResponse(res, 'Translated successfully', {
      target,
      translations: Object.fromEntries(entries),
    })
  } catch (error) {
    return errorResponse(res, error.message, 500)
  }
}
