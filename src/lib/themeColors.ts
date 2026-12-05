import type { Json } from './database.types'
import type { Theme } from './theme'

/**
 * 화면 색 바꾸기 (2026-12-05, 계정 설정 > 화면 모드). 라이트 · 다크마다 배경 · 글자 · 포인트 색만 바꾼다
 * (안내 경고 · 중대 경고 · 칩 색은 그대로). 계정(profiles.prefs.colors, 마이그레이션 0006)에 남겨 다른 기기에서도 같은 색.
 * 첫 화면이 깜빡이지 않게 이 기기에도 마지막 값을 적어 두고 시작할 때 먼저 칠한다.
 *
 * 카드 · 사이드바 · 선 · 옅은 글자 같은 중간 색은 고른 배경과 글자 사이에서 기본 색과 같은 비율로 다시 만든다
 * (기본 색을 그대로 두면 지금 화면과 같다). 문서 · 로그 본문 · 시트처럼 출력과 같아야 하는 곳은 토큰을 쓰지 않아 바뀌지 않는다.
 */
export interface ModeColors {
  bg: string
  text: string
  point: string
}
export type ThemeColors = Partial<Record<Theme, Partial<ModeColors>>>

export const COLOR_KEYS = ['bg', 'text', 'point'] as const
export type ColorKey = (typeof COLOR_KEYS)[number]
export const COLOR_LABELS: Record<ColorKey, string> = { bg: '배경색', text: '글자색', point: '포인트색' }

export const DEFAULT_COLORS: Record<Theme, ModeColors> = {
  light: { bg: '#fafafa', text: '#1a1a1a', point: '#0000ff' },
  dark: { bg: '#1a1a1a', text: '#fafafa', point: '#3b82f6' },
}

export const COLORS_STORAGE_KEY = 'folio-colors'
const HEX = /^#[0-9a-f]{6}$/i

