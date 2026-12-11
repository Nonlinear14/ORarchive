/**
 * 주사위 계산기 (2026-12-06): nDm · 비교(nDm>r) · CoC 탐사자 특성치 뽑기 · 최근 기록 10건(이 기기에만).
 * 난수는 crypto.getRandomValues (편향 없는 정수로 — 범위 밖 값은 버리고 다시 뽑음). 서버에는 아무것도 보내지 않는다.
 */

export type Rng = (sides: number) => number

/** 1 ~ sides 사이 정수 하나 (crypto, 모듈로 편향 없음) */
export const cryptoRng: Rng = (sides) => {
  const limit = Math.floor(0x100000000 / sides) * sides
  const buf = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buf)
    if (buf[0] < limit) return (buf[0] % sides) + 1
  }
}

export const DICE_LIMITS = { countMin: 1, countMax: 100, sidesMin: 2, sidesMax: 1000, trialsMin: 1, trialsMax: 10, mulMin: 1, mulMax: 100, addMin: -1000, addMax: 1000 } as const

export const PRESETS = [4, 6, 8, 10, 12, 20, 100] as const

export type CompareOp = '<' | '>' | '=' | '≤' | '≥'
export const COMPARE_OPS: CompareOp[] = ['<', '>', '=', '≤', '≥']

export interface DiceRoll {
  count: number
  sides: number
  rolls: number[]
  /** 결과 값 = (주사위 합계 × mul) + add — 비교도 이 값으로 */
  total: number
  /** 곱하기 (1 이 아닐 때만, 2026-12-11) */
  mul?: number
  /** 더하기 (0 이 아닐 때만, 음수면 빼기) */
  add?: number
  /** 주사위 합계 (mul · add 가 있을 때만 — 없으면 total 이 합계) */
  sum?: number
  /** 비교가 있으면 */
  compare?: { op: CompareOp; target: number; ok: boolean }
}

export function rollDice(count: number, sides: number, rng: Rng = cryptoRng): number[] {
  return Array.from({ length: count }, () => rng(sides))
}

export function compare(value: number, op: CompareOp, target: number): boolean {
  switch (op) {
    case '<':
      return value < target
    case '>':
      return value > target
    case '=':
      return value === target
    case '≤':
      return value <= target
    case '≥':
      return value >= target
  }
}

/** 곱하기 · 더하기 (직접 입력, 2026-12-11): 비우면 ×1 · +0 */
export interface DiceMod {
  mul?: number
  add?: number
}

/** 입력 칸 값 검사: 범위 밖이면 오류 문구 */
export function checkDiceInput(count: number, sides: number, target?: number, mod: DiceMod = {}): string | null {
  const { countMin, countMax, sidesMin, sidesMax, mulMin, mulMax, addMin, addMax } = DICE_LIMITS
  if (!Number.isInteger(count) || count < countMin || count > countMax) return `주사위 수는 ${countMin}~${countMax} 사이로 적어 주세요.`
  if (!Number.isInteger(sides) || sides < sidesMin || sides > sidesMax) return `면 수는 ${sidesMin}~${sidesMax} 사이로 적어 주세요.`
  const mul = mod.mul ?? 1
  const add = mod.add ?? 0
  if (!Number.isInteger(mul) || mul < mulMin || mul > mulMax) return `×는 ${mulMin}~${mulMax} 사이로 적어 주세요.`
  if (!Number.isInteger(add) || add < addMin || add > addMax) return `+는 ${addMin}~${addMax} 사이로 적어 주세요.`
  if (target !== undefined && !Number.isFinite(target)) return '비교할 숫자를 적어 주세요.'
  return null
}

export function roll(count: number, sides: number, cmp?: { op: CompareOp; target: number }, rng: Rng = cryptoRng, mod: DiceMod = {}): DiceRoll {
  const rolls = rollDice(count, sides, rng)
  const sum = rolls.reduce((a, b) => a + b, 0)
  const mul = mod.mul ?? 1
  const add = mod.add ?? 0
  const modded = mul !== 1 || add !== 0
  const total = sum * mul + add
  return {
    count,
    sides,
    rolls,
    total,
    ...(mul !== 1 ? { mul } : {}),
    ...(add !== 0 ? { add } : {}),
    ...(modded ? { sum } : {}),
    ...(cmp ? { compare: { ...cmp, ok: compare(total, cmp.op, cmp.target) } } : {}),
  }
}

