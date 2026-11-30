/**
 * 캐릭터 시트 계산식 (4-2, 2026-11-29).
 * 룰 파일의 data-calc · data-show 에 쓰는 작은 식 언어. eval 을 쓰지 않고 직접 읽어 계산한다.
 *
 * - 값: 숫자 · 글자 · 참/거짓 (목록 칸 모음은 값의 배열)
 * - 이름: `STR` (시트 칸 · 계산 칸 이름), `@name` (목록 한 줄 안의 칸), `weapons.dmg` (목록의 그 칸 모두)
 * - 연산: + - * / %  ·  = == != <> < <= > >=  ·  && || !  ·  & (글자 잇기)  ·  ( )
 * - 함수: IF AND OR NOT MIN MAX SUM AVG ROUND FLOOR CEIL TRUNC ABS COUNT CONCAT JOIN LOOKUP INDEX INLIST PICK NUM
 *   INLIST(글, 이름): 쉼표(, ， 、)로 나눈 글에 이름이 있으면 참 (앞뒤 · 사이 띄어쓰기 무시)
 *   PICK(글, 목록): "1+3" 처럼 적은 줄 번호(1부터, + , 띄어쓰기로 나눔)의 값들 (2026-11-30)
 *   NUM(값, 기본값): 숫자로 읽을 수 없으면 기본값(없으면 0) — 목록이면 하나씩
 */

export type Scalar = number | string | boolean
export type Value = Scalar | Scalar[]

export class FormulaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FormulaError'
  }
}

export type Node =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'ref'; name: string; local: boolean }
  | { t: 'path'; list: string; field: string }
  | { t: 'un'; op: '-' | '!' | '+'; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[] }

type Token = { k: 'num'; v: number } | { k: 'str'; v: string } | { k: 'id'; v: string; local: boolean } | { k: 'op'; v: string }

const IDENT = /^[\p{L}_][\p{L}\p{N}_]*/u
const OPS = ['<=', '>=', '<>', '!=', '==', '&&', '||', '=', '<', '>', '+', '-', '*', '/', '%', '&', '!', '(', ')', ',']

function tokenize(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) {
      i += 1
      continue
    }
    const num = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i))
    if (num) {
      out.push({ k: 'num', v: Number(num[0]) })
      i += num[0].length
      continue
    }
    if (ch === '"' || ch === "'") {
      const end = src.indexOf(ch, i + 1)
      if (end < 0) throw new FormulaError('따옴표가 닫히지 않았어요')
      out.push({ k: 'str', v: src.slice(i + 1, end) })
      i = end + 1
      continue
    }
    const local = ch === '@'
    const id = IDENT.exec(src.slice(local ? i + 1 : i))
    if (id) {
      let name = id[0]
      let j = i + (local ? 1 : 0) + name.length
      // 목록.칸
      const dot = !local && src[j] === '.' ? IDENT.exec(src.slice(j + 1)) : null
      if (dot) {
        name = `${name}.${dot[0]}`
        j += 1 + dot[0].length
      }
      out.push({ k: 'id', v: name, local })
      i = j
      continue
    }
    if (local) throw new FormulaError('@ 뒤에 칸 이름이 필요해요')
    const op = OPS.find((o) => src.startsWith(o, i))
    if (!op) throw new FormulaError(`알 수 없는 글자: ${ch}`)
    out.push({ k: 'op', v: op })
    i += op.length
  }
  return out
}

const LEVELS: string[][] = [['||'], ['&&'], ['=', '==', '!=', '<>', '<', '<=', '>', '>='], ['&'], ['+', '-'], ['*', '/', '%']]

