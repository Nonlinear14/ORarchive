import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeSupabase, makeUser } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'
import {
  addFace,
  addField,
  characterContent,
  linkHref,
  MAX_FACES,
  newCharacterContent,
  profileAccent,
  resolveCharacter,
  setFieldValue,
  setLinkText,
  type CharacterProfile,
} from './model'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

type Fake = ReturnType<typeof createFakeSupabase>
type Row = { id: string; content: Record<string, unknown>; deleted_at: string | null }
const saved = (fake: Fake, id: string) => (fake.control.tables.documents as Row[]).find((d) => d.id === id)!.content

function profileWith(name: string, edit: (p: CharacterProfile) => CharacterProfile = (p) => p) {
  const v = resolveCharacter(newCharacterContent(), '')
  return edit(setFieldValue(setFieldValue(v.profile, 'name', name), 'saying', '오늘도 무사히.'))
}
function content(profile: CharacterProfile, extra: Record<string, unknown> = {}) {
  return characterContent(extra, { profile, scenarios: [], rules: [] })
}
const PNG = 'data:image/png;base64,iVBORw0KGgo='

describe('인적사항 모델 (2026-12-11)', () => {
  it('외부 링크 칸: 대체 텍스트를 저장하고, http · https 이고 내부망이 아닐 때만 연다', () => {
    let p = profileWith('한서윤')
    const added = addField(p, 'link')
    p = setLinkText(setFieldValue(added.profile, added.id, 'https://example.com/note'), added.id, '설정 노트')
    const back = resolveCharacter(content(p), '한서윤').profile.fields.find((f) => f.id === added.id)!
    expect(back).toMatchObject({ kind: 'link', label: '외부 링크', value: 'https://example.com/note', text: '설정 노트' })
    expect(linkHref(back)).toBe('https://example.com/note')
    expect(linkHref({ kind: 'link', value: 'javascript:alert(1)' })).toBe('')
    expect(linkHref({ kind: 'link', value: 'http://192.168.0.1/x' })).toBe('')
    expect(linkHref({ kind: 'line', value: 'https://example.com' })).toBe('')
  })

  it('표정: 최대 10개, 안전하지 않은 그림 · id 없는 표정은 읽을 때 뺀다', () => {
    let p = profileWith('한서윤')
    for (let i = 0; i < MAX_FACES + 2; i++) p = addFace(p, PNG, `표정 ${i}`)
    expect(p.faces).toHaveLength(MAX_FACES)
    const raw = { ...p, faces: [...p.faces.slice(0, 2), { id: 'bad', name: 'x', image: 'javascript:alert(1)' }, { name: 'no id', image: PNG }] }
    expect(resolveCharacter(content(raw as unknown as CharacterProfile), '한서윤').profile.faces.map((f) => f.name)).toEqual(['표정 0', '표정 1'])
  })

  it('고른 색 1~5: 항목명 · 큰 이름 · 한마디 선 · 한마디 바탕 · 테두리, 고르지 않은 자리는 예전 모양', () => {
    const plain = profileAccent(profileWith('한서윤'))
    expect(plain).toMatchObject({ line: null, frame: null, nameLight: null, quoteInk: null })
    const picked = profileAccent({ ...profileWith('한서윤'), palette: ['#ffee00', '#ff0000', '#00aa00', '#101010', '#0000ff'] })
    // 글자 색은 바탕과 대비가 낮으면 어둡게(다크는 밝게) 고친다
    expect(picked.light).not.toBe('#ffee00')
    expect(picked.nameLight).toBeTruthy()
    expect(picked.line).toBe('#00aa00')
    expect(picked.quoteLight).toBe('#101010')
    expect(picked.quoteInk).toBe('#ffffff')
    expect(picked.frame).toBe('#0000ff')
  })
})