/** 식: "3D6×5+2≥50" (×1 · +0 은 적지 않음, 음수 더하기는 "-3") */
export function diceLabel(r: Pick<DiceRoll, 'count' | 'sides' | 'compare' | 'mul' | 'add'>): string {
  const mul = r.mul && r.mul !== 1 ? `×${r.mul}` : ''
  const add = r.add ? (r.add > 0 ? `+${r.add}` : `${r.add}`) : ''
  return `${r.count}D${r.sides}${mul}${add}${r.compare ? `${r.compare.op}${r.compare.target}` : ''}`
}

/** 계산 과정: "11 × 5 + 2" (곱하기 · 더하기가 없으면 null) */
export function calcText(r: Pick<DiceRoll, 'sum' | 'mul' | 'add'>): string | null {
  if (r.sum === undefined) return null
  const mul = r.mul && r.mul !== 1 ? ` × ${r.mul}` : ''
  const add = r.add ? ` ${r.add > 0 ? '+' : '−'} ${Math.abs(r.add)}` : ''
  return `${r.sum}${mul}${add}`
}

/** 시행 횟수 칸 값 → 1~10 정수 (숫자가 아니면 fallback) */
export function clampTrials(raw: number, fallback: number): number {
  const { trialsMin, trialsMax } = DICE_LIMITS
  return Number.isInteger(raw) ? Math.min(trialsMax, Math.max(trialsMin, raw)) : fallback
}

/** 같은 식을 시행 횟수만큼 (2026-12-06) */
export function rollTrials(trials: number, count: number, sides: number, cmp?: { op: CompareOp; target: number }, rng: Rng = cryptoRng, mod: DiceMod = {}): DiceRoll[] {
  return Array.from({ length: trials }, () => roll(count, sides, cmp, rng, mod))
}

/** 여러 번 굴린 기록 한 줄: "3D6≥10 × 3회" */
export function multiLabel(rolls: DiceRoll[]): string {
  return `${diceLabel(rolls[0])} × ${rolls.length}회`
}

// ---- CoC 7판 탐사자 특성치 ----

export interface CocRow {
  key: string
  label: string
  /** 3 = 3D6×5, 2 = (2D6+6)×5, 1 = 1D10 */
  kind: '3d6x5' | '2d6p6x5' | '1d10'
}

export const COC_STATS: CocRow[] = [
  { key: 'str', label: '근력', kind: '3d6x5' },
  { key: 'con', label: '건강', kind: '3d6x5' },
  { key: 'siz', label: '크기', kind: '2d6p6x5' },
  { key: 'dex', label: '민첩성', kind: '3d6x5' },
  { key: 'int', label: '지능', kind: '2d6p6x5' },
  { key: 'app', label: '외모', kind: '3d6x5' },
  { key: 'pow', label: '정신력', kind: '3d6x5' },
  { key: 'edu', label: '교육', kind: '2d6p6x5' },
  { key: 'luck', label: '운', kind: '3d6x5' },
]

export const COC_BACKSTORY: CocRow[] = [
  { key: 'ideology', label: '사상·신념', kind: '1d10' },
  { key: 'people', label: '중요한 사람', kind: '1d10' },
  { key: 'places', label: '의미 있는 장소', kind: '1d10' },
  { key: 'possessions', label: '소중한 물건', kind: '1d10' },
  { key: 'traits', label: '성격', kind: '1d10' },
]

function rollCocValue(kind: CocRow['kind'], rng: Rng): number {
  const sum = (n: number, m: number) => rollDice(n, m, rng).reduce((a, b) => a + b, 0)
  if (kind === '3d6x5') return sum(3, 6) * 5
  if (kind === '2d6p6x5') return (sum(2, 6) + 6) * 5
  return sum(1, 10)
}

export interface CocResult {
  trials: number
  backstory: boolean
  /** 줄마다 시행 수만큼의 값 */
  rows: { key: string; label: string; values: number[] }[]
  /** 백스토리 줄 (backstory 일 때만) */
  extra: { key: string; label: string; values: number[] }[]
}

export function rollCoc(trials: number, backstory: boolean, rng: Rng = cryptoRng): CocResult {
  const make = (rows: CocRow[]) => rows.map((r) => ({ key: r.key, label: r.label, values: Array.from({ length: trials }, () => rollCocValue(r.kind, rng)) }))
  return { trials, backstory, rows: make(COC_STATS), extra: backstory ? make(COC_BACKSTORY) : [] }
}

/** 한 줄에서 가장 높은 값 · 낮은 값 표시 — 값이 하나뿐이거나 모두 같으면 표시하지 않음 (같은 값은 모두 표시) */
export function rowMarks(values: number[]): ('high' | 'low' | null)[] {
  if (values.length < 2) return values.map(() => null)
  const hi = Math.max(...values)
  const lo = Math.min(...values)
  if (hi === lo) return values.map(() => null)
  return values.map((v) => (v === hi ? 'high' : v === lo ? 'low' : null))
}