export function parseFormula(src: string): Node {
  if (src.length > 2000) throw new FormulaError('식이 너무 길어요')
  const tokens = tokenize(src)
  let pos = 0
  const peek = () => tokens[pos]
  const isOp = (v: string) => {
    const t = peek()
    return !!t && t.k === 'op' && t.v === v
  }
  const expect = (v: string) => {
    if (!isOp(v)) throw new FormulaError(`'${v}' 가 필요해요`)
    pos += 1
  }
  let depth = 0
  const level = (n: number): Node => {
    if (n === LEVELS.length) return unary()
    let a = level(n + 1)
    for (;;) {
      const t = peek()
      if (!t || t.k !== 'op' || !LEVELS[n].includes(t.v)) return a
      pos += 1
      a = { t: 'bin', op: t.v, a, b: level(n + 1) }
    }
  }
  const unary = (): Node => {
    const t = peek()
    if (t && t.k === 'op' && (t.v === '-' || t.v === '!' || t.v === '+')) {
      pos += 1
      return { t: 'un', op: t.v, a: unary() }
    }
    return primary()
  }
  const primary = (): Node => {
    const t = peek()
    if (!t) throw new FormulaError('식이 중간에 끝났어요')
    pos += 1
    if (t.k === 'num') return { t: 'num', v: t.v }
    if (t.k === 'str') return { t: 'str', v: t.v }
    if (t.k === 'op') {
      if (t.v !== '(') throw new FormulaError(`'${t.v}' 가 올 자리가 아니에요`)
      if (++depth > 50) throw new FormulaError('괄호가 너무 깊어요')
      const inner = level(0)
      expect(')')
      depth -= 1
      return inner
    }
    if (isOp('(')) {
      pos += 1
      const fn = t.v.toUpperCase()
      if (t.local || t.v.includes('.') || !FUNCTIONS.has(fn)) throw new FormulaError(`모르는 함수: ${t.v}`)
      const args: Node[] = []
      if (!isOp(')')) {
        for (;;) {
          args.push(level(0))
          if (isOp(',')) {
            pos += 1
            continue
          }
          break
        }
      }
      expect(')')
      return { t: 'call', fn, args }
    }
    if (!t.local && t.v.includes('.')) {
      const [list, field] = t.v.split('.')
      return { t: 'path', list, field }
    }
    const upper = t.v.toUpperCase()
    if (!t.local && (upper === 'TRUE' || upper === 'FALSE')) return { t: 'num', v: upper === 'TRUE' ? 1 : 0 }
    return { t: 'ref', name: t.v, local: t.local }
  }
  const node = level(0)
  if (pos < tokens.length) throw new FormulaError('식 끝에 남은 글자가 있어요')
  return node
}

export const FUNCTIONS = new Set([
  'IF',
  'AND',
  'OR',
  'NOT',
  'MIN',
  'MAX',
  'SUM',
  'AVG',
  'ROUND',
  'FLOOR',
  'CEIL',
  'TRUNC',
  'ABS',
  'COUNT',
  'CONCAT',
  'JOIN',
  'LOOKUP',
  'INDEX',
  'INLIST',
  'PICK',
  'NUM',
])

/** 식이 쓰는 이름 (검사용) */
export function formulaRefs(node: Node): { refs: { name: string; local: boolean }[]; paths: { list: string; field: string }[]; tables: Node[] } {
  const refs: { name: string; local: boolean }[] = []
  const paths: { list: string; field: string }[] = []
  const tables: Node[] = []
  const walk = (n: Node) => {
    if (n.t === 'ref') refs.push({ name: n.name, local: n.local })
    else if (n.t === 'path') paths.push({ list: n.list, field: n.field })
    else if (n.t === 'un') walk(n.a)
    else if (n.t === 'bin') {
      walk(n.a)
      walk(n.b)
    } else if (n.t === 'call') {
      if ((n.fn === 'LOOKUP' || n.fn === 'INDEX') && n.args[0]) tables.push(n.args[0])
      if (n.fn === 'COUNT' && n.args.length === 1 && n.args[0].t === 'ref' && !n.args[0].local) {
        // COUNT(목록) 은 목록 이름
        paths.push({ list: n.args[0].name, field: '' })
        n.args.slice(1).forEach(walk)
        return
      }
      n.args.forEach((a, i) => {
        if ((n.fn === 'LOOKUP' || n.fn === 'INDEX') && i === 0 && a.t === 'str') return
        walk(a)
      })
    }
  }
  walk(node)
  return { refs, paths, tables }
}

export interface RuleTable {
  /** exact: 첫 열이 같은 줄, range: 첫 열 ≤ 값 ≤ 둘째 열인 줄 (빈 칸은 끝없음) */
  match: 'exact' | 'range'
  columns: string[]
  rows: Scalar[][]
}

export interface FormulaEnv {
  /** 이름 → 값 (모르는 이름이면 undefined) */
  get(name: string): Value | undefined
  /** @이름 (목록 한 줄 안) */
  local?(name: string): Value | undefined
  /** 목록의 그 칸 모두 (모르는 목록이면 undefined) */
  list(list: string, field: string): Scalar[] | undefined
  count(list: string): number | undefined
  table(name: string): RuleTable | undefined
}

// ---------- 값 다루기 ----------

