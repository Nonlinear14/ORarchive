import { describe, expect, it } from 'vitest'
import { pageCount, pageItems } from './pagination'

describe('목록 쪽 번호', () => {
  it('12개씩 — 없어도 1쪽', () => {
    expect([0, 1, 12, 13, 24, 25].map((n) => pageCount(n))).toEqual([1, 1, 1, 2, 2, 3])
  })

  it('5쪽까지는 모두 보인다', () => {
    expect(pageItems(1, 1)).toEqual([1])
    expect(pageItems(3, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('5쪽이 넘으면 1 2 ••• 현재 ••• 끝-1 끝 (붙거나 이미 보이면 그쪽 ••• 는 빼기)', () => {
    expect(pageItems(5, 10)).toEqual([1, 2, 'gap', 5, 'gap', 9, 10])
    expect(pageItems(1, 10)).toEqual([1, 2, 'gap', 9, 10])
    expect(pageItems(2, 10)).toEqual([1, 2, 'gap', 9, 10])
    expect(pageItems(10, 10)).toEqual([1, 2, 'gap', 9, 10])
    expect(pageItems(3, 10)).toEqual([1, 2, 3, 'gap', 9, 10])
    expect(pageItems(8, 10)).toEqual([1, 2, 'gap', 8, 9, 10])
    expect(pageItems(3, 6)).toEqual([1, 2, 3, 'gap', 5, 6])
    expect(pageItems(4, 6)).toEqual([1, 2, 'gap', 4, 5, 6])
  })
})
