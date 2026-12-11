import { TextReader, Uint8ArrayWriter, ZipWriter, configure } from '@zip.js/zip.js'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'
import { characterContent, newCharacterContent, resolveCharacter, setFieldValue } from '../character/model'
import { buildRulePackage } from './ruleFile'
import manifest from './testRule/rule.json?raw'
import html from './testRule/sheet.html?raw'

configure({ useWebWorkers: false })

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
})

type Fake = ReturnType<typeof createFakeSupabase>
type DocRow = { id: string; content: Record<string, unknown> }

/** 룰 파일 하나를 이미 등록한 계정 */
function withRule(fake: Fake, overrides: Record<string, unknown> = {}) {
  const pkg = buildRulePackage({ manifest, html, css: '.sheet { color: #222 }', images: {} })
  fake.control.tables.rule_files.push({
    id: 'rule-1',
    owner_id: 'user-1',
    rule_key: pkg.manifest.key,
    name: pkg.manifest.name,
    file_version: 1,
    color: 3,
    manifest: pkg.manifest,
    template: pkg.template,
    styles: pkg.styles,
    created_at: '2026-11-29T00:00:00.000Z',
    updated_at: '2026-11-29T00:00:00.000Z',
    ...overrides,
  })
}

function character(name: string, extra: Record<string, unknown> = {}) {
  const v = resolveCharacter(newCharacterContent(), '')
  return characterContent(extra, { profile: setFieldValue(v.profile, 'name', name), scenarios: [], rules: [] })
}

/** 시트(Shadow DOM) 안의 요소 */
function sheetRoot(): ShadowRoot {
  const host = document.querySelector('.sheet-frame')
  if (!host?.shadowRoot) throw new Error('시트가 없어요')
  return host.shadowRoot
}
const q = <T extends Element>(sel: string) => sheetRoot().querySelector<T>(sel)!

async function openSheetTab(fake: Fake, content = character('한서윤')) {
  const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content })
  renderApp(`/characters/${row.id}`, { client: fake.client })
  fireEvent.click(await screen.findByRole('tab', { name: '캐릭터 시트' }))
  return row
}

