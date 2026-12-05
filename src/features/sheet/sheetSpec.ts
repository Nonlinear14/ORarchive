/**
 * 룰 시트 틀(sheet.html) 읽기 · 계산 (4-2, 2026-11-29).
 *
 * 틀의 약속 (data- 속성):
 * - data-field="키"        입력 칸 (input text · number · checkbox, textarea, select). 시작값은 틀의 value · checked
 * - data-calc="식"         계산 칸. 글자로 보이거나, input 이면 읽기 전용 값으로 보인다
 *                          data-key="키" 로 이름을 붙이면 다른 식에서 쓴다
 * - data-field + data-calc  고칠 수 있는 계산 칸: 비어 있으면 식의 값, 누르고 고치면 그 값(키 = data-field)
 * - data-show="식"         식이 참일 때만 보인다
 *   (드롭다운 선택지 <option> 에 붙이면 거짓일 때 숨기고 고를 수도 없게 한다 — Safari 대비)
 * - data-repeat="목록"      줄을 늘리는 목록. 안에 data-row 요소 하나가 줄의 틀 (data-min="n" 최소 줄 수,
 *                          data-max="n" 최대 줄 수 — 다 차면 줄 추가 버튼을 숨김, 이미 더 많이 저장된 줄은 그대로, 2026-11-30)
 *                          줄 안의 칸은 그 줄의 키, 식에서는 @키 · 바깥에서는 목록.키 / COUNT(목록)
 * - data-add-row="목록" · data-remove-row  줄 추가 · 지우기 버튼 (편집 화면에서만 보임)
 * - data-label="이름"      숫자 칸의 보이는 이름 — 시나리오 기록의 "시트에 반영"에서 고를 수 있는 칸 (목록 밖 칸만, 4-3)
 * - data-hide-empty        보기 화면에서 안의 입력 칸이 모두 비면 숨긴다 (배경 · 메모 칸 등)
 * - data-grow              (textarea) 편집 화면에서도 글 길이만큼 높이가 늘어난다 (2026-11-30)
 *   (목록에서 칸이 모두 빈 줄도 보기 화면에서는 숨는다)
 *
 * 값(values)은 사용자가 고친 칸만 담는다: { 키: 글자 | 참거짓, 목록: [{ _id, 키: 값 }] }
 */
import { evaluate, FormulaError, formulaRefs, parseFormula, type FormulaEnv, type Node, type RuleTable, type Scalar, type Value } from './formula'

export type FieldKind = 'text' | 'number' | 'bool'

export interface FieldSpec {
  key: string
  kind: FieldKind
  /** 틀에 적힌 시작값 */
  initial: string | boolean
  /** data-label — 성장 반영에서 고를 수 있는 칸의 보이는 이름 (4-3) */
  label?: string
}

export interface CalcSpec {
  /** 틀 안의 번호 (data-cid) */
  cid: string
  src: string
  ast: Node | null
  error?: string
  /** 다른 식에서 부르는 이름 (data-key 또는 고칠 수 있는 계산 칸의 data-field) */
  key?: string
  /** 고칠 수 있는 계산 칸이면 그 칸 키 */
  override?: string
  /** data-show (보이기 조건) */
  show?: boolean
}

export interface RepeatSpec {
  key: string
  min: number
  /** 최대 줄 수 (data-max, 없으면 제한 없음) */
  max?: number
  fields: FieldSpec[]
  calcs: CalcSpec[]
}

export interface SheetSpec {
  fields: FieldSpec[]
  calcs: CalcSpec[]
  repeats: RepeatSpec[]
  /** data-cid 를 붙인 틀 */
  html: string
}

export type SheetRow = { _id: string } & Record<string, string | boolean>
export type SheetValues = Record<string, string | boolean | SheetRow[]>

export const KEY_RE = /^[\p{L}_][\p{L}\p{N}_]*$/u

