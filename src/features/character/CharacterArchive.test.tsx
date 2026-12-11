import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { createTestServices, renderApp } from '../../test/renderApp'
import { characterContent, newCharacterContent, resolveCharacter, setFieldValue } from './model'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

type Row = { id: string; type: string; title: string; content: Record<string, unknown>; deleted_at: string | null }
const rows = (fake: ReturnType<typeof createFakeSupabase>) => fake.control.tables.documents as Row[]

/** 이름 · 한마디 · 기록 수를 넣은 캐릭터 */
function character(name: string, saying = '', scenarios = 0, extra: Record<string, unknown> = {}) {
  const v = resolveCharacter(newCharacterContent(), '')
  const profile = setFieldValue(setFieldValue(v.profile, 'name', name), 'saying', saying)
  const list = Array.from({ length: scenarios }, (_, i) => ({
    id: `s${i}`,
    title: `시나리오 ${i}`,
    rule: Array.isArray(extra.rules) ? String((extra.rules as string[])[i] ?? '') : '',
    start: '',
    end: '',
    growth: '',
    link: '',
  }))
  return characterContent(extra, {
    profile,
    scenarios: list,
    rules: Array.isArray(extra.sheets) ? (extra.sheets as { rule: string }[]).map((s) => s.rule) : [],
  })
}

describe('캐릭터 아카이브 (4-1)', () => {
  it('캐릭터가 없으면 안내와 "새 캐릭터 만들기" 버튼 (준비 중 화면이 아님)', async () => {
    renderApp('/characters', { client: createFakeSupabase().client })
    expect(await screen.findByText('아직 캐릭터가 없어요. 새로 만들어주세요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /새 캐릭터 만들기/ })).toHaveAttribute('href', '/characters/new')
    expect(screen.queryByRole('heading', { name: '준비 중' })).not.toBeInTheDocument()
  })

  it('미리보기: 저널 · 이름 · 한마디 카드 / 목록: 기록 수 · 룰 칩(2개 + n) · 새 캐릭터 버튼', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({
      type: 'character',
      title: '한서윤',
      // 룰은 시나리오 기록에서 센다 (2026-12-11) — 시트 룰(sheets)은 목록에 쓰지 않는다
      content: character('한서윤', '오늘도 무사히', 4, { rules: ['인세인', '크툴루', '더블크로스', '인 세인'], sheets: [{ rule: '시트 룰' }] }),
    })
    fake.control.insertDocument({ type: 'log', title: '로그' })
    renderApp('/characters', { client: fake.client })
    const card = await screen.findByRole('link', { name: '한서윤 열기' })
    expect(card).toHaveTextContent('“오늘도 무사히”')
    expect(card).toHaveAttribute('href', expect.stringMatching(/^\/characters\/doc-/))
    expect(screen.getByRole('link', { name: /새 캐릭터/ })).toHaveAttribute('href', '/characters/new')
    expect(screen.queryByText('로그')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /목록/ }))
    const table = screen.getByRole('table', { name: '캐릭터 목록' })
    const row = within(table).getAllByRole('row')[1]
    expect(row).toHaveTextContent('시나리오 4')
    expect([...row.querySelectorAll('.kind-chip')].map((c) => c.textContent)).toEqual(['인세인', '크툴루', '+1'])
  })

  it('삭제는 "delete character" 를 입력해야 된다', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({ type: 'character', title: '도윤재', content: character('도윤재') })
    renderApp('/characters', { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: '도윤재 삭제' }))
    const dialog = screen.getByRole('dialog', { name: '캐릭터를 삭제할까요?' })
    const confirm = within(dialog).getByRole('button', { name: '삭제' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/delete character/), { target: { value: 'delete' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/delete character/), { target: { value: 'delete character' } })
    await act(async () => fireEvent.click(confirm))
    await waitFor(() => expect(rows(fake)[0].deleted_at).not.toBeNull())
    expect(screen.queryByRole('link', { name: '도윤재 열기' })).not.toBeInTheDocument()
  })

  it('홈: 최근 수정한 캐릭터 4명 카드와 "캐릭터 보기" 글자 링크 (새 캐릭터 버튼 없음)', async () => {
    const fake = createFakeSupabase()
    for (let i = 1; i <= 5; i++)
      fake.control.insertDocument({
        type: 'character',
        title: `캐릭터 ${i}`,
        content: character(`캐릭터 ${i}`),
        updated_at: `2026-11-2${i}T00:00:00Z`,
      })
    renderApp('/', { client: fake.client })
    const section = await screen.findByRole('region', { name: '캐릭터 아카이브' })
    await waitFor(() => expect(within(section).getAllByRole('link', { name: / 열기$/ })).toHaveLength(4))
    expect(within(section).getAllByRole('link', { name: / 열기$/ })[0]).toHaveAccessibleName('캐릭터 5 열기')
    const more = within(section).getByRole('link', { name: /캐릭터 보기/ })
    expect(more).toHaveAttribute('href', '/characters')
    expect(more).toHaveClass('text-link')
    expect(within(section).queryByRole('link', { name: /새 캐릭터/ })).not.toBeInTheDocument()
  })
})

