import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../../../test/fakeSupabase'
import { renderApp } from '../../../test/renderApp'
import { resolveLog, resolveTypedSpeaker, serializeLog } from './model'
import { parseRoll20Log } from './parse'

/** 실제 Roll20 채팅 아카이브와 같은 구조 (대사는 지어낸 내용) */
const SAMPLE = `<html><head><title>Chat Log for 안개 낀 도서관</title><style>.sheet-rolltemplate-coc-1 caption{background:black}</style></head><body>
<div id="textchat" class="textchatcontainer"><div class="content">
<div class="message desc" data-messageid="-d1"><div class="spacer"></div> 1923년 가을, 아컴.</div>
<div class="message general" data-messageid="-g1"><div class="spacer"></div><div class="avatar"><img src="https://files.d20.io/a.png"></div><span class="tstamp">t</span><span class="by">엘리너:</span>서가 번호가 이상해요.</div>
<div class="message general" data-messageid="-g2">누가 빼 간 것 같아요.</div>
<div class="message private whisper" data-messageid="-w1"><div class="spacer"></div><div class="avatar"><img src="./x_files/b.png"></div><span class="tstamp">t</span><span class="by">(From 토마스):</span> 발자국 크기 기억나세요?</div>
<div class="message general" data-messageid="-r1"><div class="spacer"></div><div class="avatar"><img src="./x_files/b.png"></div><span class="tstamp">t</span><span class="by">토마스:</span><div class="sheet-rolltemplate-coc-1"><table><caption>관찰력</caption><tr><td>23</td></tr></table></div></div>
</div></div></body></html>`

const originalMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = originalMatchMedia
})