function fieldKind(el: Element): FieldKind {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox') return 'bool'
    if (el.type === 'number') return 'number'
  }
  return 'text'
}

function initialOf(el: Element): string | boolean {
  if (el instanceof HTMLInputElement) return el.type === 'checkbox' ? el.hasAttribute('checked') : (el.getAttribute('value') ?? '')
  if (el instanceof HTMLTextAreaElement) return el.textContent ?? ''
  if (el instanceof HTMLSelectElement) {
    const opts = [...el.querySelectorAll('option')]
    const sel = opts.find((o) => o.hasAttribute('selected')) ?? opts[0]
    return sel ? (sel.getAttribute('value') ?? sel.textContent ?? '') : ''
  }
  return ''
}

function parse(src: string): { ast: Node | null; error?: string } {
  try {
    return { ast: parseFormula(src) }
  } catch (e) {
    return { ast: null, error: e instanceof FormulaError ? e.message : '식을 읽지 못했어요' }
  }
}

/** 틀을 읽어 칸 · 계산 · 목록을 찾고 data-cid 를 붙인다 */
export function analyzeTemplate(html: string): SheetSpec {
  const doc = new DOMParser().parseFromString(`<div id="sheet-root">${html}</div>`, 'text/html')
  const root = doc.getElementById('sheet-root')!
  const fields: FieldSpec[] = []
  const calcs: CalcSpec[] = []
  const repeats: RepeatSpec[] = []
  let gid = 0

  const collect = (scope: Element, outFields: FieldSpec[], outCalcs: CalcSpec[], prefix: string, inRow: boolean) => {
    let n = 0
    for (const el of scope.querySelectorAll('[data-field], [data-calc], [data-show]')) {
      // 목록 안의 칸은 목록이 따로 모은다
      const rep = el.closest('[data-repeat]')
      if (!inRow && rep && root.contains(rep)) continue
      if (inRow && rep !== scope.closest('[data-repeat]')) continue
      const field = el.getAttribute('data-field')
      const calc = el.getAttribute('data-calc')
      const label = el.getAttribute('data-label')?.trim()
      if (field !== null && calc === null) outFields.push({ key: field, kind: fieldKind(el), initial: initialOf(el), ...(label ? { label } : {}) })
      if (calc !== null) {
        const cid = `${prefix}${inRow ? n++ : gid++}`
        el.setAttribute('data-cid', cid)
        const key = field ?? el.getAttribute('data-key') ?? undefined
        if (field !== null) outFields.push({ key: field, kind: fieldKind(el), initial: '' })
        outCalcs.push({ cid, src: calc, ...parse(calc), ...(key ? { key } : {}), ...(field !== null ? { override: field } : {}) })
      }
      const show = el.getAttribute('data-show')
      if (show !== null) {
        const cid = `${prefix}${inRow ? n++ : gid++}`
        el.setAttribute('data-show-id', cid)
        outCalcs.push({ cid, src: show, ...parse(show), show: true })
      }
    }
  }

  collect(root, fields, calcs, 'g', false)
  for (const rep of root.querySelectorAll('[data-repeat]')) {
    const key = rep.getAttribute('data-repeat') ?? ''
    const row = rep.querySelector('[data-row]')
    const min = Math.max(0, Math.min(50, Number(rep.getAttribute('data-min')) || 0))
    const rawMax = Math.trunc(Number(rep.getAttribute('data-max')))
    const spec: RepeatSpec = { key, min, ...(rawMax > 0 ? { max: Math.max(min, Math.min(200, rawMax)) } : {}), fields: [], calcs: [] }
    if (row) collect(row, spec.fields, spec.calcs, 'r', true)
    repeats.push(spec)
  }
  return { fields, calcs, repeats, html: root.innerHTML }
}

