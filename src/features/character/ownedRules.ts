/**
 * 내 룰 (2026-12-11): 가지고 있는 룰 목록을 직접 적어 둔다 (설정 > 내 룰 관리).
 * 계정의 화면 설정과 같은 곳(profiles.prefs.rules)에 저장 — 모든 기기에서 같다, DB 변경 없음.
 * 시나리오 기록의 룰 칸 목록과 룰 칩 색(시나리오 기록 · 캐릭터 목록)이 이것을 쓴다.
 * 칩 색은 8색 프리셋(`r1`~`r8`, 토큰 --chip-r1~8) 또는 직접 고른 색(`#rrggbb`). 목록에 없는 룰의 칩은 회색.
 */
import { useCallback, useMemo } from 'react'
import { useAuth } from '../../lib/auth/context'
import type { Json } from '../../lib/database.types'
import { newId, ruleKeyOf } from './model'

export interface OwnedRule {
  id: string
  name: string
  /** 서플리먼트 (쉼표로 나눠 적음) */
  supplements: string[]
  /** `r1`~`r8` 프리셋 또는 `#rrggbb` */
  color: string
  /** 마지막으로 고친 때 (ISO) */
  updatedAt: string
}

export const MAX_OWNED_RULES = 100
export const PRESET_COUNT = 8

export function isPresetColor(c: string): boolean {
  return /^r[1-8]$/.test(c)
}

function validColor(c: unknown): c is string {
  return typeof c === 'string' && (isPresetColor(c) || /^#[0-9a-f]{6}$/i.test(c))
}

/** 쉼표로 나눈 서플리먼트 (앞뒤 공백 · 빈 항목 정리, 같은 이름은 한 번) */
export function splitSupplements(text: string): string[] {
  const out: string[] = []
  for (const s of text.split(',').map((x) => x.trim())) if (s && !out.includes(s)) out.push(s)
  return out
}

/** 서플리먼트 보기: 2개까지, 3개 이상이면 나머지는 +n */
export function supplementsText(list: string[]): { shown: string; more: number } {
  return { shown: list.slice(0, 2).join(', '), more: Math.max(0, list.length - 2) }
}

/** 저장된 값 읽기 (모양이 다른 항목은 빼고, 같은 이름은 처음 것만) */
export function readOwnedRules(prefs: unknown): OwnedRule[] {
  const raw = prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? (prefs as Record<string, unknown>).rules : null
  const out: OwnedRule[] = []
  const seen = new Set<string>()
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const name = typeof o.name === 'string' ? o.name.trim() : ''
    const id = typeof o.id === 'string' ? o.id : ''
    if (!name || !id || seen.has(ruleKeyOf(name))) continue
    seen.add(ruleKeyOf(name))
    out.push({
      id,
      name,
      supplements: Array.isArray(o.supplements) ? o.supplements.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : [],
      color: validColor(o.color) ? o.color.toLowerCase() : 'r6',
      updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : '',
    })
  }
  return out.slice(0, MAX_OWNED_RULES)
}

export function newOwnedRule(): OwnedRule {
  return { id: newId('rule'), name: '', supplements: [], color: 'r6', updatedAt: '' }
}

/** 이름(띄어쓰기 · 대소문자 무시)으로 내 룰 찾기 */
export function findOwnedRule(rules: OwnedRule[], name: string): OwnedRule | undefined {
  const key = ruleKeyOf(name)
  return key ? rules.find((r) => ruleKeyOf(r.name) === key) : undefined
}

/** 내 룰 목록 (계정) — 저장은 profiles.prefs.rules 를 통째로 바꾼다 */
export function useOwnedRules() {
  const { profile, updatePrefs } = useAuth()
  const prefs = profile?.prefs
  const rules = useMemo(() => readOwnedRules(prefs), [prefs])
  const save = useCallback((next: OwnedRule[]) => updatePrefs({ rules: next as unknown as Json }), [updatePrefs])
  return { rules, save, ready: !!profile }
}