describe('캐릭터 시트 (4-2)', () => {
  it('편집 화면에서 룰을 추가하고, 칸을 고치면 계산이 따라오고, 저장하면 시트 값이 남는다', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    const row = await openSheetTab(fake)
    // 보기 화면: 시트가 없으면 편집에서 추가하라는 안내
    expect(await screen.findByText('아직 만든 캐릭터 시트가 없어요.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(await screen.findByRole('button', { name: /룰 추가/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: '테스트 룰' }))
    await waitFor(() => expect(document.querySelector('.sheet-frame')?.shadowRoot?.querySelector('[data-field="str"]')).toBeTruthy())
    // 룰이 하나면 고르기 목록 없이 칩만
    expect(document.querySelector('.sheet-rule-pick.single')?.textContent).toBe('테스트 룰')
    expect(screen.queryByRole('button', { name: /^룰:/ })).toBeNull()

    // 시작값 5 · 5 · 5 → 체력 20, 직업 점수(재주×4) 20
    expect(q('[data-key="hp"]').textContent).toBe('20')
    expect(q<HTMLInputElement>('[data-field="job"]').value).toBe('20')
    fireEvent.input(q('[data-field="str"]'), { target: { value: '12' } })
    await waitFor(() => expect(q('[data-key="hp"]').textContent).toBe('34'))
    expect(q('[data-key="rank"]').textContent).toBe('중')

    // 고칠 수 있는 계산 칸: 직접 넣으면 그 값, 비우면 다시 계산한 값
    fireEvent.input(q('[data-field="job"]'), { target: { value: '70' } })
    await waitFor(() => expect(q('[data-key="left"]').textContent).toBe('70'))
    fireEvent.input(q('[data-field="job"]'), { target: { value: '' } })
    await waitFor(() => expect(q('[data-key="left"]').textContent).toBe('20'))

    // 목록: 최소 2줄, 줄 추가 · 줄 안 계산 · 바깥 합계
    expect(sheetRoot().querySelectorAll('[data-row-index]')).toHaveLength(2)
    expect(q<HTMLElement>('[data-add-row="skills"]').hidden).toBe(false)
    fireEvent.click(q('[data-add-row="skills"]'))
    await waitFor(() => expect(sheetRoot().querySelectorAll('[data-row-index]')).toHaveLength(3))
    fireEvent.input(sheetRoot().querySelectorAll('[data-field="points"]')[2], { target: { value: '15' } })
    await waitFor(() => expect(q('[data-key="left"]').textContent).toBe('5'))
    expect(sheetRoot().querySelectorAll('[data-key="total"]')[2].textContent).toBe('25')
    // data-max="3": 다 차면 줄 추가 버튼이 숨고, 눌러도 늘지 않는다
    expect(q<HTMLElement>('[data-add-row="skills"]').hidden).toBe(true)
    fireEvent.click(q('[data-add-row="skills"]'))
    expect(sheetRoot().querySelectorAll('[data-row-index]')).toHaveLength(3)

    // 편집 화면에서는 빈 메모 칸도 보인다
    expect(q<HTMLElement>('.memo').hidden).toBe(false)
    // data-grow: 편집 화면에서도 글 길이만큼 높이를 맞춘다 (jsdom 은 scrollHeight 0 → 2px)
    expect(q<HTMLTextAreaElement>('[data-field="memo"]').style.height).toBe('2px')
    // 룰 CSS 가 칸을 flex: 1 로 늘여도 줄이 잘리지 않게 min-height 도 같이 (2026-12-06, 인세인 사명)
    expect(q<HTMLTextAreaElement>('[data-field="memo"]').style.minHeight).toBe('2px')

    // 체크 → data-show. 드롭다운 선택지는 숨기고 고를 수도 없게 (Safari 대비, 2026-12-05)
    expect(q<HTMLElement>('[data-show]').hidden).toBe(true)
    const dark = q<HTMLOptionElement>('option[value="어둠"]')
    expect([dark.hidden, dark.disabled]).toEqual([true, true])
    fireEvent.click(q('[data-field="hurt"]'))
    await waitFor(() => expect(q<HTMLElement>('[data-show]').hidden).toBe(false))
    expect([dark.hidden, dark.disabled]).toEqual([false, false])

    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => {
      const saved = (fake.control.tables.documents as DocRow[]).find((d) => d.id === row.id)!.content
      const sheets = saved.sheets as { ruleKey: string; rule: string; versions: { name: string; values: Record<string, unknown> }[] }[]
      expect(sheets).toHaveLength(1)
      expect(sheets[0]).toMatchObject({ ruleKey: 'test-rule', rule: '테스트 룰' })
      expect(sheets[0].versions[0].name).toBe('기본')
      expect(sheets[0].versions[0].values).toMatchObject({ str: '12', hurt: true })
      expect(sheets[0].versions[0].values).not.toHaveProperty('job')
      expect((sheets[0].versions[0].values.skills as unknown[]).length).toBe(3)
      expect((saved.summary as { rules: string[] }).rules).toEqual(['테스트 룰'])
    })
    // 보기 화면: 입력 칸은 읽기 전용, 줄 추가 버튼은 숨김
    await waitFor(() => expect(sheetRoot().host.getAttribute('data-mode')).toBe('view'))
    expect(q<HTMLInputElement>('[data-field="str"]').readOnly).toBe(true)
    expect(q<HTMLInputElement>('[data-field="hurt"]').disabled).toBe(true)
    // 보기 화면: 빈 칸 숨기기 (data-hide-empty) · 빈 목록 줄 숨기기
    expect(q<HTMLElement>('.memo').hidden).toBe(true)
    expect(q<HTMLElement>('.side').hidden).toBe(true)
    expect([...sheetRoot().querySelectorAll<HTMLElement>('[data-row-index]')].map((r) => r.hidden)).toEqual([true, true, false])
  })

  it('룰이 여럿이면 룰 칩을 눌러 목록에서 고른다 (↑↓ · Enter · Esc)', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    const a = { id: 'sh-a', ruleKey: 'test-rule', rule: '테스트 룰', versions: [{ id: 'va', name: '기본', values: {} }], current: 'va' }
    const b = { id: 'sh-b', ruleKey: 'gone-rule', rule: '사라진 룰', versions: [{ id: 'vb', name: '기본', values: {} }], current: 'vb' }
    await openSheetTab(fake, character('한서윤', { sheets: [a, b] }))
    const pick = await screen.findByRole('button', { name: '룰: 테스트 룰' })
    expect(pick).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(pick)
    const list = screen.getByRole('listbox', { name: '룰' })
    const opts = within(list).getAllByRole('option')
    expect(opts.map((o) => o.textContent)).toEqual(['테스트 룰', '사라진 룰'])
    expect(opts[0]).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(opts[1])
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(await screen.findByRole('button', { name: '룰: 사라진 룰' })).toBeInTheDocument()
    expect(await screen.findByText(/다시 등록하면 보여요/)).toBeInTheDocument()
    // 키보드: ↓ 로 열고 ↓ · Enter 로 고르기, Esc 로 닫기
    fireEvent.keyDown(screen.getByRole('button', { name: '룰: 사라진 룰' }), { key: 'ArrowDown' })
    const list2 = screen.getByRole('listbox', { name: '룰' })
    fireEvent.keyDown(list2, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.keyDown(screen.getByRole('button', { name: '룰: 사라진 룰' }), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('listbox', { name: '룰' }), { key: 'ArrowDown' })
    fireEvent.click(within(screen.getByRole('listbox', { name: '룰' })).getAllByRole('option')[0])
    expect(await screen.findByRole('button', { name: '룰: 테스트 룰' })).toBeInTheDocument()
  })

  it('보기 화면에서는 고쳐도 값이 바뀌지 않는다 · 인적사항을 고쳐도 시트 저장 값은 그대로', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    const legacy = { rule: '예전 룰' }
    const sheet = {
      id: 'sh-1',
      ruleKey: 'test-rule',
      rule: '테스트 룰',
      versions: [{ id: 'v-1', name: '기본', values: { str: '8', memo: '비밀 메모', side: '빛' }, note: '모르는 키' }],
      current: 'v-1',
      extra: 1,
    }
    const row = await openSheetTab(fake, character('한서윤', { sheets: [legacy, sheet] }))
    await waitFor(() => expect(q<HTMLInputElement>('[data-field="str"]').value).toBe('8'))
    fireEvent.input(q('[data-field="str"]'), { target: { value: '99' } })
    expect(q('[data-key="hp"]').textContent).toBe('26')
    expect(q<HTMLElement>('.memo').hidden).toBe(false)
    // 고른 값이 있는 드롭다운은 보기 화면에서도 보인다
    expect(q<HTMLElement>('.side').hidden).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '한서윤2' } })
    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => {
      const saved = (fake.control.tables.documents as DocRow[]).find((d) => d.id === row.id)!.content
      expect(saved.sheets).toEqual([legacy, sheet])
    })
  })

  it('룰 파일이 계정에 없으면 값은 그대로 두고 다시 등록하라고 알린다', async () => {
    const fake = createFakeSupabase()
    const sheet = { id: 'sh-1', ruleKey: 'gone', rule: '사라진 룰', versions: [{ id: 'v', name: '기본', values: { a: '1' } }], current: 'v' }
    await openSheetTab(fake, character('한서윤', { sheets: [sheet] }))
    expect(await screen.findByText('‘사라진 룰’ 룰 파일이 없어요. 다시 등록하면 보여요.')).toBeInTheDocument()
    expect(screen.getByText('이 캐릭터에 적어 둔 시트 값은 그대로 남아 있어요.')).toBeInTheDocument()
  })
})

