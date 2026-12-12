import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../../../test/fakeSupabase'
import { renderApp } from '../../../test/renderApp'
import { resolveCcfLog, serializeCcfLog } from './model'
import { parseCcfoliaLog } from './parse'

/** 코코포리아 "로그 출력" HTML 과 같은 구조 (대사는 지어낸 내용) */
const p = (color: string, tab: string, name: string, body: string) =>
  `<p style="color:${color};"><span> [${tab}]</span><span>${name}</span> : <span>${body}</span></p>`

const SAMPLE = `<!DOCTYPE html><html><head><title>ccfolia - logs</title></head><body>
${p('#607d8b', 'main', 'GM', '안개가 짙은 밤입니다.')}
${p('#FFA500', 'main', '하늘', '누구 있어요?')}
${p('#FFA500', 'main', '하늘', 'CC&lt;=60  [ 관찰력 ] (1D100&lt;=60) 보너스, 페널티 주사위[0] ＞ 28 ＞ 28 ＞ 어려운 성공')}
${p('#888888', 'main', 'system', '[ 하늘 ] 이성 : 60 → 57')}
${p('#d3004d', 'other', '유진', '잡담입니다.')}
</body></html>`

// 이미지 줄이기는 브라우저 canvas 가 필요하다 — 테스트에서는 그대로 돌려준다
vi.mock('./avatars', () => ({
  // '유진' 이미지는 줄이지 못한 것으로 (알림 확인용)
  avatarsFromJson: async (avatars: Record<string, string>) => {
    const ok = Object.keys(avatars).filter((k) => k !== '유진')
    return { avatars: Object.fromEntries(ok.map((k) => [k, 'data:image/png;base64,c21hbGw='])), failed: Object.keys(avatars).length - ok.length }
  },
}))

const JSON_SAMPLE = JSON.stringify({
  messages: [
    { name: 'GM', color: '#607d8b', text: '안개가 짙은 밤입니다.', type: 'text', extend: {}, channel: 'main', channelName: 'main', iconImage: '' },
    { name: '하늘', color: '#FFA500', text: '누구 있어요?', type: 'text', extend: {}, channel: 'main', channelName: 'main', iconImage: 'h1' },
    { name: '하늘', color: '#FFA500', text: 'CC<=60  [ 관찰력 ]', type: 'text', extend: { roll: { result: '(1D100<=60) 보너스, 페널티 주사위[0] ＞ 28 ＞ 28 ＞ 어려운 성공', success: true } }, channel: 'main', channelName: 'main', iconImage: 'h1' },
    { name: 'system', color: '#888888', text: '[ 하늘 ] 이성 : 60 → 57', type: 'system', extend: {}, channel: 'main', channelName: 'main', iconImage: '' },
    { name: '유진', color: '#d3004d', text: '잡담입니다.', type: 'text', extend: {}, channel: 'x1', channelName: '잡담', iconImage: 'y1' },
  ],
  images: { h1: 'data:image/png;base64,aGFuZXVs', y1: 'data:image/png;base64,eXVqaW4=' },
})

const originalMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = originalMatchMedia
})

function seedLog() {
  const fake = createFakeSupabase()
  const parsed = parseCcfoliaLog(SAMPLE).content
  const row = fake.control.insertDocument({ type: 'log', title: '안개 낀 밤', content: serializeCcfLog(parsed) })
  const saved = () => resolveCcfLog(fake.control.tables.documents.find((d) => d.id === row.id)!.content as never)
  return { ...fake, row, saved, ids: parsed.messages.map((m) => m.id) }
}

async function stage() {
  const host = await screen.findByTestId('log-stage')
  await waitFor(() => expect(host.shadowRoot?.querySelector('.log-msg')).toBeTruthy())
  return host.shadowRoot as unknown as HTMLElement
}
const row = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`.log-msg[data-mid="${id}"]`)!

/** PC: 한 번 눌러 선택하고 더블 클릭해 수정 (2026-11-29) */
function openEdit(el: Element) {
  fireEvent.click(el)
  fireEvent.doubleClick(el)
}

