import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'
import {
  characterContent,
  newCharacterContent,
  readSummary,
  resolveCharacter,
  ruleChipColors,
  ruleChipVars,
  setFieldValue,
  summarize,
  type CharacterProfile,
  type ScenarioRecord,
} from './model'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const PALETTE = ['#336699', '#aa2244', '#00aa00']

function profileOf(palette: string[] = PALETTE): CharacterProfile {
  const v = resolveCharacter(newCharacterContent(), '')
  return { ...setFieldValue(setFieldValue(v.profile, 'name', '한서윤'), 'color', '#4a5a8c'), palette }
}
const rec = (id: string, rule: string): ScenarioRecord => ({ id, title: `시나리오 ${id}`, rule, start: '', end: '', growth: '', link: '' })

describe('룰 칩 색 (2026-12-11)', () => {
  it('팔레트를 룰마다 돌아가며, 같은 룰(띄어쓰기 · 대소문자 무시)은 같은 색, 시트 룰이 먼저', () => {
    // 기록은 새것이 앞 (먼저 적은 a 가 맨 뒤)
    const scenarios = [rec('f', ''), rec('e', '마기카로기아'), rec('d', '시노비가미'), rec('c', 'doublecross'), rec('b', 'Double Cross'), rec('a', '인세인')]
    const colors = ruleChipColors({ profile: profileOf(), scenarios, rules: ['크툴루의 부름'] })
    expect(colors).toEqual({
      크툴루의부름: '#336699',
      인세인: '#aa2244',
      doublecross: '#00aa00',
      시노비가미: '#336699',
      마기카로기아: '#aa2244',
    })
    // 고른 색이 없으면 테마색 하나로
    expect(Object.values(ruleChipColors({ profile: profileOf([]), scenarios, rules: [] }))).toEqual(['#4a5a8c', '#4a5a8c', '#4a5a8c', '#4a5a8c'])
  })

  it('요약에 저장하고, 읽을 때 색이 아닌 값은 뺀다 · 예전 요약은 빈 값', () => {
    const s = summarize({ profile: profileOf(), scenarios: [rec('a', '인세인')], rules: [] })
    expect(s.ruleColors).toEqual({ 인세인: '#336699' })
    expect(readSummary({ ...s, ruleColors: { 인세인: '#336699', x: 'red', y: 3 } }, '한서윤').ruleColors).toEqual({ 인세인: '#336699' })
    expect(readSummary({ name: '예전' }, '예전').ruleColors).toEqual({})
  })

  it('칩 글자는 바탕에 맞춰 잘 보이게 (라이트 · 다크)', () => {
    const v = ruleChipVars('#ffee00')
    expect(v['--rc-text-l']).not.toBe('#ffee00')
    expect(v['--rc-bg-l']).toMatch(/^#[0-9a-f]{6}$/)
    expect(v['--rc-text-d']).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('시나리오 기록: 룰은 직접 입력(목록 없음), 칩은 그 캐릭터 팔레트 색', async () => {
    const fake = createFakeSupabase()
    const content = characterContent({}, { profile: profileOf(), scenarios: [rec('a', '인세인')], rules: [] })
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('tab', { name: '시나리오 기록' }))
    const chip = screen.getByText('인세인')
    expect(chip).toHaveClass('rule-chip-color')
    expect(chip.style.getPropertyValue('--rc-bg-l')).toBe(ruleChipVars('#336699')['--rc-bg-l'])

    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('button', { name: /기록 추가/ }))
    const input = screen.getByLabelText('룰')
    expect(input).not.toHaveAttribute('list')
    expect(document.querySelector('datalist')).toBeNull()
    fireEvent.change(screen.getByLabelText('시나리오 이름'), { target: { value: '안개 낀 도서관' } })
    fireEvent.change(input, { target: { value: '시노비가미' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    // 두 번째 룰은 두 번째 색
    const second = screen.getByText('시노비가미')
    expect(second.style.getPropertyValue('--rc-bg-l')).toBe(ruleChipVars('#aa2244')['--rc-bg-l'])
    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    await waitFor(() =>
      expect((fake.control.tables.documents as { content: { summary: { ruleColors: object } } }[])[0].content.summary.ruleColors).toEqual({
        인세인: '#336699',
        시노비가미: '#aa2244',
      }),
    )
  })

  it('캐릭터 목록의 룰 칩도 요약의 색, 예전 요약이면 테마색', async () => {
    const fake = createFakeSupabase()
    const content = characterContent({ sheets: [{ id: 's', ruleKey: 'r', rule: '인세인 구판', versions: [{ id: 'v', name: '기본', values: {} }], current: 'v' }] }, {
      profile: profileOf(),
      scenarios: [],
      rules: ['인세인 구판'],
    })
    fake.control.insertDocument({ type: 'character', title: '한서윤', content })
    const old = characterContent({}, { profile: { ...profileOf(), fields: profileOf().fields.map((f) => (f.builtin === 'name' ? { ...f, value: '예전' } : f)) }, scenarios: [], rules: ['마기카로기아'] })
    delete (old as { summary: { ruleColors?: unknown } }).summary.ruleColors
    fake.control.insertDocument({ type: 'character', title: '예전', content: old })
    renderApp('/characters', { client: fake.client })
    fireEvent.click(await screen.findByRole('radio', { name: /목록/ }))
    const table = screen.getByRole('table', { name: '캐릭터 목록' })
    expect(within(table).getByText('인세인 구판').style.getPropertyValue('--rc-bg-l')).toBe(ruleChipVars('#336699')['--rc-bg-l'])
    expect(within(table).getByText('마기카로기아').style.getPropertyValue('--rc-bg-l')).toBe(ruleChipVars('#4a5a8c')['--rc-bg-l'])
  })
})