describe('내 룰 (설정)', () => {
  it('목록 · 칩 색 바꾸기 · 지우기 (캐릭터 값은 그대로)', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    renderApp('/settings/rules', { client: fake.client })
    const table = await screen.findByRole('table', { name: '내 룰' })
    expect(within(table).getByText('테스트 룰')).toHaveClass('rule-tone-3')
    fireEvent.click(within(table).getByRole('button', { name: /색 바꾸기/ }))
    fireEvent.click(screen.getByRole('radio', { name: '보라' }))
    await waitFor(() => expect(within(table).getByText('테스트 룰')).toHaveClass('rule-tone-7'))
    expect(fake.control.tables.rule_files[0].color).toBe(7)

    fireEvent.click(within(table).getByRole('button', { name: '테스트 룰 룰 파일 지우기' }))
    const dialog = screen.getByRole('dialog', { name: '룰 파일을 지울까요?' })
    fireEvent.click(within(dialog).getByRole('button', { name: '지우기' }))
    expect(await screen.findByText('아직 등록한 룰이 없어요.')).toBeInTheDocument()
    expect(fake.control.tables.rule_files).toHaveLength(0)
  })

  it('룰 등록: 암호 ZIP → 확인 → 등록, 같은 룰은 바꿔서 등록', async () => {
    const fake = createFakeSupabase()
    renderApp('/settings/rules', { client: fake.client })
    expect(await screen.findByText('아직 등록한 룰이 없어요.')).toBeInTheDocument()

    const writer = new ZipWriter(new Uint8ArrayWriter(), { password: 'book', encryptionStrength: 3 })
    await writer.add('rule.json', new TextReader(manifest))
    await writer.add('sheet.html', new TextReader(html))
    const zip = new File([await writer.close()], 'test-rule.zip', { type: 'application/zip' })

    const register = async (password: string) => {
      fireEvent.click(screen.getAllByRole('button', { name: /룰 (파일 )?등록/ })[0])
      const dialog = screen.getByRole('dialog', { name: '룰 등록' })
      fireEvent.change(within(dialog).getByLabelText('룰 파일'), { target: { files: [zip] } })
      fireEvent.change(within(dialog).getByLabelText('암호'), { target: { value: password } })
      fireEvent.click(within(dialog).getByRole('button', { name: '파일 읽기' }))
      return dialog
    }

    let dialog = await register('nope')
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('암호가 맞지 않아요.')
    fireEvent.change(within(dialog).getByLabelText('암호'), { target: { value: 'book' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '파일 읽기' }))
    expect(await within(dialog).findByText('칸 11 · 계산 10 · 목록 1')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: '노랑' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(dialog).getByRole('button', { name: '등록' }))
    await waitFor(() => expect(fake.control.tables.rule_files).toHaveLength(1))
    expect(fake.control.tables.rule_files[0]).toMatchObject({ rule_key: 'test-rule', name: '테스트 룰', color: 3 })
    expect(String(fake.control.tables.rule_files[0].template)).toContain('data-field="str"')
    expect(await screen.findByRole('table', { name: '내 룰' })).toBeInTheDocument()

    dialog = await register('book')
    expect(await within(dialog).findByText(/이미 등록한/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '바꿔서 등록' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '룰 등록' })).not.toBeInTheDocument())
    expect(fake.control.tables.rule_files).toHaveLength(1)
  })
})