describe('캐릭터 화면 (4-1)', () => {
  it('새 캐릭터: 저장을 누를 때 만들고(제목 = 이름, 요약 포함) 그 캐릭터 화면으로', async () => {
    const fake = createFakeSupabase()
    renderApp('/characters/new', { client: fake.client })
    fireEvent.change(await screen.findByLabelText('이름'), { target: { value: '릴리안' } })
    fireEvent.change(screen.getByLabelText('한마디'), { target: { value: '마법서는 읽으라고 있는 거야' } })
    expect(rows(fake)).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    await waitFor(() => expect(rows(fake)).toHaveLength(1))
    expect(rows(fake)[0]).toMatchObject({
      type: 'character',
      title: '릴리안',
      content: { format: 'character', summary: { name: '릴리안', saying: '마법서는 읽으라고 있는 거야' } },
    })
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/characters/${rows(fake)[0].id}`))
    // 저장하면 보기 화면 (입력 칸 없음, 큰 이름 · 한마디 인용)
    expect(await screen.findByRole('heading', { level: 1, name: /릴리안/ })).toBeInTheDocument()
    expect(screen.queryByLabelText('이름')).not.toBeInTheDocument()
    expect(document.querySelector('blockquote.cp-saying')).toHaveTextContent('마법서는 읽으라고 있는 거야')
  })

  it('보기 화면: 캐릭터 삭제 · 편집 버튼만, 빈 칸 · 빈 한마디는 숨김, 편집 → 취소는 고친 내용을 버리고 보기로', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '도윤재', content: character('도윤재') })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    await screen.findByRole('heading', { level: 1, name: /도윤재/ })
    expect(screen.getByRole('button', { name: /캐릭터 삭제/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^저장$/ })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('link', { name: '캐릭터 목록' }).filter((el) => !el.closest('nav'))).toHaveLength(0) // 사이드바 메뉴 말고는 없다
    expect(screen.queryByText('국적')).not.toBeInTheDocument()
    expect(document.querySelector('blockquote.cp-saying')).toBeNull()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '도윤재 2' } })
    fireEvent.change(screen.getByLabelText('직업'), { target: { value: '사서' } })
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: '고친 내용을 버릴까요?' })).getByRole('button', { name: '버리기' }))
    expect(screen.getByRole('heading', { level: 1, name: /도윤재$/ })).toBeInTheDocument()
    expect(screen.queryByText('사서')).not.toBeInTheDocument()
  })

  it('저장하지 않은 변경이 남아 있으면 "계속 편집할까요?" — 편집 버리기는 저장한 내용으로, 계속 편집은 편집 화면', async () => {
    const fake = createFakeSupabase()
    const services = createTestServices()
    const row = fake.control.insertDocument({ type: 'character', title: '도윤재', content: character('도윤재') })
    const first = renderApp(`/characters/${row.id}`, { client: fake.client, services })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    fireEvent.change(screen.getByLabelText('직업'), { target: { value: '사서' } })
    await act(() => new Promise((r) => setTimeout(r, 50)))
    first.unmount()

    const again = renderApp(`/characters/${row.id}`, { client: fake.client, services })
    const ask = await screen.findByRole('dialog', { name: '저장하지 않은 변경이 남아있어요. 계속 편집할까요?' })
    fireEvent.click(within(ask).getByRole('button', { name: '계속 편집' }))
    expect(screen.getByLabelText('직업')).toHaveValue('사서')
    again.unmount()

    renderApp(`/characters/${row.id}`, { client: fake.client, services })
    fireEvent.click(within(await screen.findByRole('dialog', { name: /계속 편집할까요/ })).getByRole('button', { name: '편집 버리기' }))
    expect(screen.queryByText('사서')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /편집/ })).toBeInTheDocument()
    expect(rows(fake)[0].content).not.toMatchObject({
      profile: { fields: expect.arrayContaining([expect.objectContaining({ id: 'job', value: '사서' })]) },
    })
  })

  it('보기 화면에서 캐릭터 삭제 ("delete character" 입력) → 목록으로', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '도윤재', content: character('도윤재') })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /캐릭터 삭제/ }))
    const dialog = screen.getByRole('dialog', { name: '캐릭터를 삭제할까요?' })
    fireEvent.change(within(dialog).getByLabelText(/delete character/), { target: { value: 'delete character' } })
    await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: '삭제' })))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/characters'))
    expect(rows(fake)[0].deleted_at).not.toBeNull()
  })

  it('수동 저장: 고친 채 나가려 하면 묻고, 저장하면 서버에 간다', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤') })
    const { router } = renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    fireEvent.change(screen.getByLabelText('직업'), { target: { value: '편집자' } })
    await act(() => router.navigate('/characters'))
    const dialog = await screen.findByRole('dialog', { name: '아직 저장하지 않았어요. 이대로 나갈까요?' })
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(rows(fake)[0].content).not.toMatchObject({
      profile: { fields: expect.arrayContaining([expect.objectContaining({ id: 'job', value: '편집자' })]) },
    })
    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    await waitFor(() =>
      expect(rows(fake)[0].content).toMatchObject({
        profile: { fields: expect.arrayContaining([expect.objectContaining({ id: 'job', value: '편집자' })]) },
      }),
    )
  })

  it('인적사항: 칸 추가 · 이름 짓기 · 지우기, 이름 · 한마디 · 테마색은 지울 수 없다, 팔레트는 5개까지', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤') })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    // 이름은 머리의 큰 이름 칸, 한마디는 칸 이름 없는 한 줄
    expect(screen.getByLabelText('이름')).toHaveClass('char-name-input')
    expect(screen.getByLabelText('한마디')).toHaveClass('cp-saying-input')
    expect(screen.queryByRole('button', { name: '이름 지우기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '한마디 지우기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '테마색 지우기' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '젠더 지우기' })).toBeInTheDocument()
    // 칸 이름: 이름 · 한마디는 고정, 다른 기본 칸(국적 등)은 고칠 수 있다
    const labels = screen.getAllByLabelText('칸 이름') as HTMLInputElement[]
    expect(labels.map((l) => l.value)).toEqual(['국적', '나이', '성별', '젠더', '직업', '외관', '성격'])
    fireEvent.change(labels[0], { target: { value: '출신' } })
    expect(screen.getByRole('textbox', { name: '출신' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /여러 줄 칸 추가/ }))
    const label = screen.getAllByLabelText('칸 이름').at(-1)!
    fireEvent.change(label, { target: { value: '신장' } })
    const value = screen.getByRole('textbox', { name: '신장' })
    fireEvent.change(value, { target: { value: '170' } })
    // 항목명 · 항목 내용 모두 고칠 수 있다
    fireEvent.change(label, { target: { value: '키' } })
    expect(screen.getByRole('textbox', { name: '키' })).toHaveValue('170')
    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    await waitFor(() =>
      expect(rows(fake)[0].content).toMatchObject({
        profile: { fields: expect.arrayContaining([expect.objectContaining({ label: '키', value: '170', kind: 'text' })]) },
      }),
    )
    // 저장하면 보기 화면 — 칸 이름 · 내용이 글로 보인다
    expect(await screen.findByText('키')).toBeInTheDocument()
    expect(screen.getByText('170')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('button', { name: '키 지우기' }))
    expect(screen.queryByRole('textbox', { name: '키' })).not.toBeInTheDocument()

    const palette = screen.getByRole('group', { name: '인적사항 색 고르기' })
    const shades = () =>
      within(palette)
        .getAllByRole('button', { pressed: undefined })
        .filter((b) => b.hasAttribute('aria-pressed'))
    expect(shades()).toHaveLength(9)
    // 직접 추가 (최대 6개, + 버튼은 6개가 되면 사라짐)
    const picker = palette.querySelector<HTMLInputElement>('input[type=color]')!
    for (const hex of ['#112233', '#445566', '#778899', '#aabbcc', '#ddeeff', '#123456']) {
      fireEvent.click(within(palette).getByRole('button', { name: '색 직접 추가' }))
      fireEvent.change(picker, { target: { value: hex } })
    }
    expect(shades()).toHaveLength(15)
    expect(within(palette).queryByRole('button', { name: '색 직접 추가' })).not.toBeInTheDocument()
    // 직접 추가한 색도 시트 색으로 고를 수 있고, 5개까지
    fireEvent.click(within(palette).getByRole('button', { name: '직접 추가한 색 #112233' }))
    shades()
      .slice(0, 4)
      .forEach((b) => fireEvent.click(b))
    expect(within(palette).getByRole('button', { name: '직접 추가한 색 #112233 (1 항목명 · 구분선)' })).toHaveAttribute('aria-pressed', 'true')
    expect(shades()[5]).toBeDisabled()
    // 지우면 시트 색에서도 빠지고 + 버튼이 다시 나온다
    fireEvent.click(within(palette).getByRole('button', { name: '직접 추가한 색 #112233 지우기' }))
    expect(shades()).toHaveLength(14)
    expect(shades()[4]).toBeEnabled()
    expect(within(palette).getByRole('button', { name: '색 직접 추가' })).toBeInTheDocument()
  })

  it('캐릭터 시트 탭: 룰이 없으면 안내', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤') })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('tab', { name: '캐릭터 시트' }))
    expect(await screen.findByText('아직 보유한 룰이 없어요. 룰을 등록해 주세요.')).toBeInTheDocument()
  })

  it('시나리오 기록: 표 안에서 추가 · 링크(http · https 만) · 수정 · 삭제, 위에 개수', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤') })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('tab', { name: '시나리오 기록' }))
    // 보기 화면에서는 추가 버튼 없음
    expect(screen.queryByRole('button', { name: /기록 추가/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    expect(screen.getByText(/개 시나리오를 다녀왔어요/)).toHaveTextContent('0개')
    fireEvent.click(screen.getByRole('button', { name: /기록 추가/ }))
    fireEvent.change(screen.getByLabelText('시나리오 이름'), { target: { value: '안개 낀 도서관' } })
    fireEvent.change(screen.getByLabelText('룰'), { target: { value: '크툴루의 부름 7판' } })
    fireEvent.change(screen.getByLabelText('시작일'), { target: { value: '2026-10-18' } })
    fireEvent.change(screen.getByLabelText('링크'), { target: { value: 'javascript:alert(1)' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(screen.getByRole('alert')).toHaveTextContent('http:// 또는 https://')
    fireEvent.change(screen.getByLabelText('링크'), { target: { value: 'https://example.com/log' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(screen.getByText(/개 시나리오를 다녀왔어요/)).toHaveTextContent('1개')
    expect(screen.getByRole('link', { name: '안개 낀 도서관 링크 열기' })).toHaveAttribute('href', 'https://example.com/log')
    expect(screen.getByRole('cell', { name: /진행 중/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '안개 낀 도서관 수정' }))
    fireEvent.change(screen.getByLabelText('성장'), { target: { value: '도서관 이용 +5' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(screen.getByText('도서관 이용 +5')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^저장$/ }))
    await waitFor(() =>
      expect(rows(fake)[0].content).toMatchObject({
        scenarios: [expect.objectContaining({ title: '안개 낀 도서관', growth: '도서관 이용 +5' })],
        summary: { scenarios: 1 },
      }),
    )

    // 저장하면 보기 화면 — 수정 · 삭제 버튼 없음
    await waitFor(() => expect(screen.queryByRole('button', { name: '안개 낀 도서관 삭제' })).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('button', { name: '안개 낀 도서관 삭제' }))
    expect(screen.getByText(/개 시나리오를 다녀왔어요/)).toHaveTextContent('0개')
  })

  it('예전 주소(/documents/:id)로 열어도 캐릭터 화면으로', async () => {
    const fake = createFakeSupabase()
    const row = fake.control.insertDocument({ type: 'character', title: '예전 캐릭터', content: { text: '메모' } })
    renderApp(`/documents/${row.id}`, { client: fake.client })
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/characters/${row.id}`))
    expect(await screen.findByRole('heading', { level: 1, name: /예전 캐릭터/ })).toBeInTheDocument()
    expect(screen.getAllByRole('note').find((n) => n.classList.contains('legacy-note'))).toHaveTextContent('메모')
  })
})
