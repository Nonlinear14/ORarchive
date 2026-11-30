import { describe, expect, it } from 'vitest'
import { evaluate, FormulaError, parseFormula, type FormulaEnv, type RuleTable, type Value } from './formula'

const tables: Record<string, RuleTable> = {
  db: {
    match: 'range',
    columns: ['min', 'max', 'db', 'build'],
    rows: [
      [2, 64, '-2', -2],
      [65, 84, '-1', -1],
      [85, 124, '0', 0],
      [125, '', '+1D4', 1],
    ],
  },
  names: {
    match: 'exact',
    columns: ['k', 'v'],
    rows: [
      ['a', '가'],
      ['b', '나'],
    ],
  },
}

function env(vars: Record<string, Value>, lists: Record<string, Record<string, Value>[]> = {}, local: Record<string, Value> = {}): FormulaEnv {
  return {
    get: (n) => vars[n],
    local: (n) => local[n],
    list: (l, f) => lists[l]?.map((r) => r[f] as string | number),
    count: (l) => lists[l]?.length,
    table: (n) => tables[n],
  }
}

const run = (src: string, e = env({})) => evaluate(parseFormula(src), e)

describe('계산식', () => {
  it('사칙 · 우선순위 · 괄호 · 부호', () => {
    expect(run('1 + 2 * 3')).toBe(7)
    expect(run('(1 + 2) * 3')).toBe(9)
    expect(run('-2 * -3')).toBe(6)
    expect(run('7 % 3')).toBe(1)
    expect(run('10 / 4')).toBe(2.5)
  })

  it('이름 · 빈 칸은 0 · 숫자 글자는 숫자로', () => {
    expect(run('STR / 5', env({ STR: '60' }))).toBe(12)
    expect(run('EDU * 4', env({ EDU: '' }))).toBe(0)
    expect(run('FLOOR((CON + SIZ) / 10)', env({ CON: 55, SIZ: 60 }))).toBe(11)
  })

  it('비교 · 조건 · 논리', () => {
    expect(run('IF(DEX < SIZ && STR < SIZ, 7, IF(DEX > SIZ && STR > SIZ, 9, 8))', env({ DEX: 50, STR: 40, SIZ: 60 }))).toBe(7)
    expect(run('IF(a = "x", 1, 2)', env({ a: 'x' }))).toBe(1)
    expect(run('NOT(0) || 0')).toBe(true)
    expect(run('IF(0, 1)')).toBe('')
  })

  it('반올림은 0 에서 먼 쪽', () => {
    expect(run('ROUND(2.5)')).toBe(3)
    expect(run('ROUND(-2.5)')).toBe(-3)
    expect(run('ROUND(1.234, 2)')).toBe(1.23)
    expect(run('TRUNC(-1.7)')).toBe(-1)
  })

  it('PICK · NUM: 줄 번호로 고르고, 숫자가 아닌 값은 기본값', () => {
    const e = env({ sel: '1+3, 9 2', bad: '' }, { fx: [{ name: '가', d: '2' }, { name: '나', d: '효과' }, { name: '다', d: '3' }] })
    expect(run('JOIN(PICK(sel, fx.name), "+")', e)).toBe('가+다+나')
    expect(run('SUM(NUM(PICK(sel, fx.d)))', e)).toBe(5)
    expect(run('COUNT(PICK(bad, fx.name))', e)).toBe(0)
    expect(run('NUM("x", 7)', e)).toBe(7)
    expect(run('NUM(" 4 ")', e)).toBe(4)
  })

  it('INLIST: 쉼표로 나눈 글에 이름이 있는지', () => {
    const e = env({ fear: '소각, 연심 ，죽 음、꿈', none: '' })
    expect(run('INLIST(fear, "소각")', e)).toBe(true)
    expect(run('INLIST(fear, "연심")', e)).toBe(true)
    expect(run('INLIST(fear, "죽음")', e)).toBe(true)
    expect(run('INLIST(fear, "꿈")', e)).toBe(true)
    expect(run('INLIST(fear, "소")', e)).toBe(false)
    expect(run('INLIST(none, "소각")', e)).toBe(false)
    expect(run('INLIST(fear, "")', e)).toBe(false)
    expect(run('INLIST(w.name, "총")', env({}, { w: [{ name: '칼' }, { name: '총, 활' }] }))).toBe(true)
  })

  it('글자 잇기 · CONCAT · JOIN', () => {
    expect(run('"CC<=" & skill', env({ skill: 55 }))).toBe('CC<=55')
    expect(run('CONCAT("a", 1, "b")')).toBe('a1b')
    expect(run('JOIN(w.name, "/")', env({}, { w: [{ name: '칼' }, { name: '' }, { name: '총' }] }))).toBe('칼/총')
  })

  it('목록: SUM · COUNT · @칸', () => {
    const e = env({}, { skills: [{ p: 10 }, { p: 5 }, { p: '' }] }, { p: 7 })
    expect(run('SUM(skills.p)', e)).toBe(15)
    expect(run('COUNT(skills)', e)).toBe(3)
    expect(run('@p * 2', e)).toBe(14)
    expect(run('MAX(skills.p, 20)', e)).toBe(20)
  })

  it('표 찾기: 구간 · 같은 값 · INDEX', () => {
    expect(run('LOOKUP("db", STR + SIZ, "db")', env({ STR: 50, SIZ: 50 }))).toBe('0')
    expect(run('LOOKUP("db", 200, "build")')).toBe(1)
    expect(run('LOOKUP("db", 1, "db")')).toBe('')
    expect(run('LOOKUP("names", "b", 2)')).toBe('나')
    expect(run('INDEX("names", 1, "v")')).toBe('가')
  })

  it('잘못된 식 · 값은 FormulaError', () => {
    expect(() => parseFormula('1 +')).toThrow(FormulaError)
    expect(() => parseFormula('EVAL(1)')).toThrow('모르는 함수')
    expect(() => parseFormula('"abc')).toThrow(FormulaError)
    expect(() => run('1 / 0')).toThrow('0 으로')
    expect(() => run('x + 1')).toThrow('모르는 이름')
    expect(() => run('a + 1', env({ a: '칼' }))).toThrow('숫자가 아니에요')
    expect(() => run('LOOKUP("none", 1)')).toThrow('모르는 표')
  })

  it('한글 이름도 쓴다', () => {
    expect(run('근력 + 크기', env({ 근력: 50, 크기: 60 }))).toBe(110)
  })
})