describe('인적사항 편집 · 보기 (2026-12-11)', () => {
  it('외부 링크 추가 → 대체 텍스트 · 주소, 보기 화면에서 새 탭 링크 + 아이콘', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: content(profileWith('한서윤')) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('button', { name: /외부 링크 추가/ }))
    fireEvent.change(screen.getByLabelText('외부 링크 대체 텍스트'), { target: { value: '설정 노트' } })
    const url = screen.getByLabelText('외부 링크 주소')
    fireEvent.change(url, { target: { value: 'ftp://nope' } })
    expect(screen.getByText('http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.')).toBeInTheDocument()
    fireEvent.change(url, { target: { value: 'https://example.com/note' } })
    expect(screen.queryByText('http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    const link = await screen.findByRole('link', { name: '설정 노트' })
    expect(link).toHaveAttribute('href', 'https://example.com/note')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.querySelector('.ico')).toBeTruthy()
    expect((saved(fake, row.id).profile as CharacterProfile).fields.find((f) => f.kind === 'link')).toMatchObject({ text: '설정 노트' })
  })

  it('표정: 주소로 추가 · 이름 · 지우기, 보기 화면은 저널 아래 2열 · 없으면 숨김', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: content(profileWith('한서윤')) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    expect(await screen.findByText('오늘도 무사히.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '표정' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    expect(screen.getByText(`표정 0/${MAX_FACES}`)).toBeInTheDocument()
    const input = screen.getByLabelText('표정 이미지 주소')
    fireEvent.change(input, { target: { value: 'http://example.com/a.png' } })
    fireEvent.click(screen.getByRole('button', { name: '추가' }))
    expect(screen.getByText('https:// 로 시작하는 이미지 주소를 넣어 주세요.')).toBeInTheDocument()
    for (const n of ['a', 'b']) {
      fireEvent.change(input, { target: { value: `https://example.com/${n}.png` } })
      fireEvent.click(screen.getByRole('button', { name: '추가' }))
    }
    fireEvent.change(screen.getByLabelText('표정 1 이름'), { target: { value: '웃음' } })
    fireEvent.click(screen.getByRole('button', { name: '표정 2 지우기' }))
    expect(screen.getByText(`표정 1/${MAX_FACES}`)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    await screen.findByRole('button', { name: /편집/ })
    const faces = screen.getByRole('list', { name: '표정' })
    expect(within(faces).getByRole('img', { name: '웃음' })).toHaveAttribute('src', 'https://example.com/a.png')
    expect(within(faces).getByText('웃음')).toBeInTheDocument()
    expect((saved(fake, row.id).profile as CharacterProfile).faces).toEqual([expect.objectContaining({ name: '웃음', image: 'https://example.com/a.png' })])
  })

  it('표정은 10개가 되면 추가 칸이 사라진다', async () => {
    const fake = createFakeSupabase()
    let p = profileWith('한서윤')
    for (let i = 0; i < MAX_FACES; i++) p = addFace(p, PNG)
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: content(p) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    expect(screen.getByText(`표정 ${MAX_FACES}/${MAX_FACES}`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '표정 추가' })).toBeNull()
    expect(screen.queryByLabelText('표정 이미지 주소')).toBeNull()
  })

  it('고른 색이 인적사항 · 큰 이름에 쓰이고, 고른 자리를 안내한다', async () => {
    const fake = createFakeSupabase()
    const p = { ...profileWith('한서윤'), palette: ['#336699', '#aa2244', '#00aa00', '#101010', '#0000ff'] }
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: content(p) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    const heading = await screen.findByRole('heading', { name: '한서윤' })
    expect(heading).toHaveClass('char-name-colored')
    const layout = document.querySelector<HTMLElement>('.cp-layout')!
    expect(layout.style.getPropertyValue('--cp-line')).toBe('#00aa00')
    expect(layout.style.getPropertyValue('--cp-frame')).toBe('#0000ff')
    expect(layout.style.getPropertyValue('--cp-quote-l')).toBe('#101010')
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    const roles = document.querySelector('.cp-palette-roles')!
    expect(roles.textContent).toContain('1 항목명 · 구분선')
    expect(roles.textContent).toContain('5 저널 · 표정 테두리')
  })
})

