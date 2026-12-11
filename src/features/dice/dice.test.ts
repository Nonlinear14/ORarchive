import { beforeEach, describe, expect, it } from 'vitest'
import {
  calcText,
  checkDiceInput,
  checkPickInput,
  clampTrials,
  compare,
  cryptoRng,
  diceLabel,
  HISTORY_KEY,
  HISTORY_MAX,
  loadHistory,
  multiLabel,
  parseChoices,
  pickLabel,
  pickRandom,
  pushHistory,
  roll,
  rollCoc,
  rollTrials,
  rowMarks,
  saveHistory,
  type HistoryEntry,
  type Rng,
} from './dice'

/** 정해진 값을 차례로 돌려주는 주사위 */
const seq = (values: number[]): Rng => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('주사위 굴리기', () => {
  it('crypto 주사위는 1 ~ 면 수 사이 정수', () => {
    for (let i = 0; i < 500; i++) {
      const v = cryptoRng(6)
      expect(Number.isInteger(v) && v >= 1 && v <= 6).toBe(true)
    }
    const seen = new Set(Array.from({ length: 600 }, () => cryptoRng(4)))
    expect([...seen].sort()).toEqual([1, 2, 3, 4])
  })

  it('nDm: 각 주사위와 합계', () => {
    const r = roll(3, 6, undefined, seq([2, 4, 5]))
    expect(r).toEqual({ count: 3, sides: 6, rolls: [2, 4, 5], total: 11 })
    expect(diceLabel(r)).toBe('3D6')
  })

  it('비교 nDm>r: 합계와 비교해 성공/실패', () => {
    expect(roll(2, 6, { op: '>', target: 7 }, seq([3, 5])).compare).toEqual({ op: '>', target: 7, ok: true })
    expect(roll(2, 6, { op: '≤', target: 7 }, seq([3, 5])).compare?.ok).toBe(false)
    expect(diceLabel(roll(1, 100, { op: '≤', target: 45 }, seq([12])))).toBe('1D100≤45')
    expect([compare(5, '<', 6), compare(6, '=', 6), compare(6, '≥', 6), compare(5, '≥', 6), compare(7, '>', 7)]).toEqual([true, true, true, false, false])
  })

  it('곱하기 · 더하기: (합계 × a) + b, 비교도 그 값으로, ×1 · +0 은 적지 않음 (2026-12-11)', () => {
    const r = roll(3, 6, { op: '≥', target: 50 }, seq([2, 4, 5]), { mul: 5, add: 2 })
    expect(r).toMatchObject({ rolls: [2, 4, 5], sum: 11, mul: 5, add: 2, total: 57, compare: { ok: true } })
    expect(diceLabel(r)).toBe('3D6×5+2≥50')
    expect(calcText(r)).toBe('11 × 5 + 2')
    const neg = roll(1, 6, undefined, seq([4]), { mul: 1, add: -3 })
    expect(neg).toEqual({ count: 1, sides: 6, rolls: [4], total: 1, add: -3, sum: 4 })
    expect(diceLabel(neg)).toBe('1D6-3')
    expect(calcText(neg)).toBe('4 − 3')
    const plain = roll(2, 6, undefined, seq([1, 2]), { mul: 1, add: 0 })
    expect(plain).toEqual({ count: 2, sides: 6, rolls: [1, 2], total: 3 })
    expect(calcText(plain)).toBeNull()
    expect(rollTrials(2, 1, 6, undefined, seq([1, 6]), { mul: 2 }).map((x) => x.total)).toEqual([2, 12])
    expect(checkDiceInput(1, 6, undefined, { mul: 0 })).toBe('×는 1~100 사이로 적어 주세요.')
    expect(checkDiceInput(1, 6, undefined, { mul: 1.5 })).toBe('×는 1~100 사이로 적어 주세요.')
    expect(checkDiceInput(1, 6, undefined, { add: 1001 })).toBe('+는 -1000~1000 사이로 적어 주세요.')
    expect(checkDiceInput(1, 6, undefined, { add: NaN })).toBe('+는 -1000~1000 사이로 적어 주세요.')
    expect(checkDiceInput(1, 6, undefined, { mul: 100, add: -1000 })).toBeNull()
  })

  it('입력 범위 검사', () => {
    expect(checkDiceInput(1, 6)).toBeNull()
    expect(checkDiceInput(0, 6)).toMatch(/주사위 수/)
    expect(checkDiceInput(101, 6)).toMatch(/주사위 수/)
    expect(checkDiceInput(2, 1)).toMatch(/면 수/)
    expect(checkDiceInput(2, 1001)).toMatch(/면 수/)
    expect(checkDiceInput(1.5, 6)).toMatch(/주사위 수/)
    expect(checkDiceInput(1, 6, NaN)).toMatch(/비교할 숫자/)
  })

  it('CoC 탐사자: 3D6×5 · (2D6+6)×5 · 백스토리 1D10, 시행 수만큼', () => {
    const c = rollCoc(2, false, seq([1]))
    expect(c.rows.map((r) => r.label)).toEqual(['근력', '건강', '크기', '민첩성', '지능', '외모', '정신력', '교육', '운'])
    expect(c.rows.find((r) => r.key === 'str')?.values).toEqual([15, 15]) // 1+1+1 = 3 → ×5
    expect(c.rows.find((r) => r.key === 'siz')?.values).toEqual([40, 40]) // (2+6) ×5
    expect(c.extra).toEqual([])
    const b = rollCoc(3, true, seq([6]))
    expect(b.rows.find((r) => r.key === 'luck')?.values).toEqual([90, 90, 90])
    expect(b.rows.find((r) => r.key === 'edu')?.values).toEqual([90, 90, 90])
    expect(b.extra.map((r) => r.label)).toEqual(['사상·신념', '중요한 사람', '의미 있는 장소', '소중한 물건', '성격'])
    expect(b.extra[0].values).toEqual([6, 6, 6])
    // 실제 주사위로도 범위 안
    const real = rollCoc(10, true)
    for (const r of real.rows) for (const v of r.values) expect(v % 5 === 0 && v >= 15 && v <= 90).toBe(true)
    for (const r of real.extra) for (const v of r.values) expect(v >= 1 && v <= 10).toBe(true)
  })

  it('줄 표시: 가장 높은 값 · 낮은 값 (같은 값은 모두), 값이 하나거나 모두 같으면 없음', () => {
    expect(rowMarks([40, 55, 80])).toEqual(['low', null, 'high'])
    expect(rowMarks([35, 45, 35])).toEqual(['low', 'high', 'low'])
    expect(rowMarks([60])).toEqual([null])
    expect(rowMarks([50, 50])).toEqual([null, null])
  })

  it('직접 입력 시행 횟수: 1~10 으로 맞추고, 같은 식을 횟수만큼', () => {
    expect(clampTrials(0, 1)).toBe(1)
    expect(clampTrials(15, 1)).toBe(10)
    expect(clampTrials(4, 1)).toBe(4)
    expect(clampTrials(2.5, 1)).toBe(1)
    expect(clampTrials(NaN, 3)).toBe(3)
    const rs = rollTrials(3, 2, 6, { op: '≥', target: 7 }, seq([1, 2, 6, 6, 3, 4]))
    expect(rs.map((r) => r.total)).toEqual([3, 12, 7])
    expect(rs.map((r) => r.compare?.ok)).toEqual([false, true, true])
    expect(rs.map((r) => r.rolls)).toEqual([[1, 2], [6, 6], [3, 4]])
    expect(multiLabel(rs)).toBe('2D6≥7 × 3회')
  })
})