describe('버전 · 시트 지우기 · 코코포리아 복사 (4-3)', () => {
  const sheet = (versions: { id: string; name: string; values: Record<string, unknown> }[], current = versions[0].id) => ({
    id: 'sh-1',
    ruleKey: 'test-rule',
    rule: '테스트 룰',
    versions,
    current,
  })
  const saved = (fake: Fake, id: string) => (fake.control.tables.documents as DocRow[]).find((d) => d.id === id)!.content

  it('버전 복사 → "(사본)" 으로 바로 열고, 이름 바꾸기 · 지우기 · 저장', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    const row = await openSheetTab(fake, character('한서윤', { sheets: [sheet([{ id: 'v1', name: '기본', values: { str: '8' } }])] }))
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(await screen.findByRole('button', { name: /버전 복사/ }))
    const pick = screen.getByRole('combobox', { name: '버전' }) as HTMLSelectElement
    expect([...pick.options].map((o) => o.text)).toEqual(['기본', '기본 (사본)'])
    expect(pick.selectedOptions[0].text).toBe('기본 (사본)')
    // 사본에서 고친 값은 원본에 닿지 않는다
    await waitFor(() => expect(q<HTMLInputElement>('[data-field="str"]').value).toBe('8'))
    fireEvent.input(q('[data-field="str"]'), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText('버전 이름'), { target: { value: '2회차 이후' } })
    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => {
      const s = (saved(fake, row.id).sheets as { versions: { name: string; values: Record<string, unknown> }[]; current: string }[])[0]
      expect(s.versions.map((v) => [v.name, v.values.str])).toEqual([
        ['기본', '8'],
        ['2회차 이후', '15'],
      ])
    })

    // 보기 화면에서 다른 버전을 열어 봐도 저장 값은 그대로
    await waitFor(() => expect(screen.getByRole('button', { name: /편집/ })).toBeInTheDocument())
    const before = JSON.stringify(saved(fake, row.id).sheets)
    fireEvent.change(screen.getByRole('combobox', { name: '버전' }), { target: { value: 'v1' } })
    await waitFor(() => expect(q<HTMLInputElement>('[data-field="str"]').value).toBe('8'))
    expect(screen.queryByRole('button', { name: /^저장/ })).not.toBeInTheDocument()
    expect(JSON.stringify(saved(fake, row.id).sheets)).toBe(before)

    // 편집: 버전 지우기 (확인 창)
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(await screen.findByRole('button', { name: '버전 지우기' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: '버전을 지울까요?' })).getByRole('button', { name: '버전 지우기' }))
    await waitFor(() => expect([...(screen.getByRole('combobox', { name: '버전' }) as HTMLSelectElement).options]).toHaveLength(1))
    expect(screen.getByRole('button', { name: '버전 지우기' })).toBeDisabled()
  })

  it('시트 지우기는 delete sheet 를 입력해야 하고, 저장하면 그 시트만 빠진다', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    const legacy = { rule: '예전 룰' }
    const row = await openSheetTab(fake, character('한서윤', { sheets: [legacy, sheet([{ id: 'v1', name: '기본', values: {} }])] }))
    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    fireEvent.click(await screen.findByRole('button', { name: /시트 지우기/ }))
    const dialog = screen.getByRole('dialog', { name: '시트를 지울까요?' })
    const confirm = within(dialog).getByRole('button', { name: '시트 지우기' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'delete sheet' } })
    fireEvent.click(confirm)
    expect(await screen.findByText('이 캐릭터에 시트를 만들 룰을 골라 주세요.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => expect(saved(fake, row.id).sheets).toEqual([legacy]))
  })

  it('코코포리아 복사: 보는 버전의 값으로 JSON 을 클립보드에', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    await openSheetTab(
      fake,
      character('한서윤', {
        sheets: [
          sheet(
            [
              { id: 'v1', name: '기본', values: { str: '8' } },
              { id: 'v2', name: '성장', values: { str: '12', skills: [{ _id: 'a', name: '검술', points: '20' }] } },
            ],
            'v2',
          ),
        ],
      }),
    )
    const written: Record<string, Blob>[] = []
    Object.defineProperty(navigator, 'clipboard', {
      value: { write: vi.fn((items: { parts: Record<string, Blob> }[]) => (written.push(items[0].parts), Promise.resolve())) },
      configurable: true,
    })
    vi.stubGlobal(
      'ClipboardItem',
      class {
        readonly parts: Record<string, Blob>
        constructor(parts: Record<string, Blob>) {
          this.parts = parts
        }
      },
    )
    fireEvent.click(await screen.findByRole('button', { name: /코코포 API 복사/ }))
    expect(await screen.findByText(/코코포리아 방에서/)).toBeInTheDocument()
    const json = JSON.parse(await written[0]['text/plain'].text())
    expect(json.kind).toBe('character')
    expect(json.data.name).toBe('한서윤')
    expect(json.data.commands).toBe('능력 판정\nCC<=60 힘 {체력}\nCC<=30 검술')
    expect(json.data).not.toHaveProperty('iconUrl')
  })
})

