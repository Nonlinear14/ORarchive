import { useEffect, useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react'
import { profileAccent, type CharacterProfile } from '../model'

/**
 * 인적사항 `항목명 | 내용` 줄 (2026-11-29): 칸 수가 같은 줄끼리 모든 칸의 항목명 폭을 같게 해 `|` 위치를 맞춘다
 * (예: 3칸 · 3칸 · 2칸 · 3칸이면 1 · 2 · 4번째 줄의 모든 칸이 같은 폭, 2칸 줄은 2칸 줄끼리).
 * 칸마다 data-group="칸 수" 를 두고, 무리별로 가장 긴 항목명(숨은 .cp-lab-measure) 폭을 그 칸들의 --label-w 로 넣는다.
 * extra: 편집 화면의 칸 이름 입력란 안쪽 여백 · 테두리
 */
export function useLabelWidth(ref: RefObject<HTMLElement | null>, key: string, extra = 0) {
  // 휴대폰(750px 이하)은 모든 칸이 한 줄에 하나씩이라 패널 전체를 한 무리로 맞춘다
  const narrow = useNarrow()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const cells = [...el.querySelectorAll<HTMLElement>('.cp-cell[data-group]')]
    const groupOf = (cell: HTMLElement) => (narrow ? 'all' : cell.dataset.group!)
    const widths = new Map<string, number>()
    for (const cell of cells) {
      const w = cell.querySelector<HTMLElement>('.cp-lab-measure')?.getBoundingClientRect().width ?? 0
      widths.set(groupOf(cell), Math.max(widths.get(groupOf(cell)) ?? 0, w))
    }
    for (const cell of cells) {
      const max = Math.ceil(widths.get(groupOf(cell)) ?? 0)
      if (max > 0) cell.style.setProperty('--label-w', `${max + extra}px`)
      else cell.style.removeProperty('--label-w')
    }
  }, [ref, key, extra, narrow])
}

const NARROW = '(max-width: 750px)'

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(NARROW)
    const on = () => setNarrow(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return narrow
}

/** 칸 무리: 칸 수가 같은 줄의 모든 칸 (2026-11-29 — 열 번호와 상관없이 그 줄들의 모든 칸이 같은 항목명 폭) */
export function cellGroup(row: unknown[]): string {
  return `${row.length}`
}

/**
 * 테마색 꾸밈 (항목명 · 구분선 · 한마디 선 · 한마디 바탕 · 저널 · 표정 테두리, 2026-12-11 고른 색 1~5) —
 * 라이트 · 다크 값을 함께 넣고 CSS 가 고른다. 인적사항 전체(.cp-layout)에 건다
 */
export function accentStyle(profile: CharacterProfile): CSSProperties {
  const a = profileAccent(profile)
  return {
    '--cp-accent-l': a.light,
    '--cp-accent-d': a.dark,
    '--cp-quote-l': a.quoteLight,
    '--cp-quote-d': a.quoteDark,
    ...(a.quoteInk ? { '--cp-quote-ink': a.quoteInk } : {}),
    ...(a.line ? { '--cp-line': a.line } : {}),
    ...(a.frame ? { '--cp-frame': a.frame } : {}),
  } as CSSProperties
}

/** 큰 이름 색 (고른 색 2, 2026-12-11) — 고르지 않았으면 사이트 기본 글자색 */
export function nameStyle(profile: CharacterProfile): CSSProperties | undefined {
  const a = profileAccent(profile)
  if (!a.nameLight || !a.nameDark) return undefined
  return { '--cp-name-l': a.nameLight, '--cp-name-d': a.nameDark } as CSSProperties
}

/** 항목명 폭을 다시 잴 때 (항목명 · 칸 수가 바뀌면) */
export function labelKey(profile: CharacterProfile): string {
  return `${profile.fields.map((f) => `${f.id}:${f.label}`).join('|')}#${profile.rows.map((r) => r.join(',')).join('/')}`
}