export function toNumber(v: Value): number {
  if (Array.isArray(v)) throw new FormulaError('목록은 숫자로 쓸 수 없어요')
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const s = v.trim()
  if (s === '') return 0
  const n = Number(s)
  if (Number.isNaN(n)) throw new FormulaError(`숫자가 아니에요: ${s.slice(0, 20)}`)
  return n
}

export function toText(v: Value): string {
  if (Array.isArray(v)) return v.map(toText).join(', ')
  if (typeof v === 'boolean') return v ? '1' : '0'
  if (typeof v === 'number') return formatNumber(v)
  return v
}

export function truthy(v: Value): boolean {
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v !== 0
  const s = v.trim().toLowerCase()
  return s !== '' && s !== '0' && s !== 'false'
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '#오류'
  if (Number.isInteger(n)) return String(n)
  return String(Math.round(n * 100) / 100)
}

const numeric = (v: Value) => {
  if (Array.isArray(v)) return false
  if (typeof v !== 'string') return true
  return v.trim() !== '' && !Number.isNaN(Number(v.trim()))
}

function compare(op: string, a: Value, b: Value): boolean {
  let c: number
  if (numeric(a) && numeric(b)) c = toNumber(a) - toNumber(b)
  else c = toText(a).localeCompare(toText(b))
  switch (op) {
    case '=':
    case '==':
      return c === 0
    case '!=':
    case '<>':
      return c !== 0
    case '<':
      return c < 0
    case '<=':
      return c <= 0
    case '>':
      return c > 0
    default:
      return c >= 0
  }
}

/** 반 올림 (0.5 는 0 에서 먼 쪽) */
function roundAway(n: number, digits: number): number {
  const f = 10 ** digits
  return (Math.sign(n) * Math.round(Math.abs(n) * f)) / f
}

const flat = (vals: Value[]): Scalar[] => vals.flatMap((v) => (Array.isArray(v) ? v : [v]))

function tableName(node: Node, env: FormulaEnv): RuleTable {
  const name = node.t === 'str' ? node.v : node.t === 'ref' && !node.local ? node.name : ''
  const table = name ? env.table(name) : undefined
  if (!table) throw new FormulaError(`모르는 표: ${name}`)
  return table
}

function column(table: RuleTable, v: Value): number {
  if (typeof v === 'string' && !numeric(v)) {
    const i = table.columns.indexOf(v)
    if (i < 0) throw new FormulaError(`표에 없는 열: ${v}`)
    return i
  }
  const i = Math.trunc(toNumber(v)) - 1
  if (i < 0 || i >= table.columns.length) throw new FormulaError('표의 열 번호가 범위를 벗어났어요')
  return i
}

export function evaluate(node: Node, env: FormulaEnv): Value {
  switch (node.t) {
    case 'num':
    case 'str':
      return node.v
    case 'ref': {
      const v = node.local ? env.local?.(node.name) : env.get(node.name)
      if (v === undefined) throw new FormulaError(`모르는 이름: ${node.local ? '@' : ''}${node.name}`)
      return v
    }
    case 'path': {
      const v = env.list(node.list, node.field)
      if (v === undefined) throw new FormulaError(`모르는 목록 칸: ${node.list}.${node.field}`)
      return v
    }
    case 'un': {
      const a = evaluate(node.a, env)
      if (node.op === '!') return !truthy(a)
      return node.op === '-' ? -toNumber(a) : toNumber(a)
    }
    case 'bin': {
      if (node.op === '&&') return truthy(evaluate(node.a, env)) && truthy(evaluate(node.b, env))
      if (node.op === '||') return truthy(evaluate(node.a, env)) || truthy(evaluate(node.b, env))
      const a = evaluate(node.a, env)
      const b = evaluate(node.b, env)
      switch (node.op) {
        case '&':
          return toText(a) + toText(b)
        case '+':
          return toNumber(a) + toNumber(b)
        case '-':
          return toNumber(a) - toNumber(b)
        case '*':
          return toNumber(a) * toNumber(b)
        case '/': {
          const d = toNumber(b)
          if (d === 0) throw new FormulaError('0 으로 나눌 수 없어요')
          return toNumber(a) / d
        }
        case '%': {
          const d = toNumber(b)
          if (d === 0) throw new FormulaError('0 으로 나눌 수 없어요')
          return toNumber(a) % d
        }
        default:
          return compare(node.op, a, b)
      }
    }
    case 'call':
      return call(node, env)
  }
}