describe('성장 자동 반영 (4-3)', () => {
  it('시나리오 기록에서 칸 · 증감을 골라 새 버전으로 반영 (고치지 않은 칸은 틀 시작값에서), 기록에 남는다', async () => {
    const fake = createFakeSupabase()
    withRule(fake)
    const sheet = { id: 'sh-1', ruleKey: 'test-rule', rule: '테스트 룰', versions: [{ id: 'v1', name: '기본', values: { str: '8' } }], current: 'v1' }
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤', { sheets: [sheet] }) })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('tab', { name: '시나리오 기록' }))
    fireEvent.click(screen.getByRole('button', { name: /기록 추가/ }))
    fireEvent.change(screen.getByLabelText('시나리오 이름'), { target: { value: '안개 낀 도서관' } })
    const panel = await screen.findByRole('group', { name: '시트에 반영' })
    expect(within(panel).getByRole('combobox', { name: '반영할 시트' })).toHaveDisplayValue('테스트 룰')
    const apply = within(panel).queryByRole('button', { name: '새 버전으로 반영' })
    if (apply) expect(apply).toBeDisabled()
    fireEvent.click(await within(panel).findByRole('button', { name: /칸 추가/ }))
    fireEvent.click(within(panel).getByRole('button', { name: /칸 추가/ }))
    const fields = within(panel).getAllByRole('combobox', { name: '반영할 칸' })
    expect([...(fields[0] as HTMLSelectElement).options].map((o) => o.text)).toEqual(['칸 고르기', '힘', '재주', '마음'])
    fireEvent.change(fields[0], { target: { value: 'str' } })
    fireEvent.change(within(panel).getAllByLabelText('증감')[0], { target: { value: '2' } })
    fireEvent.change(fields[1], { target: { value: 'dex' } })
    fireEvent.change(within(panel).getAllByLabelText('증감')[1], { target: { value: '-1' } })
    fireEvent.click(within(panel).getByRole('button', { name: '새 버전으로 반영' }))
    expect(await screen.findByText('‘안개 낀 도서관’ 버전을 만들었어요. 저장하면 남아요.')).toBeInTheDocument()
    expect(screen.getByText(/시트 반영 → 버전 ‘안개 낀 도서관’ · 힘 \+2, 재주 -1/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => {
      const content = (fake.control.tables.documents as DocRow[]).find((d) => d.id === row.id)!.content
      const s = (content.sheets as { versions: { name: string; values: Record<string, unknown> }[]; current: string }[])[0]
      expect(s.versions.map((v) => [v.name, v.values.str, v.values.dex])).toEqual([
        ['기본', '8', undefined],
        ['안개 낀 도서관', '10', '4'],
      ])
      const rec = (content.scenarios as Record<string, unknown>[])[0]
      expect(rec.sheetGrowth).toEqual({
        sheetId: 'sh-1',
        items: [
          { key: 'str', label: '힘', delta: 2 },
          { key: 'dex', label: '재주', delta: -1 },
        ],
      })
      expect(rec.applied).toMatchObject([
        {
          sheetId: 'sh-1',
          name: '안개 낀 도서관',
          items: [
            { key: 'str', delta: 2 },
            { key: 'dex', delta: -1 },
          ],
        },
      ])
    })
  })
})

describe('시트 닫기 (2026-12-07 0008 · 2026-12-11 0009)', () => {
  const sheetOf = () => ({
    id: 'sh-1',
    ruleKey: 'test-rule',
    rule: '테스트 룰',
    versions: [
      { id: 'v1', name: '기본', values: { str: '8' } },
      { id: 'v2', name: '성장', values: { str: '12' } },
    ],
    current: 'v1',
  })
  const saved = (fake: Fake, id: string) => (fake.control.tables.documents as DocRow[]).find((d) => d.id === id)!.content

  it('잠겨 있으면 룰 추가 · 버전 복사가 없고, 이미 있는 시트의 수정 · 버전 지우기 · 시트 지우기 · 복사는 된다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: false }
    withRule(fake, { manifest: { ...JSON.parse(manifest), copy: [{ label: '코코포 API 복사', commands: [] }] } })
    const row = await openSheetTab(fake, character('한서윤', { sheets: [sheetOf()] }))
    await waitFor(() => expect(document.querySelector('.sheet-frame')?.shadowRoot?.querySelector('[data-field="str"]')).toBeTruthy())
    // 보기 화면: 코코포 복사는 그대로, 공유는 없음
    expect(screen.getByRole('button', { name: /코코포 API 복사/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /공유/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /편집/ }))
    expect(await screen.findByRole('button', { name: '버전 지우기' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /시트 지우기/ })).toBeInTheDocument()
    await waitFor(() => expect(fake.control.rpcCalls).toContain('my_sheet_policy'))
    expect(screen.queryByRole('button', { name: /버전 복사/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /룰 추가/ })).toBeNull()

    // 값 수정 · 버전 이름 · 버전 지우기는 그대로
    await waitFor(() => expect(q<HTMLInputElement>('[data-field="str"]').value).toBe('8'))
    fireEvent.input(q('[data-field="str"]'), { target: { value: '15' } })
    fireEvent.change(screen.getByRole('combobox', { name: '버전' }), { target: { value: 'v2' } })
    fireEvent.change(screen.getByLabelText('버전 이름'), { target: { value: '2회차' } })
    fireEvent.click(screen.getByRole('button', { name: '버전 지우기' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: '버전을 지울까요?' })).getByRole('button', { name: '버전 지우기' }))
    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => {
      const s = (saved(fake, row.id).sheets as { versions: { name: string; values: Record<string, unknown> }[] }[])[0]
      expect(s.versions.map((v) => [v.name, v.values.str])).toEqual([['기본', '15']])
    })
  })

  it('닫혀 있으면 시트가 없는 캐릭터에는 시트 탭이 없고, 시나리오 기록은 추가되지만 시트에 반영은 없다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: false }
    withRule(fake)
    const row = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤') })
    renderApp(`/characters/${row.id}`, { client: fake.client })
    expect(await screen.findByRole('tab', { name: '인적사항' })).toBeInTheDocument()
    await waitFor(() => expect(fake.control.rpcCalls).toContain('my_sheet_policy'))
    expect(screen.getByRole('tab', { name: '시나리오 기록' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: '캐릭터 시트' })).toBeNull()
    cleanup()

    // 새 캐릭터도 시트 탭 없이
    const fake3 = createFakeSupabase()
    fake3.control.sheetPolicy = { locked: true, admin: false }
    renderApp('/characters/new', { client: fake3.client })
    expect(await screen.findByRole('tab', { name: '인적사항' })).toBeInTheDocument()
    await waitFor(() => expect(fake3.control.rpcCalls).toContain('my_sheet_policy'))
    expect(screen.queryByRole('tab', { name: '캐릭터 시트' })).toBeNull()
    cleanup()

    // 시트가 있는 캐릭터: 시나리오 기록 추가는 되고 "시트에 반영"은 없다
    const fake2 = createFakeSupabase()
    fake2.control.sheetPolicy = { locked: true, admin: false }
    withRule(fake2)
    const row2 = fake2.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤', { sheets: [sheetOf()] }) })
    renderApp(`/characters/${row2.id}`, { client: fake2.client })
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    fireEvent.click(screen.getByRole('tab', { name: '시나리오 기록' }))
    await waitFor(() => expect(fake2.control.rpcCalls).toContain('my_sheet_policy'))
    fireEvent.click(screen.getByRole('button', { name: /기록 추가/ }))
    fireEvent.change(screen.getByLabelText('시나리오 이름'), { target: { value: '안개 낀 도서관' } })
    expect(screen.queryByRole('group', { name: '시트에 반영' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => {
      const content = saved(fake2, row2.id)
      expect((content.scenarios as { title: string }[]).map((x) => x.title)).toEqual(['안개 낀 도서관'])
      expect((content.sheets as { versions: unknown[] }[])[0].versions).toHaveLength(2)
    })
  })

  it('닫혀 있으면 마지막 시트를 지워도 저장 전까지는 탭이 남고, 저장하면 탭이 사라진다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: false }
    withRule(fake)
    const one = { ...sheetOf(), versions: [sheetOf().versions[0]] }
    await openSheetTab(fake, character('한서윤', { sheets: [one] }))
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    fireEvent.click(await screen.findByRole('button', { name: /시트 지우기/ }))
    const dialog = screen.getByRole('dialog', { name: '시트를 지울까요?' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'delete sheet' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '시트 지우기' }))
    expect(await screen.findByText('지금은 캐릭터 시트를 쓸 수 없어요.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '캐릭터 시트' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^저장/ }))
    await waitFor(() => expect(screen.queryByRole('tab', { name: '캐릭터 시트' })).toBeNull())
    expect(screen.getByRole('tab', { name: '인적사항' })).toHaveAttribute('aria-selected', 'true')
  })

  it('닫혀 있으면 룰 파일이 없는 시트는 다시 등록하라고 하지 않는다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: false }
    const sheet = { id: 'sh-1', ruleKey: 'gone', rule: '사라진 룰', versions: [{ id: 'v', name: '기본', values: { a: '1' } }], current: 'v' }
    await openSheetTab(fake, character('한서윤', { sheets: [sheet] }))
    expect(await screen.findByText('‘사라진 룰’ 시트는 지금 볼 수 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /룰 등록/ })).toBeNull()
  })

  it('닫혀 있으면 내 룰 관리에 룰 파일 칸이 없고(내 룰 목록만, 2026-12-11), 계정 설정에서 룰 파일을 지울 수 있다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: false }
    withRule(fake)
    renderApp('/settings/rules', { client: fake.client })
    expect(await screen.findByRole('heading', { name: '내 룰 관리' })).toBeInTheDocument()
    await waitFor(() => expect(fake.control.rpcCalls).toContain('my_sheet_policy'))
    expect(screen.queryByText('룰 파일 (관리자)')).toBeNull()
    cleanup()
    renderApp('/settings', { client: fake.client })
    const card = await screen.findByRole('region', { name: '내 룰 파일' })
    expect(within(card).getByText('테스트 룰')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: '테스트 룰 룰 파일 지우기' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: '룰 파일을 지울까요?' })).getByRole('button', { name: '지우기' }))
    await waitFor(() => expect(fake.control.tables.rule_files).toHaveLength(0))
    await waitFor(() => expect(screen.queryByRole('region', { name: '내 룰 파일' })).toBeNull())
  })

  it('관리자 · 열려 있으면 내 룰 관리 메뉴가 있고 계정 설정에 룰 파일 카드는 없다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: true }
    withRule(fake)
    renderApp('/settings/rules', { client: fake.client })
    expect(await screen.findByRole('table', { name: '내 룰' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '내 룰 관리' })).toBeInTheDocument()
    cleanup()
    const fake2 = createFakeSupabase()
    fake2.control.sheetPolicy = { locked: false, admin: false }
    withRule(fake2)
    renderApp('/settings', { client: fake2.client })
    await waitFor(() => expect(fake2.control.rpcCalls).toContain('my_sheet_policy'))
    expect(await screen.findByRole('link', { name: '내 룰 관리' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '내 룰 파일' })).toBeNull()
  })

  it('관리자는 잠겨 있어도 룰 추가 · 버전 복사 · 시트에 반영을 쓴다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = { locked: true, admin: true }
    withRule(fake)
    await openSheetTab(fake, character('한서윤', { sheets: [sheetOf()] }))
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    expect(await screen.findByRole('button', { name: /버전 복사/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /룰 추가/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: '시나리오 기록' }))
    fireEvent.click(screen.getByRole('button', { name: /기록 추가/ }))
    expect(await screen.findByRole('group', { name: '시트에 반영' })).toBeInTheDocument()
  })

  it('잠금 값을 읽지 못하면 막아 두고, 서버에 0008 이 없으면 막지 않는다', async () => {
    const fake = createFakeSupabase()
    fake.control.sheetPolicy = 'error'
    withRule(fake)
    await openSheetTab(fake, character('한서윤', { sheets: [sheetOf()] }))
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    await waitFor(() => expect(fake.control.rpcCalls).toContain('my_sheet_policy'))
    expect(await screen.findByRole('button', { name: /시트 지우기/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /버전 복사/ })).toBeNull()
    cleanup()

    const fake2 = createFakeSupabase()
    withRule(fake2)
    await openSheetTab(fake2, character('한서윤', { sheets: [sheetOf()] }))
    fireEvent.click(await screen.findByRole('button', { name: /편집/ }))
    expect(await screen.findByRole('button', { name: /버전 복사/ })).toBeInTheDocument()
  })
})

