import type { DocumentContent } from '../../../lib/documents'

/**
 * 전자책 저장 창에서 적은 날짜 · 룰 — 그 로그 문서에 기억해 두고 다음에 채운다 (2026-12-14).
 * 제목은 문서 제목을, 표지 그림은 크기 때문에 저장하지 않는다.
 */
export interface EpubInfo {
  date?: string
  rule?: string
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function readEpubInfo(raw: unknown): EpubInfo | undefined {
  if (!isObject(raw)) return undefined
  const out: EpubInfo = {}
  if (typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)) out.date = raw.date
  if (typeof raw.rule === 'string') out.rule = raw.rule.slice(0, 200)
  return out
}

/** 로그 저장 값(Roll20 · 코코포리아 공통)의 epub 칸만 바꾼다 */
export const setEpubInfo =
  (info: EpubInfo) =>
  (stored: DocumentContent): DocumentContent => {
    const raw = isObject(stored) ? stored : {}
    const epub: Record<string, string> = {}
    if (info.date) epub.date = info.date
    if (info.rule) epub.rule = info.rule
    return { ...raw, epub } as DocumentContent
  }

/** 이 기기 시간대의 오늘 (YYYY-MM-DD) */
export function todayLocal(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}
