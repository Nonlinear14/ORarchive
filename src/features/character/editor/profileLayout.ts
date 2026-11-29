import { useLayoutEffect, type CSSProperties, type RefObject } from 'react'
import { profileAccent, type CharacterProfile } from '../model'

/**
 * 인적사항 `항목명 | 내용` 줄 (2026-11-29): 패널 안 모든 항목명 칸을 가장 긴 항목명 폭에 맞춰 `|` 위치를 맞춘다.
 * 항목명 칸마다 숨은 `.cp-lab-measure` 글자를 두고, 그 폭의 최댓값을 패널의 --label-w 로 넣는다.
 * extra: 편집 화면의 칸 이름 입력란 안쪽 여백 · 테두리
 */
export function useLabelWidth(ref: RefObject<HTMLElement | null>, key: string, extra = 0) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const widths = [...el.querySelectorAll<HTMLElement>('.cp-lab-measure')].map((m) => m.getBoundingClientRect().width)
    const max = Math.ceil(Math.max(0, ...widths))
    if (max > 0) el.style.setProperty('--label-w', `${max + extra}px`)
    else el.style.removeProperty('--label-w')
  }, [ref, key, extra])
}

/** 테마색 꾸밈 (항목명 · 구분선 · 한마디 선 · 한마디 바탕) — 라이트 · 다크 값을 함께 넣고 CSS 가 고른다 */
export function accentStyle(profile: CharacterProfile): CSSProperties {
  const a = profileAccent(profile)
  return {
    '--cp-accent-l': a.light,
    '--cp-accent-d': a.dark,
    '--cp-quote-l': a.quoteLight,
    '--cp-quote-d': a.quoteDark,
  } as CSSProperties
}

/** 항목명 폭을 다시 잴 때 (항목명 · 칸 수가 바뀌면) */
export function labelKey(profile: CharacterProfile): string {
  return profile.fields.map((f) => `${f.id}:${f.label}`).join('|')
}