function stubMobile() {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('750'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

function seedLog() {
  const fake = createFakeSupabase()
  const row = fake.control.insertDocument({ type: 'log', title: '안개 낀 도서관', content: serializeLog(parseRoll20Log(SAMPLE).content) })
  const saved = () => resolveLog(fake.control.tables.documents.find((d) => d.id === row.id)!.content as never)
  return { ...fake, row, saved }
}

/** 그림자 DOM 안의 로그 미리보기 */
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

describe('로그 목록 · Roll20 로그 편집 — 불러오기', () => {
  it('Roll20 로그 편집 메뉴는 제목 위에 로그 등록 창을 바로 띄우고, 바로 들어와 닫으면 로그 목록으로 간다', async () => {
    renderApp('/studio/log/roll20', { client: createFakeSupabase().client })
    expect(await screen.findByRole('heading', { level: 1, name: 'Roll20 로그 편집' })).toBeInTheDocument()
    const dialog = await screen.findByRole('dialog', { name: 'Roll20 로그 불러오기' })
    // 목록은 이 화면에 없다 (로그 목록 메뉴로 옮김)
    expect(screen.queryByRole('table', { name: '문서 목록' })).not.toBeInTheDocument()
    expect(screen.queryByText('아직 불러온 로그가 없어요.')).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(await screen.findByRole('heading', { level: 1, name: '로그 목록' })).toBeInTheDocument()
    expect(screen.getByTestId('location').textContent).toBe('/logs')
  })

  it('로그 목록: HTML 파일을 올리면 읽은 결과를 보여 주고, 불러오면 로그 문서를 만들어 편집 화면을 연다', async () => {
    const fake = createFakeSupabase()
    renderApp('/logs', { client: fake.client })
    expect(await screen.findByRole('heading', { level: 1, name: '로그 목록' })).toBeInTheDocument()
    expect(await screen.findByText('아직 불러온 로그가 없어요.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /새 로그 불러오기/ }))
    // 로그 목록에서는 Roll20 / 코코포리아 탭이 있는 "새 로그 불러오기" 창 (처음엔 Roll20 탭)
    const modal = screen.getByRole('dialog', { name: '새 로그 불러오기' })
    expect(within(modal).getByRole('tab', { name: 'Roll20 로그' })).toHaveAttribute('aria-selected', 'true')
    const dialog = within(modal).getByRole('tabpanel', { name: 'Roll20 로그' })
    const file = new File([SAMPLE], 'Chat Log for 안개 낀 도서관.html', { type: 'text/html' })
    fireEvent.change(within(dialog).getByLabelText('채팅 로그 HTML 파일'), { target: { files: [file] } })

    const summary = await within(dialog).findByText(/메시지 5개 · 화자 2명 · 귓속말 1개/)
    expect(summary).toHaveTextContent('시트 판정 디자인 찾음')
    expect(within(dialog).getByText(/저널 1개가 PC 폴더 경로예요/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('로그 이름')).toHaveValue('안개 낀 도서관')

    expect(within(dialog).queryByLabelText('룰')).toBeNull() // 룰 인식 없음 (2026-11-29)
    fireEvent.click(within(dialog).getByRole('button', { name: '불러오기' }))
    await stage()
    const doc = fake.control.tables.documents[0]
    expect(doc).toMatchObject({ type: 'log', title: '안개 낀 도서관' })
    expect(screen.getByTestId('location').textContent).toBe(`/studio/log/roll20/${doc.id}`)
    expect(resolveLog(doc.content as never).messages).toHaveLength(5)
    expect(resolveLog(doc.content as never).rule).toBeUndefined()
  })

  it('채팅 아카이브를 복사해 붙여 넣어도 읽는다 · 채팅이 아니면 알려 준다', async () => {
    renderApp('/studio/log/roll20', { client: createFakeSupabase().client })
    const dialog = await screen.findByRole('dialog')
    // 탭 없이 한 화면: 왼쪽 HTML 파일 · 오른쪽 붙여넣기, 각각 소제목과 방법 설명 (2026-11-29)
    expect(within(dialog).queryByRole('tab')).toBeNull()
    const file = within(dialog).getByRole('region', { name: /HTML 파일로 불러오기/ })
    const paste = within(dialog).getByRole('region', { name: /붙여넣기로 불러오기/ })
    expect(within(file).getByLabelText('채팅 로그 HTML 파일')).toBeInTheDocument()
    expect(within(file).getAllByText(/웹페이지, 전체/).length).toBeGreaterThan(0)
    expect(within(paste).getByText(/Show on One Page/)).toBeInTheDocument()
    const zone = within(paste).getByLabelText('채팅 로그 붙여넣기')

    fireEvent.paste(zone, { clipboardData: { getData: (type: string) => (type === 'text/plain' ? '그냥 글' : '') } })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('채팅 내용을 찾지 못했어요')

    fireEvent.paste(zone, { clipboardData: { getData: (type: string) => (type === 'text/html' ? SAMPLE : '') } })
    expect(await within(dialog).findByText(/메시지 5개/)).toBeInTheDocument()
    expect(within(dialog).getByText('붙여 넣은 로그')).toBeInTheDocument()
  })
})

describe('Roll20 로그 편집 — 바로 수정 · 화자 바꾸기 · desc 서술', () => {
  it('Shift+Enter 는 줄바꿈, Esc 는 취소, 한글 조합 중 Enter 는 적용하지 않는다', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    openEdit(row(root, '-g1').querySelector('.message')!)
    let box = within(root).getByRole('textbox', { name: '메시지 내용' })
    box.textContent = '바뀌면 안 됨'
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
    expect(within(root).getByRole('textbox', { name: '메시지 내용' })).toBeInTheDocument()
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(within(root).queryByRole('textbox')).not.toBeInTheDocument()
    expect(row(root, '-g1')).toHaveTextContent('서가 번호가 이상해요.')

    openEdit(row(root, '-g1').querySelector('.message')!)
    box = within(root).getByRole('textbox', { name: '메시지 내용' })
    box.innerHTML = '첫 줄<br>둘째 <i>줄</i>'
    fireEvent.blur(box) // 메시지 밖을 누르면 적용
    await waitFor(() => expect(saved().messages[1].text).toBe('첫 줄\n둘째 *줄*'), { timeout: 3000 })
  })

  it('수정 중에 이름을 누르면 캐릭터 드롭다운 → desc 서술로, 서술은 아이콘으로 다시 캐릭터로', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    openEdit(row(root, '-g1').querySelector('.message')!)
    fireEvent.mouseDown(row(root, '-g1').querySelector('.by')!)
    const menu = within(root).getByRole('menu', { name: '캐릭터 바꾸기' })
    const items = within(menu).getAllByRole('menuitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('desc 서술')
    expect(items[1]).toHaveTextContent('엘리너')
    expect(items[2]).toHaveTextContent('토마스')
    expect(items[1]).toHaveAttribute('aria-current', 'true')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /desc 서술/ }))
    await waitFor(() => expect(saved().messages[1]).toMatchObject({ id: '-g1', kind: 'desc' }), { timeout: 3000 })
    expect(saved().messages[1].speaker).toBeUndefined()

    // 서술 메시지는 저널·이름이 없으니 마우스를 올리면 나오는 아이콘으로 바꾼다
    const swap = row(root, '-g1').querySelector<HTMLButtonElement>('.speaker-btn')!
    expect(swap).toHaveAttribute('aria-label', '캐릭터 바꾸기')
    fireEvent.mouseDown(swap)
    fireEvent.click(within(within(root).getByRole('menu')).getByRole('menuitem', { name: /토마스/ }))
    await waitFor(() => expect(saved().messages[1]).toMatchObject({ kind: 'general', speaker: '토마스', avatar: './x_files/b.png' }), { timeout: 3000 })
  })

  it('캐릭터 목록 맨 위에 desc 서술: 배경·대사 색만 (이름 색·저널·숨기기·삭제 없음)', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    const rows = panel.querySelectorAll('.char-row')
    expect(rows[0]).toHaveTextContent('desc 서술')
    expect(rows[1]).not.toHaveTextContent('desc 서술')
    const desc = rows[0] as HTMLElement
    expect(within(desc).queryByRole('button', { name: /이름 색/ })).not.toBeInTheDocument()
    expect(within(desc).queryByRole('switch', { name: /숨기기/ })).not.toBeInTheDocument()
    expect(within(desc).queryByRole('button', { name: /삭제/ })).not.toBeInTheDocument()
    fireEvent.click(within(desc).getByRole('button', { name: /desc 서술 배경 색/ }))
    const picker = within(desc).getByLabelText('desc 서술 배경 색 고르기') as HTMLInputElement
    picker.value = '#222222'
    picker.dispatchEvent(new Event('change'))
    await waitFor(() => expect(saved().characters['__desc__']).toEqual({ bg: '#222222' }), { timeout: 3000 })
    expect(row(root, '-d1').querySelector<HTMLElement>('.message')!.style.getPropertyPriority('background-color')).toBe('important')
  })

  it('로그 속 이미지를 누르면 바꾸기 창 → 외부 링크로 바꾼다 (저널 이미지는 아님)', async () => {
    const fake = createFakeSupabase()
    const html = SAMPLE.replace('1923년 가을, 아컴.', '<img src="./x_files/scene.png">')
    const doc = fake.control.insertDocument({ type: 'log', title: '이미지', content: serializeLog(parseRoll20Log(html).content) })
    const saved = () => resolveLog(fake.control.tables.documents.find((d) => d.id === doc.id)!.content as never)
    renderApp(`/studio/log/roll20/${doc.id}`, { client: fake.client })
    const root = await stage()
    // 저널 이미지를 더블 클릭해도 바꾸기 창은 뜨지 않는다 (수정 상태로)
    openEdit(row(root, '-g1').querySelector('.avatar img')!)
    expect(screen.queryByRole('dialog', { name: '이미지 바꾸기' })).not.toBeInTheDocument()
    fireEvent.keyDown(within(root).getByRole('textbox', { name: '메시지 내용' }), { key: 'Escape' })

    // 로그 속 이미지는 한 번 누르면 선택만, 더블 클릭하면 바꾸기 창
    fireEvent.click(row(root, '-d1').querySelector('img')!)
    expect(screen.queryByRole('dialog', { name: '이미지 바꾸기' })).not.toBeInTheDocument()
    expect(row(root, '-d1')).toHaveAttribute('aria-selected', 'true')
    fireEvent.doubleClick(row(root, '-d1').querySelector('img')!)
    const dialog = screen.getByRole('dialog', { name: '이미지 바꾸기' })
    expect(within(dialog).getByText(/PC 폴더 경로라/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('바꿀 이미지 주소'), { target: { value: 'https://i.imgur.com/scene.png' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }))
    expect(screen.queryByRole('dialog', { name: '이미지 바꾸기' })).not.toBeInTheDocument()
    expect(row(root, '-d1').querySelector('img')).toHaveAttribute('src', 'https://i.imgur.com/scene.png')
    await waitFor(() => expect(saved().messages[0].html).toContain('src="https://i.imgur.com/scene.png"'), { timeout: 3000 })
  })

  it('desc 서술 기울이기 토글: 기본 켜짐, 끄면 기울임 해제', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    const toggle = within(panel).getByRole('switch', { name: 'desc 서술 기울이기' })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    await waitFor(() => expect(saved().characters['__desc__']).toEqual({ italic: false }), { timeout: 3000 })
    expect(root.querySelector('style')?.textContent).toContain('.textchatcontainer .desc,.textchatcontainer .emote{font-style:normal}')
    expect(within(panel).queryByText('확장 프로그램 설정이 우선 적용돼요')).not.toBeInTheDocument()
    fireEvent.click(toggle)
    await waitFor(() => expect(saved().characters['__desc__']).toEqual({}), { timeout: 3000 })
  })

  it('미리보기 위에 저장·글꼴 안내', async () => {
    const { client, row: doc } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    await stage()
    const preview = screen.getByRole('region', { name: '로그 미리보기' })
    expect(within(preview).getByText(/현재 화면의 글꼴은 뷰어에만 적용됩니다. 로그 백업 시 적용되지 않습니다./)).toBeInTheDocument()
    expect(document.getElementById('folio-viewer-fonts')?.textContent).toContain('Pretendard-Regular.woff2')
  })
})