describe('인적사항 공유 (2026-12-11, 0010)', () => {
  it('공유하기 → 링크, 로그인 없이 인적사항만 (늘 지금 저장된 내용), 해제하면 끝', async () => {
    const fake = createFakeSupabase()
    const p = addFace(profileWith('한서윤', (x) => setFieldValue(x, 'job', '사서')), PNG, '웃음')
    const sheet = { id: 'sh-1', ruleKey: 'r', rule: '비밀 룰', versions: [{ id: 'v1', name: '기본', values: { secret: '42' } }], current: 'v1' }
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: content(p, { sheets: [sheet] }) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /공유하기/ }))
    const dialog = screen.getByRole('dialog', { name: '인적사항 공유' })
    fireEvent.click(within(dialog).getByRole('button', { name: '공유하기' }))
    const url = (await within(dialog).findByLabelText('공유 링크')) as HTMLInputElement
    const share = fake.control.tables.shared_profiles[0] as { id: string; document_id: string }
    expect(share.document_id).toBe(row.id)
    expect(url.value).toContain(`/share/character/${share.id}`)
    fireEvent.click(within(dialog).getByRole('button', { name: '확인' }))
    expect(screen.getByRole('button', { name: /공유 중/ })).toBeInTheDocument()
    // 편집 화면에는 공유 버튼이 없다
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    expect(screen.queryByRole('button', { name: /공유/ })).toBeNull()
    cleanup()

    // 저장한 내용이 바로 링크에 (사본 없음)
    const doc = (fake.control.tables.documents as Row[]).find((d) => d.id === row.id)!
    doc.content = content(setFieldValue(p, 'job', '기록관'), { sheets: [sheet] })
    fake.control.setUser(null)
    renderApp(`/share/character/${share.id}`, { client: fake.client })
    expect(await screen.findByRole('heading', { name: '한서윤' })).toBeInTheDocument()
    expect(screen.getByText('기록관')).toBeInTheDocument()
    expect(screen.getByText('오늘도 무사히.')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: '표정' })).getByText('웃음')).toBeInTheDocument()
    expect(screen.queryByText(/비밀 룰|캐릭터 시트|시나리오/)).toBeNull()
    expect(screen.queryByRole('button', { name: /편집/ })).toBeNull()
    expect(screen.getByRole('link', { name: '신고' })).toBeInTheDocument()
    cleanup()

    // 휴지통에 있으면 보이지 않는다
    doc.deleted_at = '2026-12-11T00:00:00Z'
    renderApp(`/share/character/${share.id}`, { client: fake.client })
    expect(await screen.findByText('공유가 끝났거나 없는 링크예요.')).toBeInTheDocument()
    cleanup()
    doc.deleted_at = null

    // 공유 해제 (한 번 더 확인)
    fake.control.setUser(makeUser())
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /공유 중/ }))
    const d2 = screen.getByRole('dialog', { name: '인적사항 공유' })
    fireEvent.click(within(d2).getByRole('button', { name: '공유 해제' }))
    fireEvent.click(within(within(d2).getByRole('group', { name: '공유 해제 확인' })).getByRole('button', { name: '공유 해제' }))
    expect(await screen.findByText('공유를 해제했어요.')).toBeInTheDocument()
    expect(fake.control.tables.shared_profiles).toHaveLength(0)
    expect(screen.getByRole('button', { name: /공유하기/ })).toBeInTheDocument()
  })

  it('새 캐릭터(저장 전)에는 공유 버튼이 없다', async () => {
    renderApp('/characters/new', { client: createFakeSupabase().client })
    expect(await screen.findByRole('tab', { name: '인적사항' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /공유/ })).toBeNull()
  })
})
