/**
 * 코코포리아 복사 (4-3, 2026-11-30): 룰 파일(rule.json)의 "copy" 가 버튼을 정한다 (룰마다 여러 개).
 *
 *   "copy": [{
 *     "label": "코코포 API 복사",
 *     "name": "{식}" (없으면 캐릭터 이름),  "nameSuffix": "의 종자" (캐릭터 이름 뒤에 붙임, 2026-11-30),  "memo": "글",  "initiative": "식",
 *     "status": [{ "label": "HP", "value": "식", "max": "식" }],
 *     "params": [{ "label": "DB", "value": "식", "if": "식" }],     ← status · params 도 "if" 가 참일 때만 (2026-11-30)
 *     status 에 "each" 를 주면 목록 줄마다 하나씩, label 은 글 ({@name} 처럼 그 줄 값을 채움, 2026-12-06):
 *       { "each": "specials", "label": "{@name}", "value": "@now", "max": "@max", "if": "@name != ''" }
 *     "commands": [
 *       "특성치 판정",                                        ← 글 (안의 {식} 은 계산해 채움, {{이성}} 은 글자 {이성} 그대로)
 *       { "text": "CC<={t_computer} 컴퓨터 사용", "if": "era = 'modern'" },   ← 조건이 참일 때만
 *       { "each": "extra", "text": "CC<={@total} {@name}", "if": "@name != ''" }  ← 목록 줄마다
 *       { "each": "spells", "if": "@name != ''", "lines": ["【 {@name} 】", { "text": "{@chant}", "if": "@chant != ''" }] }
 *                                                       ← 목록 한 줄마다 여러 줄을 차례로 (줄마다 if, 2026-11-30)
 *     ]
 *   }]
 *
 * 색은 캐릭터 테마색. 아이콘 · 표정(faces)은 넣지 않는다(코코포리아에서 사용자가 붙임, 2026-11-30).
 * JSON 은 글을 이어 붙이지 않고 객체로 만든다.
 */
import { FormulaError, parseFormula, toNumber, toText, truthy, type Node, type Value } from './formula'
import { checkExpression, type SheetResults, type SpecScope } from './sheetSpec'

type Part = string | { src: string; ast: Node | null }

export interface CopyLine {
  text: string
  if?: string
  each?: string
  /** 한 번(each 면 목록 한 줄)마다 차례로 넣는 줄들 — 있으면 text 대신 */
  lines?: CopyLine[]
}

export interface CopyDef {
  label: string
  name?: string
  nameSuffix?: string
  memo?: string
  initiative?: string
  status: { label: string; value: string; max?: string; if?: string; each?: string }[]
  params: { label: string; value: string; if?: string }[]
  commands: CopyLine[]
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const cond = (x: unknown) => (typeof obj(x).if === 'string' ? { if: str(obj(x).if) } : {})

/** rule.json 의 copy 읽기 (모양이 틀리면 problems 에 적는다) */
export function readCopyDefs(raw: unknown, problems: string[]): CopyDef[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) {
    problems.push('copy 는 목록이어야 해요')
    return []
  }
  return raw.slice(0, 10).map((d, i) => {
    const o = obj(d)
    const label = str(o.label).trim()
    if (!label) problems.push(`copy ${i + 1}: label 이 없어요`)
    const status = (Array.isArray(o.status) ? o.status : []).map((x) => ({
      label: str(obj(x).label),
      value: str(obj(x).value),
      ...(typeof obj(x).max === 'string' ? { max: str(obj(x).max) } : {}),
      ...cond(x),
      ...(typeof obj(x).each === 'string' ? { each: str(obj(x).each) } : {}),
    }))
    const params = (Array.isArray(o.params) ? o.params : []).map((x) => ({ label: str(obj(x).label), value: str(obj(x).value), ...cond(x) }))
    const commands = (Array.isArray(o.commands) ? o.commands : []).map((c): CopyLine => {
      if (typeof c === 'string') return { text: c }
      const co = obj(c)
      const sub = Array.isArray(co.lines)
        ? co.lines.map((l): CopyLine => (typeof l === 'string' ? { text: l } : { text: str(obj(l).text), ...(typeof obj(l).if === 'string' ? { if: str(obj(l).if) } : {}) }))
        : undefined
      return {
        text: str(co.text),
        ...(typeof co.if === 'string' ? { if: co.if } : {}),
        ...(typeof co.each === 'string' ? { each: co.each } : {}),
        ...(sub ? { lines: sub } : {}),
      }
    })
    return {
      label: label || `코코포리아 복사 ${i + 1}`,
      ...(typeof o.name === 'string' ? { name: o.name } : {}),
      ...(typeof o.nameSuffix === 'string' ? { nameSuffix: o.nameSuffix } : {}),
      ...(typeof o.memo === 'string' ? { memo: o.memo } : {}),
      ...(typeof o.initiative === 'string' ? { initiative: o.initiative } : {}),
      status,
      params,
      commands,
    }
  })
}

/** "글 {식} 글" → 조각. {{이름}} 은 계산하지 않고 {이름} 그대로 (코코포리아의 {이성} 같은 변수) */
function parseTemplate(text: string): Part[] {
  const parts: Part[] = []
  let i = 0
  while (i < text.length) {
    const open = text.indexOf('{', i)
    if (open < 0) {
      parts.push(text.slice(i))
      break
    }
    if (text.startsWith('{{', open)) {
      const end = text.indexOf('}}', open + 2)
      if (end >= 0) {
        parts.push(text.slice(i, open) + '{' + text.slice(open + 2, end) + '}')
        i = end + 2
        continue
      }
    }
    const close = text.indexOf('}', open)
    if (close < 0) {
      parts.push(text.slice(i))
      break
    }
    if (open > i) parts.push(text.slice(i, open))
    const src = text.slice(open + 1, close)
    let ast: Node | null
    try {
      ast = parseFormula(src)
    } catch {
      ast = null
    }
    parts.push({ src, ast })
    i = close + 1
  }
  return parts
}