describe('Roll20 로그 편집 — 편집 화면', () => {
  it('메시지를 클릭해 고치고 적용하면 저장되고, 되돌리기로 돌아간다', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    expect(root.querySelector('style')?.textContent).toContain('.sheet-rolltemplate-coc-1 caption')

    openEdit(row(root, '-g1').querySelector('.message')!)
    // 별도 입력 창 없이 그 자리에서 고친다
    const box = within(root).getByRole('textbox', { name: '메시지 내용' })
    expect(box.tagName).toBe('SPAN')
    expect(box).toHaveTextContent('서가 번호가 이상해요.')
    // Ctrl+B 로 굵게 한 것처럼 <b> 가 생긴 상태 → Enter 로 적용
    box.innerHTML = '서가 번호가 <b>이상해요</b>.'
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(row(root, '-g1').innerHTML).toContain('<strong>이상해요</strong>')
    await waitFor(() => expect(saved().messages[1].text).toBe('서가 번호가 **이상해요**.'), { timeout: 3000 })

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(saved().messages[1].text).toBe('서가 번호가 이상해요.'), { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: '다시하기' }))
    await waitFor(() => expect(saved().messages[1].text).toBe('서가 번호가 **이상해요**.'), { timeout: 3000 })
  })

  it('꾸민 글자(롤꾸)는 꾸밈을 둔 채 바로 고친다 · 인라인 판정 결과도 고칠 수 있다 (2026-12-12)', async () => {
    const fake = createFakeSupabase()
    const html = SAMPLE.replace(
      '1923년 가을, 아컴.',
      '<a style="color: #8d7d94 ; font-size: 20px">안개 낀 도서관</a> <span class="inlinerollresult showtip">15</span>',
    )
    const doc = fake.control.insertDocument({ type: 'log', title: '롤꾸', content: serializeLog(parseRoll20Log(html).content) })
    const saved = () => resolveLog(fake.control.tables.documents.find((d) => d.id === doc.id)!.content as never)
    renderApp(`/studio/log/roll20/${doc.id}`, { client: fake.client })
    const root = await stage()
    openEdit(row(root, '-d1').querySelector('.message a')!)
    const box = within(root).getByRole('textbox', { name: '메시지 내용' })
    expect(box.querySelector('a')).toHaveAttribute('style', 'color: #8d7d94 ; font-size: 20px')
    expect(box.querySelector('.inlinerollresult')).not.toHaveAttribute('contenteditable')
    box.querySelector('a')!.textContent = '안개 낀 서고'
    box.querySelector('.inlinerollresult')!.textContent = '17'
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(
      () => expect(saved().messages[0].html).toBe('<a style="color: #8d7d94 ; font-size: 20px">안개 낀 서고</a> <span class="inlinerollresult showtip">17</span>'),
      { timeout: 3000 },
    )
    expect(row(root, '-d1').querySelector('a')).toHaveTextContent('안개 낀 서고')
  })

  it('누르면 선택(편집 버튼 줄), ↑↓ 로 옮겨도 같은 메시지가 선택된 채로, Delete 로 지우고 Esc 로 선택 풀기', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()

    // 마우스를 올려도 편집 버튼은 나오지 않는다 — 선택해야 나온다 (위로 · 아래로 버튼은 없음)
    fireEvent.mouseEnter(row(root, '-r1'))
    expect(within(row(root, '-r1')).queryByRole('toolbar')).toBeNull()
    fireEvent.click(row(root, '-r1').querySelector('.message')!)
    expect(row(root, '-r1')).toHaveAttribute('aria-selected', 'true')
    expect(within(root).queryByRole('textbox', { name: '메시지 내용' })).toBeNull() // 한 번 누르면 수정은 아님
    const toolbar = within(row(root, '-r1')).getByRole('toolbar', { name: '메시지 편집' })
    // 판정 메시지도 2026-12-12 부터 고칠 수 있다
    expect(within(toolbar).getByRole('button', { name: /수정/ })).toBeEnabled()
    expect(within(toolbar).queryByRole('button', { name: '위로' })).toBeNull()

    // ↑ 두 번: 옮긴 메시지(-r1)가 계속 선택돼 있다
    fireEvent.keyDown(row(root, '-r1'), { key: 'ArrowUp' })
    await waitFor(() => expect(saved().messages.map((m) => m.id)).toEqual(['-d1', '-g1', '-g2', '-r1', '-w1']), { timeout: 3000 })
    fireEvent.keyDown(row(root, '-r1'), { key: 'ArrowUp' })
    await waitFor(() => expect(saved().messages.map((m) => m.id)).toEqual(['-d1', '-g1', '-r1', '-g2', '-w1']), { timeout: 3000 })
    expect(row(root, '-r1')).toHaveAttribute('aria-selected', 'true')
    expect(row(root, '-g2')).toHaveAttribute('aria-selected', 'false')

    // Delete 로 지우고 되돌리기로 살린다
    fireEvent.click(row(root, '-g2').querySelector('.message')!)
    fireEvent.keyDown(row(root, '-g2'), { key: 'Delete' })
    await waitFor(() => expect(saved().messages.map((m) => m.id)).not.toContain('-g2'), { timeout: 3000 })
    expect(await screen.findByText(/되돌리기로 다시 살릴 수 있어요/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(saved().messages.map((m) => m.id)).toContain('-g2'), { timeout: 3000 })

    // Enter 로 수정, Esc 로 선택 풀기
    fireEvent.click(row(root, '-g1').querySelector('.message')!)
    fireEvent.keyDown(row(root, '-g1'), { key: 'Escape' })
    expect(row(root, '-g1')).toHaveAttribute('aria-selected', 'false')
    fireEvent.click(row(root, '-g1').querySelector('.message')!)
    fireEvent.keyDown(row(root, '-g1'), { key: 'Enter' })
    expect(within(root).getByRole('textbox', { name: '메시지 내용' })).toHaveTextContent('서가 번호가 이상해요.')
    fireEvent.keyDown(within(root).getByRole('textbox', { name: '메시지 내용' }), { key: 'Escape' })

    // 아래에 새 메시지
    fireEvent.click(within(row(root, '-g1')).getByRole('button', { name: '아래에 새 메시지' }))
    const box = within(root).getByRole('textbox', { name: '메시지 내용' })
    expect(box).toHaveTextContent('')
    box.textContent = '새 대사'
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(saved().messages[2]).toMatchObject({ speaker: '엘리너', text: '새 대사' }), { timeout: 3000 })
  })

  it('로그 편집 패널: 전체 다듬기 · 캐릭터 색 · 숨기기 토글 · 저널 주소 · 찾아 바꾸기', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    // 이름 바꾸기 칸·메시지 수·시간 표시·내 메시지 배경은 없다
    expect(within(panel).queryByLabelText('엘리너 표시 이름')).not.toBeInTheDocument()
    expect(within(panel).queryByText(/메시지 \d+개/)).not.toBeInTheDocument()
    expect(within(panel).queryByRole('switch', { name: /시간 표시/ })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('radiogroup', { name: '내 메시지 배경' })).not.toBeInTheDocument()

    // 귓속말 숨기기는 전체 다듬기가 아니라 캐릭터 목록의 귓속말 항목에 있다
    expect(within(panel).queryByRole('switch', { name: '귓속말 숨기기' })).not.toBeInTheDocument()
    expect(row(root, '-w1')).toBeTruthy()
    fireEvent.click(within(panel).getByRole('switch', { name: '귓속말 메시지 숨기기' }))
    await waitFor(() => expect(row(root, '-w1')).toBeNull())
    fireEvent.click(within(panel).getByRole('switch', { name: /구분선 표시/ }))
    fireEvent.click(within(panel).getByRole('radio', { name: '원형' }))
    await waitFor(() => expect(saved().options).toMatchObject({ hideWhispers: false, divider: false, avatarShape: 'circle' }), { timeout: 3000 })
    expect(saved().characters.__whisper__).toEqual({ hidden: true })

    // 색 동그라미: 고르면 반영, 다시 열어 기본 색으로
    fireEvent.click(within(panel).getByRole('button', { name: /엘리너 배경 색/ }))
    const picker = within(panel).getByLabelText('엘리너 배경 색 고르기') as HTMLInputElement
    picker.value = '#ffeeaa'
    picker.dispatchEvent(new Event('change'))
    await waitFor(() => expect(row(root, '-g1').querySelector<HTMLElement>('.message')!.style.backgroundColor).toBe('rgb(255, 238, 170)'))
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(within(panel).getByRole('button', { name: /엘리너 대사 색/ }))
    const textPicker = within(panel).getByLabelText('엘리너 대사 색 고르기') as HTMLInputElement
    textPicker.value = '#225588'
    textPicker.dispatchEvent(new Event('change'))
    await waitFor(() => expect(saved().characters['엘리너']).toEqual({ bg: '#ffeeaa', text: '#225588' }), { timeout: 3000 })
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(within(panel).getByRole('button', { name: /엘리너 배경 색/ }))
    fireEvent.click(within(panel).getByRole('button', { name: '기본 색으로' }))
    await waitFor(() => expect(saved().characters['엘리너']).toEqual({ text: '#225588' }), { timeout: 3000 })

    // 숨기기 토글
    fireEvent.click(within(panel).getByRole('switch', { name: '토마스 메시지 숨기기' }))
    await waitFor(() => expect(row(root, '-r1')).toBeNull())

    // 깨진 저널: 안내 박스 없이 저널 칸에 "?" → 저널 칸을 눌러 링크 주소로 바꾸기
    expect(within(panel).queryByText(/저널이 PC 폴더 경로라/)).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '토마스 저널 바꾸기' })).toHaveTextContent('?')
    fireEvent.click(within(panel).getByRole('button', { name: '토마스 저널 바꾸기' }))
    const dialog = screen.getByRole('dialog', { name: '토마스 저널' })
    fireEvent.change(within(dialog).getByLabelText('저널 이미지 주소'), { target: { value: 'javascript:alert(1)' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('https://')
    fireEvent.change(within(dialog).getByLabelText('저널 이미지 주소'), { target: { value: 'https://i.imgur.com/t.png' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }))
    await waitFor(() => expect(saved().characters['토마스']).toMatchObject({ avatar: 'https://i.imgur.com/t.png', hidden: true }), { timeout: 3000 })
    expect(within(panel).getByRole('button', { name: '토마스 저널 바꾸기' }).querySelector('img')).toHaveAttribute('src', 'https://i.imgur.com/t.png')

    fireEvent.change(within(panel).getByLabelText('찾을 글자'), { target: { value: '서가' } })
    expect(within(panel).getByText('1곳 찾음')).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('바꿀 글자'), { target: { value: '책장' } })
    fireEvent.click(within(panel).getByRole('button', { name: '모두 바꾸기' }))
    await waitFor(() => expect(saved().messages[1].text).toBe('책장 번호가 이상해요.'), { timeout: 3000 })
  })

  it('룰 칸 없음 (예전 룰 값은 그대로) · 로그 목록에는 플랫폼 칩 · 안내와 내보내기는 미리보기 위아래', async () => {
    const fake = createFakeSupabase()
    const doc = fake.control.insertDocument({ type: 'log', title: '안개 낀 도서관', content: { ...serializeLog(parseRoll20Log(SAMPLE).content), rule: '크툴루의 부름 7판' } })
    const client = fake.client
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    await stage()
    expect(screen.queryByLabelText('룰')).toBeNull()
    expect(screen.queryByText('크툴루의 부름 7판')).toBeNull()

    const preview = screen.getByRole('region', { name: '로그 미리보기' })
    expect(within(preview).getByText(/원본 파일은 서버에 올리지 않아요/)).toBeInTheDocument()
    const exportBar = within(preview).getByRole('group', { name: '내보내기' })
    expect(within(exportBar).getByRole('button', { name: /HTML 파일 저장/ })).toBeInTheDocument()
    expect(within(exportBar).getByRole('button', { name: /블로그용 코드 복사/ })).toBeInTheDocument()

    // 편집 화면 위쪽 "로그 목록" 버튼 (사이드바 메뉴에도 같은 이름이 있다)
    fireEvent.click(screen.getAllByRole('link', { name: '로그 목록' }).find((a) => a.classList.contains('btn'))!)
    expect(screen.getByTestId('location').textContent).toBe('/logs')
    const table = await screen.findByRole('table', { name: '문서 목록' })
    // 로그 목록: 룰 · 공개 범위 칸 없이 플랫폼 칩
    expect(within(table).getByRole('columnheader', { name: '플랫폼' })).toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: '룰' })).not.toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: '공개 범위' })).not.toBeInTheDocument()
    expect(within(table).getByText('Roll20')).toHaveClass('kind-chip', 'tone-green')
    expect(within(table).getAllByRole('row')[1].querySelector('.item-square')).toHaveClass('tone-green')
    expect(table).not.toHaveTextContent('크툴루의 부름 7판')
  })

  it('휴대폰: 메시지를 누르면 아래에서 메뉴가 열린다', async () => {
    stubMobile()
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()

    fireEvent.click(row(root, '-g2').querySelector('.message')!)
    const sheet = screen.getByRole('dialog', { name: '메시지 편집 메뉴' })
    expect(within(sheet).getByRole('button', { name: /수정/ })).toBeEnabled()
    fireEvent.click(within(sheet).getByRole('button', { name: /복제/ }))
    await waitFor(() => expect(saved().messages).toHaveLength(6), { timeout: 3000 })
    expect(screen.queryByRole('dialog', { name: '메시지 편집 메뉴' })).not.toBeInTheDocument()
  })

  it('Roll20 형식이 아닌 로그는 기본 편집기로 안내하고, /documents 로 연 Roll20 로그는 로그 편집으로 넘긴다', async () => {
    const fake = createFakeSupabase()
    const plain = fake.control.insertDocument({ type: 'log', title: '1단계 로그', content: { text: '예전 로그' } })
    renderApp(`/studio/log/roll20/${plain.id}`, { client: fake.client })
    expect(await screen.findByRole('link', { name: /기본 편집기에서 열기/ })).toHaveAttribute('href', `/documents/${plain.id}`)

    const { client, row: doc } = seedLog()
    renderApp(`/documents/${doc.id}`, { client })
    await waitFor(() => expect(screen.getAllByTestId('location').at(-1)?.textContent).toBe(`/studio/log/roll20/${doc.id}`))
  })
})

