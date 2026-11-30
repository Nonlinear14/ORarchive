import { useEffect, useState } from 'react'
import { useRuleFiles } from '../../sheet/ruleStore'
import type { RuleTable } from '../../sheet/formula'
import { analyzeTemplate, growthBase, growthTargets, type SheetSpec, type SheetValues } from '../../sheet/sheetSpec'
import type { CharacterSheet } from '../model'

export interface GrowthTarget {
  key: string
  label: string
  initial: string
}

/** 시트마다 성장 반영에서 고를 수 있는 칸 (룰 파일의 data-label 숫자 칸). null = 아직 불러오는 중 · 룰 파일 없음 */
export interface SheetTargets {
  sheetId: string
  rule: string
  targets: GrowthTarget[] | null
  missing: boolean
  /** 고치지 않은 칸의 시작값 — 시트에 보이는 값 (고칠 수 있는 계산 칸은 계산값) */
  baseOf?: (values: Record<string, unknown>, key: string) => string
}

type Loaded = { targets: GrowthTarget[]; spec: SheetSpec; tables: Record<string, RuleTable> }

/** 캐릭터 시트들의 성장 반영 칸 (4-3, 2026-11-30) */
export function useGrowthTargets(sheets: CharacterSheet[]): SheetTargets[] {
  const { rules, getFull, status } = useRuleFiles()
  const [byKey, setByKey] = useState<Record<string, Loaded | 'missing'>>({})
  const stamps = sheets
    .map((s) => {
      const meta = rules.find((r) => r.key === s.ruleKey)
      return meta ? `${meta.key}@${meta.updated_at}` : ''
    })
    .filter(Boolean)
  const stampKey = [...new Set(stamps)].join('|')

  useEffect(() => {
    if (!stampKey) return
    let alive = true
    for (const stamp of stampKey.split('|')) {
      const key = stamp.slice(0, stamp.indexOf('@'))
      getFull(key).then(
        (file) => {
          if (!alive) return
          if (!file) return setByKey((cur) => ({ ...cur, [stamp]: 'missing' }))
          const spec = analyzeTemplate(file.template)
          setByKey((cur) => ({ ...cur, [stamp]: { targets: growthTargets(spec), spec, tables: file.manifest.tables } }))
        },
        () => alive && setByKey((cur) => ({ ...cur, [stamp]: 'missing' })),
      )
    }
    return () => {
      alive = false
    }
  }, [stampKey, getFull])

  return sheets.map((s) => {
    const meta = rules.find((r) => r.key === s.ruleKey)
    const rule = meta?.name ?? s.rule
    if (!meta) return { sheetId: s.id, rule, targets: null, missing: status !== 'loading' }
    const got = byKey[`${meta.key}@${meta.updated_at}`]
    if (got === 'missing') return { sheetId: s.id, rule, targets: null, missing: true }
    if (!got) return { sheetId: s.id, rule, targets: null, missing: false }
    return { sheetId: s.id, rule, targets: got.targets, missing: false, baseOf: (values, key) => growthBase(got.spec, values as SheetValues, got.tables, key) }
  })
}