/** 성장 반영에서 고를 수 있는 칸: data-label 을 붙인 목록 밖 숫자 칸 */
export function growthTargets(spec: SheetSpec): { key: string; label: string; initial: string }[] {
  return spec.fields
    .filter((f) => f.label && f.kind === 'number')
    .map((f) => ({ key: f.key, label: f.label!, initial: typeof f.initial === 'string' ? f.initial : '' }))
}

/**
 * 성장 반영의 시작값 (2026-11-30): 사용자가 고치지 않은 칸은 시트에 보이는 값에서 더한다.
 * 고칠 수 있는 계산 칸(data-field + data-calc)은 계산값, 그 밖은 틀 시작값. 계산하지 못하면 틀 시작값
 */
export function growthBase(spec: SheetSpec, values: SheetValues, tables: Record<string, RuleTable>, key: string): string {
  const field = spec.fields.find((f) => f.key === key)
  const initial = field && typeof field.initial === 'string' ? field.initial : ''
  if (!spec.calcs.some((c) => c.override === key)) return initial
  try {
    const v = computeSheet(spec, values, tables).evaluate({ t: 'ref', name: key, local: false })
    return Array.isArray(v) ? initial : String(v)
  } catch {
    return initial
  }
}

/** 틀 검사: 문제 목록 (비면 통과) */
export function validateSpec(spec: SheetSpec, tables: Record<string, RuleTable>): string[] {
  const problems: string[] = []
  const globals = new Set<string>()
  const dup = (set: Set<string>, key: string, where: string) => {
    if (!KEY_RE.test(key)) problems.push(`${where}칸 이름이 올바르지 않아요: "${key}"`)
    else if (set.has(key)) problems.push(`${where}같은 칸 이름이 두 번 있어요: ${key}`)
    set.add(key)
  }
  for (const f of spec.fields) dup(globals, f.key, '')
  for (const c of spec.calcs) if (c.key && !c.override) dup(globals, c.key, '')
  const lists = new Map<string, Set<string>>()
  for (const r of spec.repeats) {
    if (!KEY_RE.test(r.key)) problems.push(`목록 이름이 올바르지 않아요: "${r.key}"`)
    else if (globals.has(r.key) || lists.has(r.key)) problems.push(`같은 이름이 두 번 있어요: ${r.key}`)
    const own = new Set<string>()
    for (const f of r.fields) dup(own, f.key, `${r.key} 목록: `)
    for (const c of r.calcs) if (c.key && !c.override) dup(own, c.key, `${r.key} 목록: `)
    lists.set(r.key, own)
  }
  const scope: SpecScope = { globals, lists, tables }
  const check = (c: CalcSpec, own: Set<string> | null) => problems.push(...checkNode(c.ast, c.src, c.error, scope, own))
  spec.calcs.forEach((c) => check(c, null))
  spec.repeats.forEach((r) => r.calcs.forEach((c) => check(c, lists.get(r.key) ?? new Set())))
  return problems
}

/** 식이 쓸 수 있는 이름들 */
export interface SpecScope {
  globals: Set<string>
  lists: Map<string, Set<string>>
  tables: Record<string, RuleTable>
}

export function specScope(spec: SheetSpec, tables: Record<string, RuleTable>): SpecScope {
  const globals = new Set<string>()
  for (const f of spec.fields) globals.add(f.key)
  for (const c of spec.calcs) if (c.key) globals.add(c.key)
  const lists = new Map<string, Set<string>>()
  for (const r of spec.repeats) lists.set(r.key, new Set([...r.fields.map((f) => f.key), ...r.calcs.flatMap((c) => (c.key ? [c.key] : []))]))
  return { globals, lists, tables }
}