describe('공유 (4-4 — 2026-12-11 닫음)', () => {
  const sheetOf = () => ({
    id: 'sh-1',
    ruleKey: 'test-rule',
    rule: '테스트 룰',
    versions: [
      { id: 'v1', name: '기본', values: { str: '8' } },
      { id: 'v2', name: '성장', values: { str: '12' } },
    ],
    current: 'v1',
  })

  it('공유하기는 어느 계정에도 없다 (관리자 · 시트가 열려 있어도, 2026-12-11 닫음)', async () => {
    for (const policy of [{ locked: true, admin: true }, { locked: false, admin: false }]) {
      const fake = createFakeSupabase()
      fake.control.sheetPolicy = policy
      withRule(fake)
      await openSheetTab(fake, character('한서윤', { sheets: [sheetOf()] }))
      await waitFor(() => expect(document.querySelector('.sheet-frame')).toBeTruthy())
      expect(screen.queryByRole('button', { name: /공유/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /편집/ }))
      expect(await screen.findByRole('button', { name: /시트 지우기/ })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /공유/ })).toBeNull()
      cleanup()
    }
  })

  // 서버(0009)는 get_shared_sheet 가 늘 null 을 돌려 "공유가 끝났거나 없는 링크예요." — 화면은 예전 공유 사본도 그대로 그릴 수 있게 둔다
  it('공유 페이지: 로그인 없이 인적사항 + 그 버전의 시트, 없는 링크는 안내', async () => {
    const fake = createFakeSupabase()
    const doc = fake.control.insertDocument({ type: 'character', title: '한서윤', content: character('한서윤') })
    const pkg = buildRulePackage({ manifest, html, css: '', images: {} })
    const v = resolveCharacter(newCharacterContent(), '')
    fake.control.tables.shared_sheets.push({
      id: '7c1e2a40-0000-4000-8000-000000000001',
      owner_id: 'user-1',
      document_id: doc.id,
      sheet_id: 'sh-1',
      version_id: 'v2',
      updated_at: '2026-11-30T00:00:00Z',
      payload: {
        format: 'orarchive-shared-sheet',
        v: 1,
        character: { name: '한서윤', profile: setFieldValue(setFieldValue(v.profile, 'name', '한서윤'), 'saying', '오늘도 무사히.') },
        rule: {
          key: 'test-rule',
          name: '테스트 룰',
          fileVersion: 1,
          // API 로 직접 넣은 위험한 틀 · CSS 도 그릴 때 다시 정리된다 (2026-11-30 보안 점검)
          template: pkg.template + '<img src="x" onerror="window.__pwned = 1"><a href="javascript:alert(1)" class="evil">x</a><script>window.__pwned = 2</script>',
          styles: '.x { background: url(https://tracker.example/p.png) }',
          tables: pkg.manifest.tables,
          copy: pkg.manifest.copy,
        },
        version: { name: '성장', values: { str: '12' } },
        colors: ['#336699', '#223344', '#88aacc', '#112233', '#eef3f8'],
      },
    })
    fake.control.setUser(null)
    renderApp('/share/7c1e2a40-0000-4000-8000-000000000001', { client: fake.client })
    expect(await screen.findByRole('heading', { name: '한서윤' })).toBeInTheDocument()
    expect(screen.getByText('오늘도 무사히.')).toBeInTheDocument()
    expect(screen.getByText('버전 성장')).toBeInTheDocument()
    await waitFor(() => expect(q('[data-key="hp"]').textContent).toBe('34'))
    expect(q<HTMLInputElement>('[data-field="str"]').readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: /편집|공유/ })).not.toBeInTheDocument()
    // 신고 (5단계): 외부 구글 폼을 새 탭으로
    expect(screen.getByRole('link', { name: '신고' })).toHaveAttribute('href', 'https://forms.gle/mSqzyNNxQTj9pho47')
    expect(sheetRoot().querySelector('[onerror], script, a.evil')).toBeNull()
    expect(sheetRoot().innerHTML).not.toContain('tracker.example')
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
    // 코코포 API 복사: 공유한 버전의 값으로
    const written: Record<string, Blob>[] = []
    Object.defineProperty(navigator, 'clipboard', {
      value: { write: vi.fn((items: { parts: Record<string, Blob> }[]) => (written.push(items[0].parts), Promise.resolve())) },
      configurable: true,
    })
    vi.stubGlobal(
      'ClipboardItem',
      class {
        readonly parts: Record<string, Blob>
        constructor(parts: Record<string, Blob>) {
          this.parts = parts
        }
      },
    )
    fireEvent.click(screen.getByRole('button', { name: /코코포 API 복사/ }))
    expect(await screen.findByText(/코코포리아 방에서/)).toBeInTheDocument()
    const json = JSON.parse(await written[0]['text/plain'].text())
    expect(json.data.name).toBe('한서윤')
    expect(json.data.commands).toContain('CC<=60 힘 {체력}')
    cleanup()
    renderApp('/share/7c1e2a40-0000-4000-8000-0000000000ff', { client: fake.client })
    expect(await screen.findByText('공유가 끝났거나 없는 링크예요.')).toBeInTheDocument()
  })
})