const templateExprs = (text: string) => parseTemplate(text).flatMap((p) => (typeof p === 'string' ? [] : [p.src]))

/** copy 검사 (식 · 이름 · 목록) */
export function validateCopyDefs(defs: CopyDef[], scope: SpecScope): string[] {
  const problems: string[] = []
  const expr = (src: string, where: string, list?: string) => {
    for (const p of checkExpression(src, scope, list)) problems.push(`${where}: ${p}`)
  }
  for (const d of defs) {
    const where = `copy "${d.label}"`
    for (const t of [d.name, d.memo]) if (t) templateExprs(t).forEach((s) => expr(s, where))
    if (d.initiative) expr(d.initiative, where)
    for (const s of d.status) {
      if (s.each && !scope.lists.has(s.each)) {
        problems.push(`${where} status: 모르는 목록 ${s.each}`)
        continue
      }
      expr(s.value, `${where} status ${s.label}`, s.each)
      if (s.max) expr(s.max, `${where} status ${s.label}`, s.each)
      if (s.if) expr(s.if, `${where} status ${s.label}`, s.each)
      if (s.each) templateExprs(s.label).forEach((t) => expr(t, `${where} status`, s.each))
    }
    for (const p of d.params) {
      expr(p.value, `${where} params ${p.label}`)
      if (p.if) expr(p.if, `${where} params ${p.label}`)
    }
    for (const c of d.commands) {
      if (c.each && !scope.lists.has(c.each)) {
        problems.push(`${where}: 모르는 목록 ${c.each}`)
        continue
      }
      if (c.if) expr(c.if, where, c.each)
      for (const l of c.lines ?? [c]) {
        if (l !== c && l.if) expr(l.if, where, c.each)
        templateExprs(l.text).forEach((s) => expr(s, where, c.each))
      }
    }
  }
  return problems
}

export interface CcfoliaCharacter {
  kind: 'character'
  data: {
    name: string
    memo: string
    initiative: number
    status: { label: string; value: number; max: number }[]
    params: { label: string; value: string }[]
    commands: string
    color: string
    secret: boolean
    invisible: boolean
    hideStatus: boolean
  }
}

type Row = { list: string; index: number }

function run(results: SheetResults, src: string, row?: Row): Value {
  try {
    return results.evaluate(parseFormula(src), row)
  } catch (e) {
    if (e instanceof FormulaError) return ''
    throw e
  }
}

/** oneLine: 채팅 팔레트 한 줄 — 넣은 값 속 줄바꿈은 띄어쓰기로 (한 줄이 여러 명령으로 갈라지지 않게) */
function fill(results: SheetResults, text: string, row?: Row, oneLine = false): string {
  return parseTemplate(text)
    .map((p) => {
      if (typeof p === 'string') return p
      if (!p.ast) return ''
      try {
        const v = toText(results.evaluate(p.ast, row))
        return oneLine ? v.replace(/\s*\r?\n\s*/g, ' ') : v
      } catch {
        return ''
      }
    })
    .join('')
}

const num = (v: Value) => {
  try {
    const n = toNumber(v)
    return Number.isFinite(n) ? n : 0
  } catch {
    return 0
  }
}

/** 계산이 끝난 시트로 코코포리아 말 만들기 */
export function buildCcfolia(def: CopyDef, results: SheetResults, who: { name: string; color: string }): CcfoliaCharacter {
  const lines: string[] = []
  for (const c of def.commands) {
    const rows: (Row | undefined)[] = c.each
      ? Array.from({ length: results.rowCount(c.each) }, (_, index) => ({ list: c.each!, index }))
      : [undefined]
    for (const row of rows) {
      if (c.if && !truthy(run(results, c.if, row))) continue
      if (!c.lines) {
        lines.push(fill(results, c.text, row, true))
        continue
      }
      for (const l of c.lines) if (!l.if || truthy(run(results, l.if, row))) lines.push(fill(results, l.text, row, true))
    }
  }
  return {
    kind: 'character',
    data: {
      name: def.name ? fill(results, def.name) : who.name + (def.nameSuffix ?? ''),
      memo: def.memo ? fill(results, def.memo) : '',
      initiative: def.initiative ? num(run(results, def.initiative)) : 0,
      status: def.status.flatMap((s) => {
        const rows: (Row | undefined)[] = s.each
          ? Array.from({ length: results.rowCount(s.each) }, (_, index) => ({ list: s.each!, index }))
          : [undefined]
        return rows
          .filter((row) => !s.if || truthy(run(results, s.if, row)))
          .map((row) => {
            const value = num(run(results, s.value, row))
            return { label: row ? fill(results, s.label, row, true) : s.label, value, max: s.max ? num(run(results, s.max, row)) : value }
          })
      }),
      params: def.params.filter((p) => !p.if || truthy(run(results, p.if))).map((p) => ({ label: p.label, value: toText(run(results, p.value)) })),
      commands: lines.join('\n'),
      color: who.color,
      secret: false,
      invisible: false,
      hideStatus: false,
    },
  }
}