function checkNode(ast: Node | null, src: string, error: string | undefined, scope: SpecScope, own: Set<string> | null): string[] {
  const problems: string[] = []
  if (!ast) return [`식 "${src}": ${error ?? '식을 읽지 못했어요'}`]
  const { globals, lists, tables } = scope
  const { refs, paths, tables: tableNodes } = formulaRefs(ast)
  for (const r of refs) {
    if (r.local) {
      if (!own) problems.push(`식 "${src}": @${r.name} 는 목록 줄 안에서만 써요`)
      else if (!own.has(r.name)) problems.push(`식 "${src}": 줄에 없는 칸 @${r.name}`)
    } else if (!globals.has(r.name) && !lists.has(r.name) && !(r.name in tables)) problems.push(`식 "${src}": 모르는 이름 ${r.name}`)
  }
  for (const p of paths) {
    const own2 = lists.get(p.list)
    if (!own2) problems.push(`식 "${src}": 모르는 목록 ${p.list}`)
    else if (p.field && !own2.has(p.field)) problems.push(`식 "${src}": ${p.list} 목록에 없는 칸 ${p.field}`)
  }
  for (const t of tableNodes) {
    const name = t.t === 'str' ? t.v : t.t === 'ref' ? t.name : ''
    if (!(name in tables)) problems.push(`식 "${src}": 모르는 표 ${name || '(이름 없음)'}`)
  }
  return problems
}

/** 식 하나 검사 (list 를 주면 그 목록 줄 안의 식 — @칸 을 쓸 수 있다) */
export function checkExpression(src: string, scope: SpecScope, list?: string): string[] {
  let ast: Node | null = null
  let error: string | undefined
  try {
    ast = parseFormula(src)
  } catch (e) {
    error = e instanceof FormulaError ? e.message : '식을 읽지 못했어요'
  }
  if (list !== undefined && !scope.lists.has(list)) return [`모르는 목록 ${list}`]
  return checkNode(ast, src, error, scope, list !== undefined ? (scope.lists.get(list) ?? null) : null)
}

// ---------- 계산 ----------

export type CalcResult = { ok: true; value: Value } | { ok: false; error: string }

export interface SheetResults {
  global: Record<string, CalcResult>
  rows: Record<string, Record<string, CalcResult>[]>
  /** 계산이 끝난 시트에서 식 하나를 계산 (row 를 주면 그 목록 줄 안에서) */
  evaluate(ast: Node, row?: { list: string; index: number }): Value
  /** 목록의 줄 수 */
  rowCount(list: string): number
}

const MAX_ROUNDS = 30

/** 목록의 줄 (값이 없으면 최소 줄 수만큼 빈 줄) */
export function rowsOf(values: SheetValues, rep: RepeatSpec): SheetRow[] {
  const v = values[rep.key]
  const rows = Array.isArray(v) ? v : []
  if (rows.length >= rep.min) return rows
  return [...rows, ...Array.from({ length: rep.min - rows.length }, (_, i) => ({ _id: `min-${rows.length + i}` }))]
}

function fieldValue(values: Record<string, unknown>, f: FieldSpec): Scalar {
  const v = values[f.key]
  if (f.kind === 'bool') return typeof v === 'boolean' ? v : typeof f.initial === 'boolean' ? f.initial : false
  return typeof v === 'string' ? v : typeof f.initial === 'string' ? f.initial : ''
}

const same = (a: CalcResult | undefined, b: CalcResult) =>
  !!a &&
  a.ok === b.ok &&
  (a.ok ? JSON.stringify(a.value) === JSON.stringify((b as { value: Value }).value) : a.error === (b as { error: string }).error)

/**
 * 모든 계산 칸을 값이 더 바뀌지 않을 때까지 되풀이해 계산한다 (서로 부르는 칸 — 반복 계산).
 * 끝나지 않으면 바뀌던 칸에 "계산이 끝나지 않아요".
 */