// ---- 랜덤 선택하기 (2026-12-06) ----

export const PICK_LIMITS = { min: 1, max: 100 } as const

export interface PickResult {
  /** 선택 수 */
  count: number
  /** 독립시행 — 같은 항목이 여러 번 나올 수 있음 */
  independent: boolean
  /** 뽑힌 순서대로 */
  picks: string[]
}

/** 쉼표로 나눈 선택지 (앞뒤 공백 지움, 빈 항목 버림 — 같은 글자도 별개의 선택지) */
export function parseChoices(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '')
}

export function checkPickInput(choices: string[], count: number, independent: boolean): string | null {
  if (choices.length === 0) return '선택지를 쉼표로 나눠 적어 주세요.'
  if (!Number.isInteger(count) || count < PICK_LIMITS.min || count > PICK_LIMITS.max) return `선택 수는 ${PICK_LIMITS.min}~${PICK_LIMITS.max} 사이로 적어 주세요.`
  if (!independent && count > choices.length) return `선택지(${choices.length}개)보다 많이 고를 수 없어요.`
  return null
}

/** 독립시행이면 매번 전체에서, 아니면 뽑은 것을 빼고 다음을 뽑음 */
export function pickRandom(choices: string[], count: number, independent: boolean, rng: Rng = cryptoRng): PickResult {
  const pool = [...choices]
  const picks: string[] = []
  for (let i = 0; i < count; i++) {
    if (independent) picks.push(choices[rng(choices.length) - 1])
    else picks.push(pool.splice(rng(pool.length) - 1, 1)[0])
  }
  return { count, independent, picks }
}

export function pickLabel(p: Pick<PickResult, 'count' | 'independent'>): string {
  return `랜덤 선택 ${p.count}개${p.independent ? ' (독립시행)' : ''}`
}

// ---- 최근 기록 (이 기기에만) ----

export type HistoryEntry =
  | { id: string; at: number; kind: 'dice'; roll: DiceRoll }
  | { id: string; at: number; kind: 'coc'; coc: CocResult }
  /** 직접 입력을 시행 횟수 2회 이상으로 굴린 것 (2026-12-06) */
  | { id: string; at: number; kind: 'multi'; rolls: DiceRoll[] }
  /** 랜덤 선택하기 (2026-12-06) */
  | { id: string; at: number; kind: 'pick'; pick: PickResult }

export const HISTORY_KEY = 'folio-dice-history'
export const HISTORY_MAX = 10

function isRoll(x: unknown): x is DiceRoll {
  const r = x as Record<string, unknown> | undefined
  return !!r && typeof r === 'object' && typeof r.count === 'number' && typeof r.sides === 'number' && typeof r.total === 'number' && Array.isArray(r.rolls) &&
    ['mul', 'add', 'sum'].every((k) => r[k] === undefined || typeof r[k] === 'number')
}

function isEntry(x: unknown): x is HistoryEntry {
  if (!x || typeof x !== 'object') return false
  const e = x as Record<string, unknown>
  if (typeof e.id !== 'string' || typeof e.at !== 'number') return false
  if (e.kind === 'dice') return isRoll(e.roll)
  if (e.kind === 'pick') {
    const p = e.pick as Record<string, unknown> | undefined
    return !!p && typeof p.count === 'number' && typeof p.independent === 'boolean' && Array.isArray(p.picks) && p.picks.every((x) => typeof x === 'string')
  }
  if (e.kind === 'multi') return Array.isArray(e.rolls) && e.rolls.length > 0 && e.rolls.every(isRoll)
  if (e.kind === 'coc') {
    const c = e.coc as Record<string, unknown> | undefined
    return !!c && typeof c.trials === 'number' && Array.isArray(c.rows) && Array.isArray(c.extra)
  }
  return false
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const list: unknown = JSON.parse(raw)
    return Array.isArray(list) ? list.filter(isEntry).slice(0, HISTORY_MAX) : []
  } catch {
    return []
  }
}

export function saveHistory(list: HistoryEntry[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(HISTORY_KEY)
    else localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX)))
  } catch {
    // 저장 공간을 못 쓰면 이번 화면에서만 기억
  }
}

export function pushHistory(list: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...list].slice(0, HISTORY_MAX)
}

export function cocLabel(c: Pick<CocResult, 'trials' | 'backstory'>): string {
  return `탐사자 만들기 ${c.trials}회${c.backstory ? ' · 백스토리 포함' : ''}`
}
