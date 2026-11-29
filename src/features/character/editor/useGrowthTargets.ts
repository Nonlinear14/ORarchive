import { useEffect, useState } from 'react'
import { useRuleFiles } from '../../sheet/ruleStore'
import { analyzeTemplate, growthTargets } from '../../sheet/sheetSpec'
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
}

/** 캐릭터 시트들의 성장 반영 칸 (4-3, 2026-11-30) */
export function useGrowthTargets(sheets: CharacterSheet[]): SheetTargets[] {
  const { rules, getFull, status } = useRuleFiles()
  const [byKey, setByKey] = useState<Record<string, GrowthTarget[] | 'missing'>>({})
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
          setByKey((cur) => ({ ...cur, [stamp]: file ? growthTargets(analyzeTemplate(file.template)) : 'missing' }))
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
    return { sheetId: s.id, rule, targets: got ?? null, missing: false }
  })
}