export function computeSheet(spec: SheetSpec, values: SheetValues, tables: Record<string, RuleTable>): SheetResults {
  const global: Record<string, CalcResult> = {}
  const rowsBy: Record<string, SheetRow[]> = {}
  const rowRes: Record<string, Record<string, CalcResult>[]> = {}
  for (const r of spec.repeats) {
    rowsBy[r.key] = rowsOf(values, r)
    rowRes[r.key] = rowsBy[r.key].map(() => ({}))
  }
  const fieldMap = new Map(spec.fields.map((f) => [f.key, f]))
  const calcByKey = new Map(spec.calcs.filter((c) => c.key).map((c) => [c.key!, c]))
  const resValue = (r: CalcResult | undefined): Value => {
    if (!r) return 0
    if (!r.ok) throw new FormulaError(r.error)
    return r.value
  }

  const getGlobal = (name: string): Value | undefined => {
    const calc = calcByKey.get(name)
    if (calc) {
      if (calc.override) {
        const own = values[calc.override]
        if (typeof own === 'string' && own.trim() !== '') return own
      }
      return resValue(global[calc.cid])
    }
    const f = fieldMap.get(name)
    if (f) return fieldValue(values, f)
    return undefined
  }

  const rowValue = (rep: RepeatSpec, i: number, name: string): Value | undefined => {
    const row = rowsBy[rep.key][i]
    const calc = rep.calcs.find((c) => c.key === name)
    if (calc) {
      if (calc.override) {
        const own = row[calc.override]
        if (typeof own === 'string' && own.trim() !== '') return own
      }
      return resValue(rowRes[rep.key][i][calc.cid])
    }
    const f = rep.fields.find((x) => x.key === name)
    return f ? fieldValue(row, f) : undefined
  }

  const baseEnv = (local?: FormulaEnv['local']): FormulaEnv => ({
    get: getGlobal,
    local,
    list(list, field) {
      const rep = spec.repeats.find((r) => r.key === list)
      if (!rep) return undefined
      return rowsBy[list].map((_, i) => {
        const v = rowValue(rep, i, field)
        if (v === undefined) throw new FormulaError(`${list} 목록에 없는 칸 ${field}`)
        return Array.isArray(v) ? v.join(', ') : v
      })
    },
    count(list) {
      return rowsBy[list]?.length
    },
    table(name) {
      return Object.prototype.hasOwnProperty.call(tables, name) ? tables[name] : undefined
    },
  })

  const run = (c: CalcSpec, env: FormulaEnv): CalcResult => {
    if (!c.ast) return { ok: false, error: c.error ?? '식을 읽지 못했어요' }
    try {
      return { ok: true, value: evaluate(c.ast, env) }
    } catch (e) {
      return { ok: false, error: e instanceof FormulaError ? e.message : '계산하지 못했어요' }
    }
  }

  let changed: string[] = []
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    changed = []
    for (const rep of spec.repeats) {
      rowsBy[rep.key].forEach((_, i) => {
        const env = baseEnv((name) => rowValue(rep, i, name))
        for (const c of rep.calcs) {
          const r = run(c, env)
          if (!same(rowRes[rep.key][i][c.cid], r)) changed.push(`${rep.key}:${i}:${c.cid}`)
          rowRes[rep.key][i][c.cid] = r
        }
      })
    }
    const env = baseEnv()
    for (const c of spec.calcs) {
      const r = run(c, env)
      if (!same(global[c.cid], r)) changed.push(c.cid)
      global[c.cid] = r
    }
    if (changed.length === 0) break
  }
  if (changed.length) {
    const stuck: CalcResult = { ok: false, error: '계산이 끝나지 않아요' }
    for (const id of changed) {
      const parts = id.split(':')
      if (parts.length === 3) rowRes[parts[0]][Number(parts[1])][parts[2]] = stuck
      else global[id] = stuck
    }
  }
  return {
    global,
    rows: rowRes,
    evaluate(ast, row) {
      const rep = row ? spec.repeats.find((r) => r.key === row.list) : undefined
      return evaluate(ast, baseEnv(rep && row ? (name) => rowValue(rep, row.index, name) : undefined))
    },
    rowCount: (list) => rowsBy[list]?.length ?? 0,
  }
}