describe('Roll20 로그 편집 — 귓속말 항목 · 원래 색', () => {
  /** /w 귓속말 + /gr GM 굴림이 있는 로그 */
  const WHISPERS = `<html><head><title>Chat Log for 귓속말</title></head><body><div id="textchat" class="textchatcontainer"><div class="content">
<div class="message general" data-messageid="-a1"><div class="spacer"></div><span class="by">엘리너:</span>안녕하세요.</div>
<div class="message private whisper" data-messageid="-a2"><div class="spacer"></div><span class="by">(To GM):</span>몰래 말해요.</div>
<div class="message rollresult private" data-messageid="-a3"><div class="spacer"></div><span class="by">엘리너:</span><div class="formula">rolling 1d100</div></div>
<div class="message rollresult" data-messageid="-a4"><div class="spacer"></div><span class="by">엘리너:</span><div class="formula">rolling 1d6</div></div>
</div></div></body></html>`

  function seed(extra: Record<string, unknown> = {}) {
    const fake = createFakeSupabase()
    const content = { ...serializeLog(parseRoll20Log(WHISPERS).content), ...extra }
    const doc = fake.control.insertDocument({ type: 'log', title: '귓속말', content: content as never })
    const saved = () => resolveLog(fake.control.tables.documents.find((d) => d.id === doc.id)!.content as never)
    return { ...fake, doc, saved }
  }

  it('/w 귓속말과 /gr GM 굴림을 묶은 귓속말 항목이 desc 서술 아래에 있고, 귓속말 색이 캐릭터 색보다 우선한다', async () => {
    const { client, doc, saved } = seed({ characters: { 엘리너: { bg: '#ffdddd', color: '#aa0000' } } })
    expect(saved().messages.find((m) => m.id === '-a3')).toMatchObject({ kind: 'roll', private: true })
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    const rows = [...panel.querySelectorAll('.char-row')].map((r) => r.querySelector('.char-name')!.textContent)
    expect(rows.slice(0, 3)).toEqual(['desc 서술', '귓속말 2개', '엘리너'])

    fireEvent.click(within(panel).getByRole('button', { name: /귓속말 배경 색/ }))
    const picker = within(panel).getByLabelText('귓속말 배경 색 고르기') as HTMLInputElement
    picker.value = '#eeeeff'
    picker.dispatchEvent(new Event('change'))
    await waitFor(() => expect(saved().characters.__whisper__).toEqual({ bg: '#eeeeff' }), { timeout: 3000 })
    const bg = (id: string) => row(root, id).querySelector<HTMLElement>('.message')!.style.backgroundColor
    // 귓속말(/w)과 GM 굴림(/gr)은 귓속말 배경, 일반 대사·공개 굴림은 캐릭터 배경
    expect(bg('-a2')).toBe('rgb(238, 238, 255)')
    expect(bg('-a3')).toBe('rgb(238, 238, 255)')
    expect(bg('-a1')).toBe('rgb(255, 221, 221)')
    expect(bg('-a4')).toBe('rgb(255, 221, 221)')
    // 귓속말에서 고르지 않은 이름 색은 캐릭터 설정을 따른다
    expect(row(root, '-a3').querySelector<HTMLElement>('.by')!.style.color).toBe('rgb(170, 0, 0)')

    fireEvent.click(within(panel).getByRole('switch', { name: '귓속말 메시지 숨기기' }))
    await waitFor(() => expect(row(root, '-a2')).toBeNull())
    expect(row(root, '-a3')).toBeNull()
    expect(row(root, '-a4')).toBeTruthy()
  })

  it('예전 "귓속말 숨기기"를 켠 로그는 그대로 숨기고, 귓속말 항목에서 끄면 함께 꺼진다', async () => {
    const { client, doc, saved } = seed({ options: { hideWhispers: true } })
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    expect(row(root, '-a2')).toBeNull()
    const toggle = screen.getByRole('switch', { name: '귓속말 메시지 숨기기' })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    await waitFor(() => expect(row(root, '-a2')).toBeTruthy())
    await waitFor(() => expect(saved().options.hideWhispers).toBe(false), { timeout: 3000 })
    expect(saved().characters.__whisper__).toEqual({})
  })

  it('귓속말이 없는 로그에는 귓속말 항목이 없다', async () => {
    const fake = createFakeSupabase()
    const plain = `<html><body><div class="textchatcontainer"><div class="content"><div class="message general" data-messageid="-p1"><span class="by">엘리너:</span>안녕.</div></div></div></body></html>`
    const doc = fake.control.insertDocument({ type: 'log', title: '평범', content: serializeLog(parseRoll20Log(plain).content) })
    renderApp(`/studio/log/roll20/${doc.id}`, { client: fake.client })
    await stage()
    expect(screen.queryByRole('switch', { name: '귓속말 메시지 숨기기' })).not.toBeInTheDocument()
  })

  it('색 동그라미: 고른 색이 없으면 불러온 로그의 원래 색을 보여 준다 (저장하지 않음)', async () => {
    const { client, doc, saved } = seed()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    await stage()
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    // Roll20 기본: 일반 메시지 배경 #f1f1f1, 귓속말 배경 #f2f5d3
    await waitFor(() => expect(within(panel).getByRole('button', { name: /^엘리너 배경 색/ })).toHaveAccessibleName('엘리너 배경 색 (#f1f1f1, 원래 색)'))
    expect(within(panel).getByRole('button', { name: /^귓속말 배경 색/ })).toHaveAccessibleName('귓속말 배경 색 (#f2f5d3, 원래 색)')
    expect(within(panel).getByRole('button', { name: /^엘리너 배경 색/ })).toHaveStyle({ background: '#f1f1f1' })
    expect(saved().characters).toEqual({})
  })
})

