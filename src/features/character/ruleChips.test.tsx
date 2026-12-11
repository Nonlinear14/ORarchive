import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'
import { characterContent, newCharacterContent, resolveCharacter, ruleChipVars, setFieldValue, type ScenarioRecord } from './model'
import { findOwnedRule, readOwnedRules, splitSupplements, type OwnedRule } from './ownedRules'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

type Fake = ReturnType<typeof createFakeSupabase>
const owned = (name: string, color: string, supplements: string[] = []): OwnedRule => ({ id: `rule-${name}`, name, supplements, color, updatedAt: '2026-12-10T00:00:00Z' })

/** 내 룰이 저장된 계정 */
function withOwned(fake: Fake, rules: OwnedRule[]) {
  fake.control.tables.profiles.push({ id: 'user-1', nickname: '기록자', avatar_url: null, access_granted: true, prefs: { rules }, created_at: '', updated_at: '' })
}
const savedRules = (fake: Fake) => readOwnedRules((fake.control.tables.profiles[0] as { prefs?: unknown }).prefs)

const rec = (id: string, rule: string): ScenarioRecord => ({ id, title: `시나리오 ${id}`, rule, start: '', end: '', growth: '', link: '' })
function character(rules: string[], extra: Record<string, unknown> = {}) {
  const v = resolveCharacter(newCharacterContent(), '')
  return characterContent(extra, {
    profile: setFieldValue(v.profile, 'name', '한서윤'),
    scenarios: rules.map((r, i) => rec(`s${i}`, r)),
    rules: Array.isArray(extra.sheets) ? (extra.sheets as { rule: string }[]).map((s) => s.rule) : [],
  })
}