describe('랜덤 선택하기', () => {
  it('쉼표로 나누고 공백 · 빈 항목 정리, 같은 글자도 별개', () => {
    expect(parseChoices(' 사과, 배 ,, 귤,사과, ')).toEqual(['사과', '배', '귤', '사과'])
    expect(parseChoices('  ,  ')).toEqual([])
  })

  it('입력 검사', () => {
    expect(checkPickInput([], 1, false)).toBe('선택지를 쉼표로 나눠 적어 주세요.')
    expect(checkPickInput(['a'], 0, false)).toBe('선택 수는 1~100 사이로 적어 주세요.')
    expect(checkPickInput(['a'], 101, true)).toBe('선택 수는 1~100 사이로 적어 주세요.')
    expect(checkPickInput(['a', 'b', 'c'], 4, false)).toBe('선택지(3개)보다 많이 고를 수 없어요.')
    expect(checkPickInput(['a', 'b', 'c'], 4, true)).toBeNull()
    expect(checkPickInput(['a'], 1, false)).toBeNull()
  })

  it('독립시행이 아니면 중복 없이, 독립시행이면 중복 가능', () => {
    const noRep = pickRandom(['a', 'b', 'c'], 3, false, seq([1, 1, 1]))
    expect(noRep.picks).toEqual(['a', 'b', 'c'])
    for (let i = 0; i < 50; i++) expect(new Set(pickRandom(['a', 'b', 'c', 'd'], 4, false).picks).size).toBe(4)
    expect(pickRandom(['a', 'b', 'c'], 3, true, seq([2, 2, 3])).picks).toEqual(['b', 'b', 'c'])
    expect(pickLabel({ count: 3, independent: true })).toBe('랜덤 선택 3개 (독립시행)')
    expect(pickLabel({ count: 2, independent: false })).toBe('랜덤 선택 2개')
  })
})

describe('최근 기록 (이 기기에만)', () => {
  beforeEach(() => localStorage.clear())
  const entry = (i: number): HistoryEntry => ({ id: `e${i}`, at: i, kind: 'dice', roll: { count: 1, sides: 6, rolls: [i % 6 + 1], total: i % 6 + 1 } })

  it('최근 10건, 새것부터', () => {
    let list: HistoryEntry[] = []
    for (let i = 0; i < 13; i++) list = pushHistory(list, entry(i))
    expect(list).toHaveLength(HISTORY_MAX)
    expect(list[0].id).toBe('e12')
    expect(list[9].id).toBe('e3')
  })

  it('저장 · 읽기 · 지우기, 깨진 값은 버림', () => {
    const multi: HistoryEntry = { id: 'm', at: 3, kind: 'multi', rolls: rollTrials(2, 1, 6) }
    const pick: HistoryEntry = { id: 'p', at: 4, kind: 'pick', pick: pickRandom(['a', 'b'], 1, false) }
    saveHistory([entry(1), { id: 'c', at: 2, kind: 'coc', coc: rollCoc(1, false) }, multi, pick])
    expect(loadHistory().map((e) => e.id)).toEqual(['e1', 'c', 'm', 'p'])
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ id: 'm2', at: 1, kind: 'multi', rolls: [] }, { id: 'm3', at: 1, kind: 'multi', rolls: [{ count: 1 }] }]))
    expect(loadHistory()).toEqual([])
    saveHistory([])
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull()
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ id: 'x' }, entry(2), 'nope']))
    expect(loadHistory().map((e) => e.id)).toEqual(['e2'])
    localStorage.setItem(HISTORY_KEY, '{not json')
    expect(loadHistory()).toEqual([])
  })
})