function call(node: Extract<Node, { t: 'call' }>, env: FormulaEnv): Value {
  const { fn, args } = node
  const need = (min: number, max = min) => {
    if (args.length < min || args.length > max) throw new FormulaError(`${fn} 에 넣는 값의 수가 맞지 않아요`)
  }
  const ev = (i: number) => evaluate(args[i], env)
  const nums = () => flat(args.map((a) => evaluate(a, env))).map(toNumber)
  switch (fn) {
    case 'IF':
      need(2, 3)
      return truthy(ev(0)) ? ev(1) : args[2] ? ev(2) : ''
    case 'AND':
      return args.every((a) => truthy(evaluate(a, env)))
    case 'OR':
      return args.some((a) => truthy(evaluate(a, env)))
    case 'NOT':
      need(1)
      return !truthy(ev(0))
    case 'MIN': {
      const n = nums()
      return n.length ? Math.min(...n) : 0
    }
    case 'MAX': {
      const n = nums()
      return n.length ? Math.max(...n) : 0
    }
    case 'SUM':
      return nums().reduce((s, n) => s + n, 0)
    case 'AVG': {
      const n = nums()
      return n.length ? n.reduce((s, x) => s + x, 0) / n.length : 0
    }
    case 'ROUND':
      need(1, 2)
      return roundAway(toNumber(ev(0)), args[1] ? Math.trunc(toNumber(ev(1))) : 0)
    case 'FLOOR':
      need(1)
      return Math.floor(toNumber(ev(0)))
    case 'CEIL':
      need(1)
      return Math.ceil(toNumber(ev(0)))
    case 'TRUNC':
      need(1)
      return Math.trunc(toNumber(ev(0)))
    case 'ABS':
      need(1)
      return Math.abs(toNumber(ev(0)))
    case 'COUNT': {
      need(1)
      const a = args[0]
      if (a.t === 'ref' && !a.local) {
        const n = env.count(a.name)
        if (n !== undefined) return n
      }
      const v = ev(0)
      return Array.isArray(v) ? v.filter((x) => toText(x).trim() !== '').length : toText(v).trim() ? 1 : 0
    }
    case 'CONCAT':
      return args.map((a) => toText(evaluate(a, env))).join('')
    case 'JOIN': {
      need(1, 2)
      const v = ev(0)
      const sep = args[1] ? toText(ev(1)) : ', '
      return (Array.isArray(v) ? v : [v])
        .map(toText)
        .filter((s) => s.trim() !== '')
        .join(sep)
    }
    case 'LOOKUP': {
      need(2, 3)
      const table = tableName(args[0], env)
      const key = ev(1)
      const col = args[2] ? column(table, ev(2)) : table.columns.length - 1
      const row = table.rows.find((r) => {
        if (table.match === 'range') {
          const lo = r[0]
          const hi = r[1]
          const n = toNumber(key)
          return (lo === '' || n >= toNumber(lo)) && (hi === '' || n <= toNumber(hi))
        }
        return compare('=', r[0], key)
      })
      return row ? (row[col] ?? '') : ''
    }
    case 'INDEX': {
      need(3)
      const table = tableName(args[0], env)
      const r = Math.trunc(toNumber(ev(1))) - 1
      if (r < 0 || r >= table.rows.length) throw new FormulaError('표의 줄 번호가 범위를 벗어났어요')
      return table.rows[r][column(table, ev(2))] ?? ''
    }
    case 'INLIST': {
      need(2)
      const norm = (x: string) => x.replace(/\s+/g, '')
      const target = norm(toText(ev(1)))
      if (!target) return false
      const v = ev(0)
      return (Array.isArray(v) ? v : [v]).some((item) =>
        toText(item)
          .split(/[,，、]/)
          .some((part) => norm(part) === target),
      )
    }
    case 'PICK': {
      need(2)
      const v = ev(1)
      const arr = Array.isArray(v) ? v : [v]
      return toText(ev(0))
        .split(/[+,，\s]+/)
        .filter((t) => /^\d+$/.test(t))
        .map((t) => Number(t) - 1)
        .filter((i) => i >= 0 && i < arr.length)
        .map((i) => arr[i])
    }
    case 'NUM': {
      need(1, 2)
      const fallback = args[1] ? toNumber(ev(1)) : 0
      const one = (x: Scalar): number => {
        if (typeof x === 'number') return x
        if (typeof x === 'boolean') return x ? 1 : 0
        const t = x.trim()
        const n = Number(t)
        return t === '' || Number.isNaN(n) ? fallback : n
      }
      const v = ev(0)
      return Array.isArray(v) ? v.map(one) : one(v)
    }
    default:
      throw new FormulaError(`모르는 함수: ${fn}`)
  }
}
