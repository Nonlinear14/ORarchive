/** 목록 페이지 나누기 (2026-11-29): 로그 목록 · 템플릿 목록 */
export const PAGE_SIZE = 12

export type PageItem = number | 'gap'

/** 페이지 수 (항목이 없어도 1) */
export function pageCount(items: number, size = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(items / size))
}

/**
 * 보일 번호들. 5쪽까지는 모두, 그보다 많으면 1 2 ••• 현재 ••• 끝-1 끝.
 * 현재 쪽이 앞뒤 번호와 붙거나 이미 보이면 그쪽 ••• 는 뺀다 (예: 3쪽 → 1 2 3 ••• 9 10).
 */
export function pageItems(current: number, total: number): PageItem[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1)
  const fixed = [1, 2, total - 1, total]
  const shown = [...new Set([...fixed, current])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b)
  const out: PageItem[] = []
  shown.forEach((n, i) => {
    if (i > 0 && n - shown[i - 1] > 1) out.push('gap')
    out.push(n)
  })
  return out
}