/** 배경 → 글자 사이 위치 (기본 색에서 잰 값 — 기본 색이면 tokens.css · theme-dark.css 와 같은 색이 나온다) */
const MIX: Record<Theme, Record<string, number>> = {
  light: {
    surface: -0.0223,
    'surface-2': 0.0446,
    'surface-3': 0.0804,
    'line-soft': 0.0625,
    line: 0.1071,
    'line-strong': 0.1875,
    'text-muted': 0.6384,
    'text-faint': 0.4286,
    'select-bg': -0.0223,
  },
  dark: {
    surface: 0.0402,
    'surface-2': 0.0268,
    'surface-3': 0.0804,
    'line-soft': 0.0714,
    line: 0.1116,
    'line-strong': 0.1875,
    'text-muted': 0.6116,
    'text-faint': 0.4107,
    'select-bg': 0.1116,
  },
}
/** 배경 → 포인트 사이 위치 (옅은 포인트 바탕 · 포인트 테두리) */
const POINT_MIX: Record<Theme, { weak: number; line: number }> = {
  light: { weak: 0.06, line: 0.264 },
  dark: { weak: 0.18, line: 0.645 },
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const toHex = (c: number[]) =>
  '#' +
  c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
const mix = (a: string, b: string, t: number) => {
  const x = rgb(a)
  const y = rgb(b)
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 대비 (1 ~ 21) */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** 포인트 버튼 위 글자: 흰색과 진한 글자 중 더 잘 보이는 쪽 */
export const pointInk = (point: string) => (contrast(point, '#ffffff') >= contrast(point, '#1a1a1a') ? '#ffffff' : '#1a1a1a')

export function resolveMode(theme: Theme, colors: ThemeColors | null | undefined): ModeColors {
  const own = colors?.[theme] ?? {}
  const base = DEFAULT_COLORS[theme]
  return {
    bg: own.bg && HEX.test(own.bg) ? own.bg.toLowerCase() : base.bg,
    text: own.text && HEX.test(own.text) ? own.text.toLowerCase() : base.text,
    point: own.point && HEX.test(own.point) ? own.point.toLowerCase() : base.point,
  }
}

const isDefault = (theme: Theme, c: ModeColors) => COLOR_KEYS.every((k) => c[k] === DEFAULT_COLORS[theme][k])

/** 토큰 값 (기본 색 그대로면 빈 객체 — tokens.css 를 그대로 쓴다) */
export function derivePalette(theme: Theme, c: ModeColors): Record<string, string> {
  if (isDefault(theme, c)) return {}
  const out: Record<string, string> = { '--bg': c.bg, '--text': c.text, '--point': c.point, '--point-ink': pointInk(c.point) }
  for (const [name, t] of Object.entries(MIX[theme])) out[`--${name}`] = mix(c.bg, c.text, t)
  out['--point-weak'] = mix(c.bg, c.point, POINT_MIX[theme].weak)
  out['--point-line'] = mix(c.bg, c.point, POINT_MIX[theme].line)
  return out
}

/** 글자가 잘 안 보일 수 있는 조합 (색은 그대로 적용하고 안내만) */
export function colorWarnings(c: ModeColors): string[] {
  const out: string[] = []
  if (contrast(c.bg, c.text) < 4.5) out.push('배경색과 글자색이 비슷해서 글자가 잘 안 보일 수 있어요.')
  if (contrast(c.point, pointInk(c.point)) < 4.5) out.push('포인트색 버튼 위 글자가 잘 안 보일 수 있어요.')
  else if (contrast(c.point, c.bg) < 1.5) out.push('포인트색이 배경색과 비슷해서 눈에 잘 띄지 않아요.')
  return out
}

/** profiles.prefs 에서 색만 꺼낸다 (모르는 값 · 잘못된 색은 버림) */
export function readColors(prefs: Json | undefined): ThemeColors {
  const colors = prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? prefs.colors : undefined
  if (!colors || typeof colors !== 'object' || Array.isArray(colors)) return {}
  const out: ThemeColors = {}
  for (const theme of ['light', 'dark'] as const) {
    const mode = colors[theme]
    if (!mode || typeof mode !== 'object' || Array.isArray(mode)) continue
    const picked: Partial<ModeColors> = {}
    for (const key of COLOR_KEYS) {
      const v = mode[key]
      if (typeof v === 'string' && HEX.test(v)) picked[key] = v.toLowerCase()
    }
    if (Object.keys(picked).length) out[theme] = picked
  }
  return out
}

function css(colors: ThemeColors): string {
  return (['light', 'dark'] as const)
    .map((theme) => {
      const vars = derivePalette(theme, resolveMode(theme, colors))
      const body = Object.entries(vars)
        .map(([k, v]) => `${k}:${v};`)
        .join('')
      if (!body) return ''
      return theme === 'dark' ? `:root[data-theme='dark']{${body}}` : `:root:not([data-theme='dark']){${body}}`
    })
    .filter(Boolean)
    .join('\n')
}

let applied: ThemeColors = {}

/** 화면에 칠한다 (<style id="folio-colors">) · 이 기기에도 적어 둔다 */
export function applyColors(colors: ThemeColors) {
  applied = colors
  if (typeof document === 'undefined') return
  let el = document.getElementById('folio-colors') as HTMLStyleElement | null
  const text = css(colors)
  if (!text) {
    el?.remove()
  } else {
    if (!el) {
      el = document.createElement('style')
      el.id = 'folio-colors'
      document.head.appendChild(el)
    }
    if (el.textContent !== text) el.textContent = text
  }
  try {
    if (Object.keys(colors).length) localStorage.setItem(COLORS_STORAGE_KEY, JSON.stringify(colors))
    else localStorage.removeItem(COLORS_STORAGE_KEY)
  } catch {
    // 저장 불가 — 이번 방문 동안만
  }
}

export const appliedColors = () => applied

/** 시작할 때: 이 기기에 적어 둔 마지막 색을 먼저 칠한다 (계정 값이 오면 다시 칠함) */
export function applyCachedColors() {
  try {
    const raw = localStorage.getItem(COLORS_STORAGE_KEY)
    if (raw) applyColors(readColors({ colors: JSON.parse(raw) }))
  } catch {
    // 무시
  }
}
