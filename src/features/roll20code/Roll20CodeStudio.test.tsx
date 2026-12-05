import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'
import { roll20CodeContent } from './model'
import { MULTI_IMAGE_MACRO, MULTI_MIXED, ROLL20_CODE_SAMPLES } from './testSamples'

/** 수동 저장(2026-11-28): 편집 패널의 저장을 눌러 보낸다 (저장할 것이 없으면 기다리기만) */
async function saveNow() {
  const btn = screen.queryByRole('button', { name: /^저장$/ })
  if (btn && !(btn as HTMLButtonElement).disabled) fireEvent.click(btn)
  await act(() => vi.advanceTimersByTimeAsync(800))
}


afterEach(() => {
  vi.useRealTimers()
  cleanup()
  localStorage.clear()
})

const chapter = ROLL20_CODE_SAMPLES.find((s) => s.id === 'chapter')!

function docsOf(fake: ReturnType<typeof createFakeSupabase>) {
  return fake.control.tables.documents as { id: string; type: string; title: string; content: { code?: string }; deleted_at: string | null }[]
}

describe('롤꾸코드 편집', () => {
  it('선택 창: 기본 제공 롤꾸 없이 내 롤꾸코드만 · 고르면 사본으로 편집기를 연다', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({ type: 'roll20code', title: '챕터', content: roll20CodeContent(chapter.code) })
    fake.control.insertDocument({ type: 'handout', title: '봉인된 편지' })
    renderApp('/studio/roll20code', { client: fake.client })
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('챕터')).toBeInTheDocument()
    expect(within(dialog).queryByText('판정 버튼')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('봉인된 편지')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /새 롤꾸코드/ })).toHaveAttribute('href', '/studio/roll20code/new')
    fireEvent.click(within(dialog).getByRole('button', { name: '챕터 — 이 템플릿 사용하기' }))
    expect(await screen.findByRole('complementary', { name: '롤꾸 편집' })).toBeInTheDocument()
    const codes = docsOf(fake).filter((d) => d.type === 'roll20code')
    expect(codes.map((d) => d.title).sort()).toEqual(['챕터', '챕터 (사본)'])
    expect(codes.every((d) => d.content.code === chapter.code)).toBe(true)
  })

  it('선택 창: 롤꾸코드가 없으면 안내와 새 롤꾸코드 버튼만', async () => {
    const fake = createFakeSupabase()
    renderApp('/studio/roll20code', { client: fake.client })
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/아직 롤꾸코드가 없어요/)).toBeInTheDocument()
    expect(within(dialog).queryAllByRole('article')).toHaveLength(0)
  })

  it('새 롤꾸코드: 저장을 누를 때 처음 만들어 그 편집기로 넘어간다 (붙여 넣기만으로는 만들지 않는다)', async () => {
    const fake = createFakeSupabase()
    const { unmount } = renderApp('/studio/roll20code/new', { client: fake.client })
    const side = await screen.findByRole('complementary', { name: '롤꾸 편집' })
    expect(screen.getByRole('note')).toHaveTextContent('코드 직접 고치기')
    expect(screen.getByText(/아직 저장 전/)).toBeInTheDocument()
    expect(within(side).getByLabelText('롤꾸 코드')).toBeVisible()
    expect(within(side).getByRole('button', { name: /사본으로 저장/ })).toBeDisabled()
    fireEvent.change(within(side).getByLabelText('롤꾸 코드'), { target: { value: chapter.code } })
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(docsOf(fake)).toHaveLength(0)
    fireEvent.click(within(side).getByRole('button', { name: /^저장$/ }))
    await waitFor(() => expect(screen.queryByText(/아직 저장 전/)).not.toBeInTheDocument())
    expect(docsOf(fake)).toHaveLength(1)
    expect(docsOf(fake)[0]).toMatchObject({ title: '새 롤꾸코드', content: { code: chapter.code } })
    // 저장 뒤 새 문서 편집기로 넘어가는 동안 잠깐 불러오는 화면이 보인다 — 편집기가 다 뜰 때까지 기다린다
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/studio/roll20code/${docsOf(fake)[0].id}`))
    expect(await screen.findByRole('textbox', { name: '롤꾸코드 이름' })).toHaveValue('새 롤꾸코드')
    unmount()
  })

  it('새 롤꾸코드: 고친 채 나가려 하면 묻고, 삭제를 고르면 남기지 않는다', async () => {
    const fake = createFakeSupabase()
    const { router } = renderApp('/studio/roll20code/new', { client: fake.client })
    const side = await screen.findByRole('complementary', { name: '롤꾸 편집' })
    fireEvent.change(within(side).getByLabelText('롤꾸 코드'), { target: { value: chapter.code } })
    await act(() => router.navigate('/templates'))
    const dialog = await screen.findByRole('dialog', { name: '아직 저장하지 않았어요. 이대로 나갈까요?' })
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/studio/roll20code/new')
    await act(() => router.navigate('/templates'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/templates'))
    expect(docsOf(fake)).toHaveLength(0)
  })

  it('저장된 롤꾸코드: 나가기 창에서 저장 · 변경 버리기 · 사본으로 저장', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'roll20code', title: '챕터', content: roll20CodeContent(chapter.code) })
    const { router } = renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    const card = await screen.findByRole('region', { name: '꾸미기' })
    const saved = () => docsOf(fake).find((d) => d.id === row.id)!
    fireEvent.change(within(card).getByLabelText('글자 2'), { target: { value: '깊은 밤' } })
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(saved().content.code).toBe(chapter.code)
    // 변경 버리기 → 원본 그대로
    await act(() => router.navigate('/templates'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '변경 버리기' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/templates'))
    expect(saved().content.code).toBe(chapter.code)

    // 다시 열어 고치고, 나가기 창에서 저장
    await act(() => router.navigate(`/studio/roll20code/${row.id}`))
    const card2 = await screen.findByRole('region', { name: '꾸미기' })
    fireEvent.change(within(card2).getByLabelText('글자 2'), { target: { value: '깊은 밤' } })
    await act(() => router.navigate('/templates'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '저장' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/templates'))
    expect(saved().content.code).toBe(chapter.code.replace('?{챕터명|}', '깊은 밤'))

    // 사본으로 저장: 원본은 그대로, 사본 편집기로
    await act(() => router.navigate(`/studio/roll20code/${row.id}`))
    const card3 = await screen.findByRole('region', { name: '꾸미기' })
    fireEvent.change(within(card3).getByLabelText('글자 2'), { target: { value: '새벽' } })
    fireEvent.click(screen.getByRole('button', { name: /사본으로 저장/ }))
    await waitFor(() => expect(docsOf(fake).filter((d) => d.type === 'roll20code')).toHaveLength(2))
    const copy = docsOf(fake).find((d) => d.type === 'roll20code' && d.id !== row.id)!
    expect(copy).toMatchObject({ title: '챕터 (사본)', content: { code: chapter.code.replace('?{챕터명|}', '새벽') } })
    expect(saved().content.code).toBe(chapter.code.replace('?{챕터명|}', '깊은 밤'))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/studio/roll20code/${copy.id}`))
  })

  it('새 롤꾸코드: 그냥 나가면 목록에 남지 않는다', async () => {
    const fake = createFakeSupabase()
    const { unmount } = renderApp('/studio/roll20code/new', { client: fake.client })
    await screen.findByRole('complementary', { name: '롤꾸 편집' })
    unmount()
    expect(docsOf(fake)).toHaveLength(0)
  })

  it('글자 · 같은 색 한꺼번에 · /desc 를 고치면 저장되고, 되돌리기로 돌아간다', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'roll20code', title: '챕터', content: roll20CodeContent(chapter.code) })
    renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    await screen.findByRole('complementary', { name: '롤꾸 편집' })
    const panel = screen.getByRole('region', { name: '꾸미기' })
    // 질문 예시는 꾸미기 카드 안, 코드 직접 고치기는 오른쪽 패널 (넓은 화면에서 펼침)
    expect(within(panel).getByRole('group', { name: '질문 예시' })).toBeInTheDocument()
    expect(within(screen.getByRole('complementary', { name: '롤꾸 편집' })).getByLabelText('롤꾸 코드')).toBeVisible()
    const saved = () => docsOf(fake).find((d) => d.id === row.id)!.content.code!

    // 질문 예시 → 미리보기에만 (저장하지 않음)
    const queries = screen.getByRole('group', { name: '질문 예시' })
    expect(within(queries).getByLabelText('챕터 숫자')).toBeInTheDocument()

    vi.useFakeTimers()
    fireEvent.change(within(panel).getByLabelText('글자 2'), { target: { value: '깊은 밤' } })
    await saveNow()
    expect(saved()).toBe(chapter.code.replace('?{챕터명|}', '깊은 밤'))

    fireEvent.click(screen.getByRole('switch', { name: '/desc 서술로 보내기' }))
    await saveNow()
    expect(saved().startsWith('/desc ')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: /되돌리기/ }))
    await saveNow()
    expect(saved().startsWith('/desc ')).toBe(true)
    vi.useRealTimers()
  })

  it('초기화: 되돌리기 · 다시 실행 아래 · 마지막으로 저장한 상태로 (이름은 그대로) · 바뀐 게 없으면 누를 수 없음 · 되돌리기로 다시 살린다', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'roll20code', title: '챕터', content: roll20CodeContent(chapter.code) })
    renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    const side = await screen.findByRole('complementary', { name: '롤꾸 편집' })
    const history = within(side).getByRole('group', { name: '되돌리기 · 다시 실행' })
    const reset = within(history).getByRole('button', { name: '초기화' })
    expect(reset).toBeDisabled()
    const code = () => (within(side).getByLabelText('롤꾸 코드') as HTMLTextAreaElement).value

    vi.useFakeTimers()
    fireEvent.change(within(screen.getByRole('region', { name: '꾸미기' })).getByLabelText('글자 2'), { target: { value: '깊은 밤' } })
    fireEvent.change(screen.getByRole('textbox', { name: '롤꾸코드 이름' }), { target: { value: '고친 이름' } })
    expect(reset).toBeEnabled()
    fireEvent.click(reset)
    fireEvent.click(within(screen.getByRole('dialog', { name: '저장한 상태로 초기화할까요?' })).getByRole('button', { name: '초기화' }))
    expect(code()).toBe(chapter.code)
    expect(screen.getByRole('textbox', { name: '롤꾸코드 이름' })).toHaveValue('고친 이름')
    expect(within(history).getByRole('button', { name: '초기화' })).toBeDisabled()
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(docsOf(fake).find((d) => d.id === row.id)).toMatchObject({ title: '챕터', content: { code: chapter.code } })
    fireEvent.click(within(history).getByRole('button', { name: /되돌리기/ }))
    expect(code()).toBe(chapter.code.replace('?{챕터명|}', '깊은 밤'))
    vi.useRealTimers()
  })

  it('새 롤꾸코드: 초기화하면 처음 연 빈 상태로', async () => {
    const fake = createFakeSupabase()
    renderApp('/studio/roll20code/new', { client: fake.client })
    const side = await screen.findByRole('complementary', { name: '롤꾸 편집' })
    const reset = within(side).getByRole('button', { name: '초기화' })
    expect(reset).toBeDisabled()
    fireEvent.change(within(side).getByLabelText('롤꾸 코드'), { target: { value: chapter.code } })
    fireEvent.click(reset)
    fireEvent.click(within(screen.getByRole('dialog', { name: '처음 연 상태로 초기화할까요?' })).getByRole('button', { name: '초기화' }))
    expect(within(side).getByLabelText('롤꾸 코드')).toHaveValue('')
    expect(docsOf(fake)).toHaveLength(0)
  })

  it('템플릿 목록: 롤꾸코드는 갈색 칩 · 누르면 편집기로 · 새 롤꾸코드 버튼', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({ type: 'handout', title: '봉인된 편지' })
    fake.control.insertDocument({ type: 'roll20code', title: '판정 버튼 (빨강)', content: roll20CodeContent(ROLL20_CODE_SAMPLES[0].code) })
    renderApp('/templates', { client: fake.client })
    const mine = await screen.findByRole('region', { name: '내 템플릿' })
    await waitFor(() => expect(within(mine).getByText(/핸드아웃 1개 · 롤꾸코드 1개/)).toBeInTheDocument())
    expect(within(mine).getByText('롤꾸코드', { selector: '.kind-chip' })).toHaveClass('kind-chip', 'tone-brown')
    // 이름 옆 아이콘도 칩과 같은 색
    fireEvent.click(screen.getByRole('radio', { name: /목록/ }))
    const iconOf = (name: string) => within(within(mine).getByRole('table', { name: '문서 목록' })).getByText(name).parentElement!.querySelector('.item-square')
    expect(iconOf('판정 버튼 (빨강)')).toHaveClass('tone-brown')
    expect(iconOf('봉인된 편지')).toHaveClass('tone-green')
    expect(screen.getByRole('link', { name: /새 롤꾸코드/ })).toHaveAttribute('href', '/studio/roll20code/new')
    fireEvent.click(within(mine).getByRole('button', { name: '판정 버튼 (빨강) 열기' }))
    expect(await screen.findByRole('complementary', { name: '롤꾸 편집' })).toBeInTheDocument()
  })

  it('여러 메시지: 고른 메시지 표시는 핸드아웃 블록과 같고, ↑ ↓ 로 순서를 바꿔도 같은 메시지가 선택된 채로 (저장 · 되돌리기)', async () => {
    const fake = createFakeSupabase()
    const code = '/desc 하나\n/desc 둘\n/desc 셋'
    const row = fake.control.insertDocument({ type: 'roll20code', title: '세 줄', content: roll20CodeContent(code) })
    renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    const card = await screen.findByRole('region', { name: '꾸미기' })
    const saved = () => docsOf(fake).find((d) => d.id === row.id)!.content.code!
    const shadow = screen.getByTestId('roll20-chat').shadowRoot!
    expect(shadow.querySelector('style')!.textContent).toContain('.picking .message.is-picked{box-shadow:0 0 0 2px var(--point),0 0 0 6px')
    expect(shadow.querySelector('style')!.textContent).not.toContain('background-color:color-mix')

    fireEvent.click(shadow.querySelector('.message[data-msg="0"]')!)
    expect(within(card).getByText('메시지 1 편집 중')).toBeInTheDocument()
    fireEvent.keyDown(shadow.querySelector('.message[data-msg="0"]')!, { key: 'ArrowDown' })
    // 옮긴 메시지(하나)가 2번째가 되고 계속 선택된 채로
    expect(within(card).getByText('메시지 2 편집 중')).toBeInTheDocument()
    expect(shadow.querySelector('.message[data-msg="1"]')).toHaveClass('is-picked')
    expect(shadow.querySelector('.message[data-msg="1"]')).toHaveTextContent('하나')
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    expect(within(card).getByText('메시지 3 편집 중')).toBeInTheDocument()

    vi.useFakeTimers()
    await saveNow()
    expect(saved()).toBe('/desc 둘\n/desc 셋\n/desc 하나')
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await saveNow()
    expect(saved()).toBe('/desc 둘\n/desc 하나\n/desc 셋')
    // Esc 로 선택 풀기
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(within(card).getByText('수정할 열을 선택해 주세요')).toBeInTheDocument()
  })

  it('여러 메시지: 고른 메시지의 코드 줄을 코드 상자에서도 강조 · 코드 상자에서 커서를 옮기면 그 메시지를 고른다 (2026-12-05)', async () => {
    const fake = createFakeSupabase()
    const code = '/desc 하나\n\n/desc 둘 ?{고르기|가,\n나}\n/desc 셋'
    const row = fake.control.insertDocument({ type: 'roll20code', title: '세 줄', content: roll20CodeContent(code) })
    renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    const card = await screen.findByRole('region', { name: '꾸미기' })
    const shadow = screen.getByTestId('roll20-chat').shadowRoot!
    const box = screen.getByLabelText('롤꾸 코드') as HTMLTextAreaElement
    const mark = () => document.querySelector('.r20-code-mark')
    expect(mark()).toBeNull()

    // 미리보기 → 코드: 질문 안 줄바꿈까지 그 메시지 줄 전체
    fireEvent.click(shadow.querySelector('.message[data-msg="1"]')!)
    expect(mark()?.textContent).toBe('/desc 둘 ?{고르기|가,\n나}')
    fireEvent.click(shadow.querySelector('.message[data-msg="2"]')!)
    expect(mark()?.textContent).toBe('/desc 셋')
    // 뒤 층의 글자는 코드와 똑같다 (줄 위치가 어긋나지 않게)
    expect(document.querySelector('.r20-code-back')!.textContent!.replace(/\n$/, '')).toBe(code.replace('\n/desc 셋', '/desc 셋').replace('나}\n', '나}'))

    // 코드 → 미리보기: 커서를 첫 메시지에 두면 메시지 1
    box.focus()
    box.setSelectionRange(3, 3)
    fireEvent.click(box)
    expect(within(card).getByText('메시지 1 편집 중')).toBeInTheDocument()
    expect(mark()?.textContent).toBe('/desc 하나')
    // 메시지 사이 빈 줄이면 그대로
    box.setSelectionRange(code.indexOf('\n') + 1, code.indexOf('\n') + 1)
    fireEvent.keyUp(box, { key: 'ArrowDown' })
    expect(within(card).getByText('메시지 1 편집 중')).toBeInTheDocument()
  })

  it('여러 메시지: 미리보기에서 메시지를 누르면 그 메시지만 · 글꼴 칸 · 색은 그 메시지 안에서만', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'roll20code', title: '세션 카드', content: roll20CodeContent(MULTI_MIXED) })
    renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    const card = await screen.findByRole('region', { name: '꾸미기' })
    const saved = () => docsOf(fake).find((d) => d.id === row.id)!.content.code!
    expect(within(card).getByText('전체 메시지 9개')).toBeInTheDocument()
    // 아무것도 고르지 않으면: 내용 · 질문 예시는 비우고 안내, 색은 문서 전체
    expect(within(card).getByText('수정할 열을 선택해 주세요')).toBeInTheDocument()
    expect(within(card).queryByRole('textbox', { name: /글자/ })).not.toBeInTheDocument()
    expect(within(card).queryByRole('group', { name: '질문 예시' })).not.toBeInTheDocument()
    expect(within(card).getByText(/색 1 · 글자/)).toHaveTextContent('3곳')

    const shadow = screen.getByTestId('roll20-chat').shadowRoot!
    fireEvent.click(shadow.querySelector('.message[data-msg="6"] a')!)
    expect(within(card).getByText('메시지 7 편집 중')).toBeInTheDocument()
    expect(shadow.querySelector('.message[data-msg="6"]')).toHaveClass('is-picked')
    expect(within(card).queryByText('수정할 열을 선택해 주세요')).not.toBeInTheDocument()
    expect(within(card).getByLabelText('글자 1')).toHaveValue('PC')
    expect(within(card).getByLabelText('글자 2')).toHaveValue(' ?{PC 이름}')
    // 질문 예시도 이 메시지 것만
    expect(within(within(card).getByRole('group', { name: '질문 예시' })).getAllByRole('textbox')).toHaveLength(1)

    vi.useFakeTimers()
    const font = within(card).getByRole('group', { name: '글자 1 글꼴' })
    fireEvent.change(within(font).getByLabelText('크기'), { target: { value: '15' } })
    await saveNow()
    expect(saved().split('\n')[6]).toContain('color: #F16A66 !important; font-size: 15px;')
    expect(saved().split('\n')[7]).toContain('font-size: 13px;')

    fireEvent.change(within(card).getByLabelText('색 1 HEX 코드'), { target: { value: '#112233' } })
    fireEvent.blur(within(card).getByLabelText('색 1 HEX 코드'))
    await saveNow()
    vi.useRealTimers()
    const lines = saved().split('\n')
    expect(lines[6]).toContain('#112233')
    expect(lines[1]).toContain('#F16A66')
    expect(lines[7]).toContain('#F16A66')

    fireEvent.click(shadow.querySelector('.message[data-msg="5"]')!)
    expect(within(card).getByLabelText('이미지 주소')).toHaveValue('https://imgur.com/csHVgwW.png')
    fireEvent.click(within(card).getByRole('button', { name: '전체 보기' }))
    expect(within(card).getByText('전체 메시지 9개')).toBeInTheDocument()
  })

  it('이미지 매크로: 보기에서 고르면 그 이미지 · 구분선은 고를 수 없다', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'roll20code', title: '이미지 매크로', content: roll20CodeContent(MULTI_IMAGE_MACRO) })
    renderApp(`/studio/roll20code/${row.id}`, { client: fake.client })
    const card = await screen.findByRole('region', { name: '꾸미기' })
    const select = within(card).getByLabelText('선택') as HTMLSelectElement
    expect(select.value).toBe('cyTkpDF')
    expect([...select.options].filter((o) => o.disabled).map((o) => o.text)).toEqual(['----------', '----------', '----------'])
    fireEvent.change(select, { target: { value: 'UWWDimV' } })
    const shadow = screen.getByTestId('roll20-chat').shadowRoot!
    expect(shadow.querySelector('img')!.getAttribute('src')).toBe('https://imgur.com/UWWDimV.png')
    expect(within(card).getByText(/주소 안에 질문/)).toBeInTheDocument()
  })

  it('템플릿 목록: 유형 선택(전체 · 핸드아웃 · 롤꾸코드)은 검색과 함께 거른다', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({ type: 'handout', title: '봉인된 편지' })
    fake.control.insertDocument({ type: 'roll20code', title: '판정 버튼', content: roll20CodeContent(chapter.code) })
    fake.control.insertDocument({ type: 'roll20code', title: '챕터 표시', content: roll20CodeContent(chapter.code) })
    renderApp('/templates', { client: fake.client })
    const mine = await screen.findByRole('region', { name: '내 템플릿' })
    await within(mine).findByRole('button', { name: '봉인된 편지 열기' })
    const kinds = within(mine).getByRole('radiogroup', { name: '유형' })
    expect(within(kinds).getByRole('radio', { name: '전체' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(kinds).getByRole('radio', { name: '롤꾸코드' }))
    expect(within(mine).queryByRole('button', { name: '봉인된 편지 열기' })).not.toBeInTheDocument()
    expect(within(mine).getByText(/템플릿 3개 중 2개/)).toBeInTheDocument()
    fireEvent.change(within(mine).getByRole('searchbox'), { target: { value: '판정' } })
    expect(within(mine).getByText(/템플릿 3개 중 1개/)).toBeInTheDocument()
    fireEvent.click(within(kinds).getByRole('radio', { name: '핸드아웃' }))
    expect(within(mine).getByRole('status')).toHaveTextContent('이름이 맞는 템플릿이 없어요')
  })

  it('로그 목록: 플랫폼 선택(전체 · Roll20 · 코코포리아)', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({ type: 'log', title: '안개 낀 도서관', content: { format: 'roll20-log' } })
    fake.control.insertDocument({ type: 'log', title: '코코 세션', content: { format: 'ccfolia-log' } })
    renderApp('/logs', { client: fake.client })
    const mine = await screen.findByRole('region', { name: '내 로그' })
    await within(mine).findByText('안개 낀 도서관')
    const platforms = within(mine).getByRole('radiogroup', { name: '플랫폼' })
    fireEvent.click(within(platforms).getByRole('radio', { name: '코코포리아' }))
    expect(within(mine).queryByText('안개 낀 도서관')).not.toBeInTheDocument()
    expect(within(mine).getByText('코코 세션')).toBeInTheDocument()
    expect(within(mine).getByText(/로그 2개 중 1개/)).toBeInTheDocument()
    fireEvent.click(within(platforms).getByRole('radio', { name: 'Roll20' }))
    expect(within(mine).getByText('안개 낀 도서관')).toBeInTheDocument()
    expect(within(mine).queryByText('코코 세션')).not.toBeInTheDocument()
  })
})