describe('Roll20 로그 편집 — 이름 직접 고치기', () => {
  it('이름을 더블 클릭해 고친다: 기존 캐릭터(대소문자 무시)면 그 캐릭터로, 처음 보는 이름이면 새 캐릭터 · 그 메시지만', async () => {
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    openEdit(row(root, '-g1').querySelector('.message')!)
    fireEvent.doubleClick(row(root, '-g1').querySelector('.by')!)
    const input = within(root).getByRole('combobox', { name: '캐릭터 이름' }) as HTMLInputElement
    expect(input.value).toBe('엘리너')
    // 앞뒤 공백은 빼고 기존 캐릭터로 옮긴다 (대소문자 무시는 아래 테스트)
    fireEvent.change(input, { target: { value: '  토마스 ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(saved().messages[1]).toMatchObject({ id: '-g1', speaker: '토마스', avatar: './x_files/b.png' }), { timeout: 3000 })
    // 이어지는 메시지(-g2)는 그대로
    expect(saved().messages[2]).toMatchObject({ id: '-g2', speaker: '엘리너' })

    fireEvent.doubleClick(row(root, '-g1').querySelector('.by')!)
    const again = within(root).getByRole('combobox', { name: '캐릭터 이름' })
    fireEvent.change(again, { target: { value: '사서' } })
    fireEvent.keyDown(again, { key: 'Enter' })
    await waitFor(() => expect(saved().messages[1]).toMatchObject({ id: '-g1', speaker: '사서' }), { timeout: 3000 })
    expect(saved().messages[1].avatar).toBeUndefined()
    // 새 캐릭터 항목이 패널에 생긴다
    const panel = screen.getByRole('complementary', { name: '로그 편집' })
    expect(within(panel).getByRole('switch', { name: '사서 메시지 숨기기' })).toBeInTheDocument()

    // Esc 는 취소
    fireEvent.doubleClick(row(root, '-g1').querySelector('.by')!)
    const cancel = within(root).getByRole('combobox', { name: '캐릭터 이름' })
    fireEvent.change(cancel, { target: { value: '아무개' } })
    fireEvent.keyDown(cancel, { key: 'Escape' })
    expect(within(root).queryByRole('combobox', { name: '캐릭터 이름' })).not.toBeInTheDocument()
    expect(saved().messages[1].speaker).toBe('사서')
  })

  it('대소문자만 다른 이름은 기존 캐릭터 이름으로 맞춘다', () => {
    const content = parseRoll20Log(SAMPLE).content
    content.messages[1] = { ...content.messages[1], speaker: 'Toast' }
    expect(resolveTypedSpeaker(content, 'toast')).toBe('Toast')
    expect(resolveTypedSpeaker(content, ' TOAST ')).toBe('Toast')
    expect(resolveTypedSpeaker(content, 'Toaster')).toBe('Toaster')
    expect(resolveTypedSpeaker(content, '   ')).toBeNull()
  })

  it('휴대폰: 캐릭터 바꾸기 목록 아래의 이름 직접 입력 칸', async () => {
    stubMobile()
    const { client, row: doc, saved } = seedLog()
    renderApp(`/studio/log/roll20/${doc.id}`, { client })
    const root = await stage()
    fireEvent.click(row(root, '-g2').querySelector('.message')!)
    fireEvent.click(screen.getByRole('button', { name: /^수정/ }))
    fireEvent.mouseDown(row(root, '-g2').querySelector('.speaker-btn')!)
    const menu = within(root).getByRole('menu', { name: '캐릭터 바꾸기' })
    const typed = within(menu).getByRole('combobox', { name: '이름 직접 입력' })
    fireEvent.change(typed, { target: { value: '토마스' } })
    fireEvent.click(within(menu).getByRole('button', { name: '적용' }))
    await waitFor(() => expect(saved().messages[2]).toMatchObject({ id: '-g2', speaker: '토마스' }), { timeout: 3000 })
  })
})


describe('Roll20 로그 편집 — 표정 (2026-12-07)', () => {
  it('표정이 있는 캐릭터는 수정 중 드롭다운으로 그 메시지 저널을 바꾸고, 이어진 메시지도 이름 · 저널이 다시 보인다', async () => {
    const fake = createFakeSupabase()
    const parsed = parseRoll20Log(SAMPLE).content
    parsed.characters['엘리너'] = { faces: [{ id: 'f1', name: '놀람', avatar: 'https://example.com/shock.png' }, { id: 'f2', name: '' }] }
    const doc = fake.control.insertDocument({ type: 'log', title: '표정', content: serializeLog(parsed) })
    const saved = () => resolveLog(fake.control.tables.documents.find((d) => d.id === doc.id)!.content as never)
    const [, first, second] = parsed.messages.map((m) => m.id)
    expect(parsed.messages[2].speaker).toBe('엘리너')
    renderApp(`/studio/log/roll20/${doc.id}`, { client: fake.client })
    const root = await stage()

    // 패널: ▼ 에 표정 수, 펼치면 표정 칸
    const toggle = screen.getByRole('button', { name: '엘리너 표정 펼치기' })
    expect(toggle).toHaveTextContent('2')
    fireEvent.click(toggle)
    expect(within(screen.getByRole('group', { name: '엘리너 표정' })).getByLabelText('엘리너 표정 2 이름')).toHaveAttribute('placeholder', '표정 2')

    // 이어진 메시지는 이름이 숨어 있다 → 수정 중 드롭다운은 오른쪽 위
    expect(row(root, second).querySelector('.by')).toBeNull()
    openEdit(row(root, second).querySelector('.message')!)
    const pick = within(root).getByRole('combobox', { name: '엘리너 표정' })
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['기본', '놀람', '표정 2'])
    fireEvent.change(pick, { target: { value: 'f1' } })
    await waitFor(() => expect(saved().messages[2].face).toBe('f1'), { timeout: 3000 })
    fireEvent.keyDown(within(root).getByRole('textbox', { name: '메시지 내용' }), { key: 'Escape' })
    await waitFor(() => expect(row(root, second).querySelector('.avatar img')).toHaveAttribute('src', 'https://example.com/shock.png'))
    expect(row(root, second).querySelector('.by')).toHaveTextContent('엘리너')
    // 첫 메시지는 원래 저널 그대로
    expect(row(root, first).querySelector('.avatar img')).toHaveAttribute('src', 'https://files.d20.io/a.png')

    // 되돌리기 → 기본
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(saved().messages[2].face).toBeUndefined(), { timeout: 3000 })
  })
})

describe('Roll20 로그 편집 — 이미지 링크 (2026-12-07)', () => {
  it('이미지를 감싼 링크를 눌러도 이동하지 않고 선택되며, 더블 클릭하면 이미지 바꾸기 창', async () => {
    const fake = createFakeSupabase()
    const parsed = parseRoll20Log(SAMPLE).content
    parsed.messages[0] = { id: 'img1', kind: 'desc', html: '<a href="./Chat Log_files/a.png"><img src="https://imgur.com/a.png" alt="img"></a>' }
    const doc = fake.control.insertDocument({ type: 'log', title: '이미지', content: serializeLog(parsed) })
    renderApp(`/studio/log/roll20/${doc.id}`, { client: fake.client })
    const root = await stage()
    const link = row(root, 'img1').querySelector('a')!
    expect(link).toHaveAttribute('href', 'https://imgur.com/a.png') // PC 경로는 그릴 때 이미지 주소로
    const img = link.querySelector('img')!
    expect(fireEvent.click(img)).toBe(false) // 기본 동작(링크 이동)을 막았다
    expect(row(root, 'img1')).toHaveAttribute('aria-selected', 'true')
    fireEvent.doubleClick(img)
    expect(await screen.findByRole('dialog', { name: /이미지/ })).toBeInTheDocument()
  })
})