describe('코코포리아 로그 편집', () => {
  it('메뉴는 불러오기 창을 띄우고(HTML 파일만), 불러오면 코코포리아 로그 편집이 열린다', async () => {
    const fake = createFakeSupabase()
    renderApp('/studio/log/ccfolia', { client: fake.client })
    expect(await screen.findByRole('heading', { level: 1, name: '코코포리아 로그 편집' })).toBeInTheDocument()
    const dialog = await screen.findByRole('dialog', { name: '코코포리아 로그 불러오기' })
    expect(within(dialog).queryByRole('tab', { name: /붙여넣기/ })).not.toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText('코코포리아 로그 파일'), { target: { files: [new File(['<p>아님</p>'], 'x.html', { type: 'text/html' })] } })
    expect(await within(dialog).findByText(/코코포리아 로그 형식이 아니에요/)).toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText('코코포리아 로그 파일'), { target: { files: [new File([SAMPLE], '안개 낀 밤.html', { type: 'text/html' })] } })
    expect(await within(dialog).findByText(/메시지 5개 · 캐릭터 3명 · 탭 2개 · 주사위 1개 · system 1개/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('로그 이름')).toHaveValue('안개 낀 밤')
    fireEvent.click(within(dialog).getByRole('button', { name: '불러오기' }))
    await stage()
    expect(screen.getByTestId('location').textContent).toMatch(/^\/studio\/log\/ccfolia\//)
    expect(fake.control.tables.documents[0]).toMatchObject({ type: 'log', title: '안개 낀 밤' })
  })

  it('로그 목록의 새 로그 불러오기: 코코포리아 탭에서 읽으면 Roll20 탭을 막는다 · 불러오면 코코포리아 편집으로', async () => {
    const fake = createFakeSupabase()
    renderApp('/logs', { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /새 로그 불러오기/ }))
    const modal = screen.getByRole('dialog', { name: '새 로그 불러오기' })
    const roll20Tab = within(modal).getByRole('tab', { name: 'Roll20 로그' })
    const ccfTab = within(modal).getByRole('tab', { name: '코코포리아 로그' })
    expect(roll20Tab).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(ccfTab)
    const panel = within(modal).getByRole('tabpanel', { name: '코코포리아 로그' })
    expect(within(panel).getByRole('region', { name: /HTML · JSON 파일로 불러오기/ })).toBeInTheDocument()

    // 읽기에 실패하면 막지 않는다
    fireEvent.change(within(panel).getByLabelText('코코포리아 로그 파일'), { target: { files: [new File(['<p>아님</p>'], 'x.html', { type: 'text/html' })] } })
    expect(await within(panel).findByText(/코코포리아 로그 형식이 아니에요/)).toBeInTheDocument()
    expect(roll20Tab).toBeEnabled()

    fireEvent.change(within(panel).getByLabelText('코코포리아 로그 파일'), { target: { files: [new File([JSON_SAMPLE], '안개 낀 밤.json', { type: 'application/json' })] } })
    expect(await within(panel).findByText(/메시지 5개/)).toBeInTheDocument()
    // 탭 잠금은 읽은 결과를 넘겨받은 뒤에 따로 바뀐다 — 느린 기기(CI)에서는 한 박자 늦을 수 있어 기다린다
    await waitFor(() => expect(roll20Tab).toBeDisabled())
    expect(within(modal).getByRole('note')).toHaveTextContent('코코포리아 로그를 읽었어요')
    fireEvent.click(within(panel).getByRole('button', { name: '불러오기' }))
    await stage()
    expect(screen.getByTestId('location').textContent).toMatch(/^\/studio\/log\/ccfolia\//)
  })

  it('JSON 파일도 불러온다: 주사위 결과를 이어 붙이고, 프로필 이미지를 저널로 넣는다', async () => {
    const fake = createFakeSupabase()
    renderApp('/studio/log/ccfolia', { client: fake.client })
    const dialog = await screen.findByRole('dialog', { name: '코코포리아 로그 불러오기' })
    fireEvent.change(within(dialog).getByLabelText('코코포리아 로그 파일'), { target: { files: [new File([JSON_SAMPLE], '안개 낀 밤.json', { type: 'application/json' })] } })
    expect(await within(dialog).findByText(/메시지 5개 · 캐릭터 3명 · 탭 2개 · 주사위 1개 · system 1개/)).toBeInTheDocument()
    expect(within(dialog).getByText(/프로필 이미지 2명/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '불러오기' }))
    const root = await stage()
    expect(root.querySelector('.ccf-dice-v')?.textContent).toBe('28')
    const content = resolveCcfLog(fake.control.tables.documents[0].content as never)
    expect(content.messages[4].tab).toBe('잡담')
    expect(content.characters['하늘'].avatar).toBe('data:image/png;base64,c21hbGw=')
    expect(content.characters['GM']).toBeUndefined()
    // 줄이지 못한 프로필 이미지는 그 캐릭터만 저널 없이 · 편집 화면에서 알림
    expect(content.characters['유진']?.avatar).toBeUndefined()
    expect(await screen.findByText('프로필 이미지 1개는 저널로 넣지 못했어요. 캐릭터 목록에서 저널을 직접 넣을 수 있어요.')).toBeInTheDocument()
  })

  it('대사를 클릭해 고치고 되돌린다 · 판정 · system 도 원래 글 한 줄을 고치고 옮길 수 있다 (2026-12-12)', async () => {
    const { client, row: doc, saved, ids } = seedLog()
    renderApp(`/studio/log/ccfolia/${doc.id}`, { client })
    const root = await stage()

    openEdit(row(root, ids[1]).querySelector('.ccf-msg')!)
    const box = within(root).getByRole('textbox', { name: '메시지 내용' })
    box.innerHTML = '누구<br>있어요?'
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(saved().messages[1].text).toBe('누구\n있어요?'), { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(saved().messages[1].text).toBe('누구 있어요?'), { timeout: 3000 })

    // 판정: 수정 칸에는 원래 글 한 줄, 고치면 카드를 다시 읽는다 (결과 낱말을 바꾸면 색도)
    fireEvent.click(row(root, ids[2]).querySelector('.ccf-msg')!)
    const toolbar = within(row(root, ids[2])).getByRole('toolbar', { name: '메시지 편집' })
    expect(within(toolbar).getByRole('button', { name: '수정' })).toBeEnabled()
    fireEvent.doubleClick(row(root, ids[2]).querySelector('.ccf-msg')!)
    const dice = within(root).getByRole('textbox', { name: '메시지 내용' })
    expect(dice.textContent).toContain('＞ 28 ＞ 어려운 성공')
    expect(row(root, ids[2]).querySelector('.ccf-dice')).toBeNull()
    dice.textContent = 'CC<=60  [ 관찰력 ] (1D100<=60) ＞ 72 ＞ 실패'
    fireEvent.keyDown(dice, { key: 'Enter' })
    await waitFor(() => expect(saved().messages[2].text).toBe('CC<=60  [ 관찰력 ] (1D100<=60) ＞ 72 ＞ 실패'), { timeout: 3000 })
    expect(row(root, ids[2]).querySelector('.ccf-dice-v')).toHaveTextContent('72')
    expect(row(root, ids[2]).querySelector('.ccf-dice-w')).toHaveTextContent('실패')

    // system: 이름 줄 없이 글만
    openEdit(row(root, ids[3]).querySelector('.ccf-msg')!)
    const sys = within(root).getByRole('textbox', { name: '메시지 내용' })
    expect(sys.textContent).toBe('[ 하늘 ] 이성 : 60 → 57')
    expect(row(root, ids[3]).querySelector('.ccf-name')).toBeNull()
    sys.textContent = '[ 하늘 ] 이성 : 60 → 55'
    fireEvent.keyDown(sys, { key: 'Enter' })
    await waitFor(() => expect(saved().messages[3].text).toBe('[ 하늘 ] 이성 : 60 → 55'), { timeout: 3000 })
    expect(row(root, ids[3]).querySelector('.ccf-sys-val')).toHaveTextContent('60 → 55')

    // 옮기기 · 지우기는 그대로
    fireEvent.click(row(root, ids[2]).querySelector('.ccf-msg')!)
    fireEvent.keyDown(row(root, ids[2]), { key: 'ArrowUp' })
    await waitFor(() => expect(saved().messages.map((m) => m.id)).toEqual([ids[0], ids[2], ids[1], ids[3], ids[4]]), { timeout: 3000 })
    expect(row(root, ids[2])).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(row(root, ids[2]), { key: 'Backspace' })
    await waitFor(() => expect(saved().messages.map((m) => m.id)).not.toContain(ids[2]), { timeout: 3000 })
  }, 15000)

  it('패널: 서술자 · 탭 끄기 · 전체 다듬기 · 찾아 바꾸기 (GM 은 처음부터 서술자가 아니다)', async () => {
    const { client, row: doc, saved, ids } = seedLog()
    renderApp(`/studio/log/ccfolia/${doc.id}`, { client })
    const root = await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })

    const gm = within(panel).getByRole('button', { name: 'GM', pressed: false })
    fireEvent.click(gm)
    await waitFor(() => expect(saved().narrators).toEqual(['GM']), { timeout: 3000 })
    expect(row(root, ids[0]).querySelector('.ccf-narr')).toBeTruthy()

    fireEvent.click(within(panel).getByRole('switch', { name: 'other 탭 보이기' }))
    await waitFor(() => expect(saved().tabs.other).toEqual({ hidden: true }), { timeout: 3000 })
    expect(row(root, ids[4])).toBeNull()

    // 탭 이름은 기본으로 숨기고, 켜면 이름 앞에 보인다
    expect(row(root, ids[1]).querySelector('.ccf-tab')).toBeNull()
    fireEvent.click(within(panel).getByRole('switch', { name: /탭 이름 표시/ }))
    await waitFor(() => expect(row(root, ids[1]).querySelector('.ccf-tab')?.textContent).toBe('main'))
    await waitFor(() => expect(saved().options.showTabs).toBe(true), { timeout: 3000 })

    fireEvent.click(within(panel).getByRole('switch', { name: /주사위 결과 숨기기/ }))
    await waitFor(() => expect(row(root, ids[2])).toBeNull())

    fireEvent.change(within(panel).getByLabelText('찾을 글자'), { target: { value: '안개' } })
    fireEvent.change(within(panel).getByLabelText('바꿀 글자'), { target: { value: '비' } })
    expect(within(panel).getByText('1곳 찾음')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: '모두 바꾸기' }))
    await waitFor(() => expect(saved().messages[0].text).toBe('비가 짙은 밤입니다.'), { timeout: 3000 })
  })

  it('구분선 버튼: 누를 때마다 흰색 → 검은색 → 숨기기 (예전 켜기/끄기 값을 그대로 읽고, 숨겨도 색은 기억)', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/ccfolia/${doc.id}`, { client })
    const root = await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    // 구분선 버튼 하나 (2026-12-05): 누를 때마다 흰색(#ECECEC) → 검은색(#1A1A1A) → 숨기기 → 흰색 — 숨겨도 색은 기억
    const btn = () => within(panel).getByRole('button', { name: /^구분선:/ })
    expect(btn()).toHaveAccessibleName('구분선: 흰색')
    const lined = () => root.querySelectorAll('.ccf-divider')
    expect(lined().length).toBeGreaterThan(0)
    fireEvent.click(btn())
    expect(btn()).toHaveAccessibleName('구분선: 검은색')
    await waitFor(() => expect(root.querySelectorAll('.ccf-divider-dark').length).toBe(lined().length))
    await waitFor(() => expect(saved().options).toMatchObject({ divider: true, dividerTone: 'dark' }), { timeout: 3000 })
    fireEvent.click(btn())
    expect(btn()).toHaveAccessibleName('구분선: 숨기기')
    await waitFor(() => expect(lined()).toHaveLength(0))
    await waitFor(() => expect(saved().options).toMatchObject({ divider: false, dividerTone: 'dark' }), { timeout: 3000 })
    fireEvent.click(btn())
    expect(btn()).toHaveAccessibleName('구분선: 흰색')
    await waitFor(() => expect(saved().options).toMatchObject({ divider: true, dividerTone: 'light' }), { timeout: 3000 })
  }, 15000)

  it('탭 이름을 누르면 기존 탭 중에서 바꾸고, 이어진 메시지는 수정 중일 때만 탭 이름이 보인다', async () => {
    const fake = createFakeSupabase()
    const html = `<body>${p('#FFA500', 'main', '하늘', '첫 대사')}${p('#FFA500', 'main', '하늘', '이어진 대사')}${p('#d3004d', 'other', '유진', '잡담')}</body>`
    const parsed = parseCcfoliaLog(html).content
    const doc = fake.control.insertDocument({ type: 'log', title: '탭', content: serializeCcfLog({ ...parsed, options: { ...parsed.options, showTabs: true } }) })
    const saved = () => resolveCcfLog(fake.control.tables.documents.find((d) => d.id === doc.id)!.content as never)
    const [first, second] = parsed.messages.map((m) => m.id)
    renderApp(`/studio/log/ccfolia/${doc.id}`, { client: fake.client })
    const root = await stage()

    // 이름이 보이는 줄: 탭 이름을 누르면 목록 (기존 탭만)
    fireEvent.click(row(root, first).querySelector('.ccf-tab')!)
    const menu = within(root).getByRole('menu', { name: '탭 바꾸기' })
    expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['main', 'other'])
    expect(within(root).queryByRole('textbox', { name: '메시지 내용' })).toBeNull() // 수정은 열리지 않는다
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'other' }))
    await waitFor(() => expect(saved().messages[0].tab).toBe('other'), { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(saved().messages[0].tab).toBe('main'), { timeout: 3000 })

    // 이어진 메시지: 평소엔 탭 이름이 없고, 수정 중일 때만 보인다
    expect(row(root, second).querySelector('.ccf-tab, .tab-hover')).toBeNull()
    fireEvent.click(row(root, second).querySelector('.ccf-msg')!) // 선택만으로는 안 보인다
    expect(row(root, second).querySelector('.tab-hover')).toBeNull()
    fireEvent.doubleClick(row(root, second).querySelector('.ccf-msg')!)
    const tabButton = within(row(root, second)).getByRole('button', { name: /탭 바꾸기 \(지금 main\)/ })
    fireEvent.click(tabButton)
    fireEvent.click(within(within(root).getByRole('menu', { name: '탭 바꾸기' })).getByRole('menuitem', { name: 'other' }))
    await waitFor(() => expect(saved().messages[1].tab).toBe('other'), { timeout: 3000 })
  })

  it('표정: 캐릭터 카드 ▼ 로 표정을 더하고, 수정 중 이름 옆 드롭다운으로 그 메시지 저널을 바꾼다', async () => {
    const fake = createFakeSupabase()
    const html = `<body>${p('#FFA500', 'main', '하늘', '첫 대사')}${p('#FFA500', 'main', '하늘', '이어진 대사')}${p('#d3004d', 'main', '유진', '잡담')}</body>`
    const parsed = parseCcfoliaLog(html).content
    parsed.characters['하늘'] = { avatar: 'https://example.com/base.png' }
    const doc = fake.control.insertDocument({ type: 'log', title: '표정', content: serializeCcfLog(parsed) })
    const saved = () => resolveCcfLog(fake.control.tables.documents.find((d) => d.id === doc.id)!.content as never)
    const [first, second] = parsed.messages.map((m) => m.id)
    renderApp(`/studio/log/ccfolia/${doc.id}`, { client: fake.client })
    const root = await stage()

    // 표정이 없으면 드롭다운이 없다
    openEdit(row(root, second).querySelector('.ccf-msg')!)
    expect(within(root).queryByRole('combobox', { name: '하늘 표정' })).toBeNull()
    fireEvent.keyDown(within(root).getByRole('textbox', { name: '메시지 내용' }), { key: 'Escape' })

    // ▼ → 표정 추가 → 이름 · 저널 주소
    const toggle = screen.getByRole('button', { name: '하늘 표정 펼치기' })
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: '하늘 표정 접기' })).toHaveTextContent('▲')
    const faces = screen.getByRole('group', { name: '하늘 표정' })
    fireEvent.click(within(faces).getByRole('button', { name: /표정 추가/ }))
    await waitFor(() => expect(saved().characters['하늘'].faces).toHaveLength(1), { timeout: 3000 })
    const nameInput = within(faces).getByLabelText('하늘 표정 1 이름')
    fireEvent.change(nameInput, { target: { value: '웃음' } })
    fireEvent.blur(nameInput)
    await waitFor(() => expect(saved().characters['하늘'].faces?.[0].name).toBe('웃음'), { timeout: 3000 })
    fireEvent.click(within(faces).getByRole('button', { name: '웃음 저널 바꾸기' }))
    const dialog = await screen.findByRole('dialog', { name: '하늘 · 웃음 저널' })
    fireEvent.change(within(dialog).getByLabelText('저널 이미지 주소'), { target: { value: 'https://example.com/smile.png' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }))
    await waitFor(() => expect(saved().characters['하늘'].faces?.[0].avatar).toBe('https://example.com/smile.png'), { timeout: 3000 })
    const faceId = saved().characters['하늘'].faces![0].id

    // 이어진 메시지(이름 숨김)를 고쳐 표정을 고르면 그 메시지만 저널이 바뀌고 이름이 다시 보인다
    expect(row(root, second).querySelector('.ccf-av img')).toBeNull()
    openEdit(row(root, second).querySelector('.ccf-msg')!)
    const pick = within(root).getByRole('combobox', { name: '하늘 표정' })
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['기본', '웃음'])
    fireEvent.change(pick, { target: { value: faceId } })
    await waitFor(() => expect(saved().messages[1].face).toBe(faceId), { timeout: 3000 })
    fireEvent.keyDown(within(root).getByRole('textbox', { name: '메시지 내용' }), { key: 'Escape' })
    await waitFor(() => expect(row(root, second).querySelector('.ccf-av img')).toHaveAttribute('src', 'https://example.com/smile.png'))
    expect(row(root, second).querySelector('.ccf-name')).toHaveTextContent('하늘')
    expect(row(root, first).querySelector('.ccf-av img')).toHaveAttribute('src', 'https://example.com/base.png')

    // 표정을 지우면 기본 저널 (메시지의 표정 id 는 그대로)
    fireEvent.click(within(faces).getByRole('button', { name: '웃음 지우기' }))
    await waitFor(() => expect(saved().characters['하늘'].faces).toBeUndefined(), { timeout: 3000 })
    expect(saved().messages[1].face).toBe(faceId)
    await waitFor(() => expect(row(root, second).querySelector('.ccf-av img')).toBeNull())
  })

  it('다른 주소로 열어도 코코포리아 로그 편집으로 간다 (/documents · Roll20 로그 주소)', async () => {
    const { client, row: doc } = seedLog()
    renderApp(`/documents/${doc.id}`, { client })
    await waitFor(() => expect(screen.getAllByTestId('location').at(-1)?.textContent).toBe(`/studio/log/ccfolia/${doc.id}`))
  })

  it('Roll20 로그 주소로 열면 코코포리아 로그 편집으로 넘긴다', async () => {
    const { client, row: doc } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    await waitFor(() => expect(screen.getAllByTestId('location').at(-1)?.textContent).toBe(`/studio/log/ccfolia/${doc.id}`))
    await stage()
  })
})