describe('내 룰 (2026-12-11)', () => {
  it('저장 값 읽기 · 서플리먼트 나누기 · 이름으로 찾기', () => {
    const rules = readOwnedRules({
      rules: [owned('인세인', 'r1'), owned('인 세 인', 'r2'), { id: 'x', name: '', color: 'r1' }, { id: 'y', name: 'DX', color: 'red', supplements: ['IC', 3, ' '] }],
    })
    expect(rules.map((r) => [r.name, r.color, r.supplements])).toEqual([
      ['인세인', 'r1', []],
      ['DX', 'r6', ['IC']],
    ])
    expect(splitSupplements(' IC, EA ,, IC,LM ')).toEqual(['IC', 'EA', 'LM'])
    expect(findOwnedRule(rules, 'dx')?.name).toBe('DX')
    expect(readOwnedRules(null)).toEqual([])
  })

  it('내 룰 관리: 추가(서플리먼트 · 직접 고른 색) · 같은 이름 막기 · 색은 수정에서 · 수정 · 삭제, 계정에 저장', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: false }
    renderApp('/settings/rules', { client: fake.client })
    expect(await screen.findByText('아직 적어 둔 룰이 없어요. 가지고 있는 룰을 추가해 보세요.')).toBeInTheDocument()
    // 사이드바에 다시 보이고, 관리자가 아니면 룰 파일 칸은 없다
    expect(screen.getByRole('link', { name: '내 룰 관리' })).toBeInTheDocument()
    await waitFor(() => expect(fake.control.rpcCalls).toContain('my_sheet_policy'))
    expect(screen.queryByText('룰 파일 (관리자)')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /룰 추가/ }))
    fireEvent.change(screen.getByLabelText('룰 이름'), { target: { value: '더블크로스 3rd' } })
    fireEvent.change(screen.getByLabelText('서플리먼트'), { target: { value: 'IC, EA, LM, IA' } })
    const picker = document.querySelector<HTMLInputElement>('.rule-color-picker input[type=color]')!
    fireEvent.click(screen.getByRole('button', { name: '색 직접 고르기' }))
    fireEvent.change(picker, { target: { value: '#aa3366' } })
    expect(screen.getByRole('img', { name: '직접 고른 색 #aa3366' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(await screen.findByText('더블크로스 3rd 룰을 추가했어요.')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('더블크로스 3rd')).toHaveClass('rule-chip-color')
    // 서플리먼트는 모두 보인다 (+n 없음, 2026-12-11)
    expect(within(table).getByText('IC, EA, LM, IA')).toBeInTheDocument()
    expect(within(table).queryByText('+2')).not.toBeInTheDocument()
    expect(savedRules(fake)).toEqual([expect.objectContaining({ name: '더블크로스 3rd', supplements: ['IC', 'EA', 'LM', 'IA'], color: '#aa3366' })])

    // 같은 이름(띄어쓰기 · 대소문자 무시)은 막는다
    fireEvent.click(screen.getByRole('button', { name: /룰 추가/ }))
    fireEvent.change(screen.getByLabelText('룰 이름'), { target: { value: '더블크로스3RD' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(screen.getByText('이미 있는 룰이에요.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('룰 이름'), { target: { value: '인세인' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(savedRules(fake).map((r) => r.name)).toEqual(['인세인', '더블크로스 3rd']))

    // 칩 색 칸은 지금 색 동그라미만 (색 바꾸기 버튼 없음)
    expect(within(table).queryByRole('button', { name: '색 바꾸기' })).not.toBeInTheDocument()
    expect(within(table).getByRole('img', { name: '더블크로스 3rd 칩 색' })).toHaveStyle({ background: '#aa3366' })

    // 색은 수정에서 (프리셋)
    fireEvent.click(within(table).getByRole('button', { name: '인세인 수정' }))
    fireEvent.click(screen.getByRole('radio', { name: '빨강' }))
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(within(table).getByText('인세인')).toHaveClass('rule-tone-1'))
    expect(within(table).getByRole('img', { name: '인세인 칩 색' })).toHaveClass('rule-tone-1')
    expect(savedRules(fake)[0].color).toBe('r1')

    // 수정 (마우스를 올린 줄의 수정 아이콘)
    fireEvent.click(within(table).getByRole('button', { name: '인세인 수정' }))
    fireEvent.change(screen.getByLabelText('룰 이름'), { target: { value: '인세인 대형판' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(savedRules(fake)[0].name).toBe('인세인 대형판'))

    // 삭제 (확인 창)
    fireEvent.click(within(table).getByRole('button', { name: '인세인 대형판 삭제' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: '룰을 지울까요?' })).getByRole('button', { name: '지우기' }))
    await waitFor(() => expect(savedRules(fake).map((r) => r.name)).toEqual(['더블크로스 3rd']))
  })

  it('시트가 열려 있으면(관리자) 아래에 룰 파일 칸', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: true }
    renderApp('/settings/rules', { client: fake.client })
    expect(await screen.findByText('룰 파일 (관리자)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /룰 파일 등록/ })).toBeInTheDocument()
  })

  it('시나리오 기록: 내 룰 목록 + 직접 입력, 칩은 내 룰의 색(프리셋 · 직접 고른 색), 없는 룰은 회색', async () => {
    const fake = createFakeSupabase()
    withOwned(fake, [owned('인세인', 'r1'), owned('시노비가미', '#336699')])
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character(['인세인', '시노비가미', '마기카로기아']) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('tab', { name: '시나리오 기록' }))
    await waitFor(() => expect(screen.getByText('인세인')).toHaveClass('rule-tone-1'))
    expect(screen.getByText('시노비가미')).toHaveClass('rule-chip-color')
    expect(screen.getByText('시노비가미').style.getPropertyValue('--rc-bg-l')).toBe(ruleChipVars('#336699')['--rc-bg-l'])
    expect(screen.getByText('마기카로기아')).toHaveClass('tone-neutral')

    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('button', { name: /기록 추가/ }))
    const input = screen.getByLabelText('룰')
    const list = document.getElementById(input.getAttribute('list')!)!
    expect([...list.querySelectorAll('option')].map((o) => o.value)).toEqual(['인세인', '시노비가미'])
  })

  it('캐릭터 목록의 룰 칩도 내 룰의 색', async () => {
    const fake = createFakeSupabase()
    withOwned(fake, [owned('인세인 구판', 'r3')])
    // 목록의 룰은 시나리오 기록에서 센다 — 시트 룰(시트 룰)은 보이지 않는다
    const sheets = [{ id: 'a', ruleKey: 'a', rule: '시트 룰', versions: [{ id: 'v', name: '기본', values: {} }], current: 'v' }]
    fake.control.insertDocument({ type: 'character', title: '한서윤', content: character(['인세인 구판', '모르는 룰', '인세인구판'], { sheets }) })
    renderApp('/characters', { client: fake.client })
    fireEvent.click(await screen.findByRole('radio', { name: /목록/ }))
    const table = screen.getByRole('table', { name: '캐릭터 목록' })
    await waitFor(() => expect(within(table).getByText('인세인 구판')).toHaveClass('rule-tone-3'))
    expect(within(table).getByText('모르는 룰')).toHaveClass('tone-neutral')
    expect(within(table).queryByText('시트 룰')).not.toBeInTheDocument()
  })
})
