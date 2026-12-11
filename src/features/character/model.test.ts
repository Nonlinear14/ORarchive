import { describe, expect, it } from 'vitest'
import {
  addField,
  contrastRatio,
  profileAccent,
  themeColor,
  characterContent,
  characterTitle,
  fieldValue,
  moveField,
  newCharacterContent,
  readSummary,
  scenarioRuleNames,
  removeField,
  resolveCharacter,
  ruleTone,
  safeImage,
  setFieldLabel,
  setFieldValue,
  sortScenarios,
  themeShades,
  togglePalette,
  UNNAMED_CHARACTER,
  type ScenarioRecord,
} from './model'

const base = () => resolveCharacter(newCharacterContent(), UNNAMED_CHARACTER)

describe('캐릭터 문서', () => {
  it('새 캐릭터: 기본 칸 · 줄 배치 · 테마색, 이름이 비면 문서 제목은 "이름 없는 캐릭터"', () => {
    const v = base()
    expect(v.profile.fields.map((f) => f.label)).toEqual(['이름', '국적', '나이', '성별', '젠더', '직업', '한마디', '외관', '성격', '테마색'])
    // 한마디가 맨 위, 이름은 칸 배치에 없다 (머리의 큰 이름)
    expect(v.profile.rows).toEqual([['saying'], ['nationality', 'age', 'sex'], ['gender', 'job'], ['look'], ['personality'], ['color']])
    expect(characterTitle(v.profile)).toBe(UNNAMED_CHARACTER)
    expect(v.legacy).toBe(false)
  })

  it('예전(1단계) 문서: 제목을 이름으로 보여 주고, 저장할 때 예전 text 는 그대로 남긴다', () => {
    const raw = { text: '예전 메모' }
    const v = resolveCharacter(raw, '한서윤')
    expect(v.legacy).toBe(true)
    expect(v.legacyText).toBe('예전 메모')
    expect(fieldValue(v.profile, 'name')).toBe('한서윤')
    const saved = characterContent(raw, v) as Record<string, unknown>
    expect(saved.text).toBe('예전 메모')
    expect(saved.format).toBe('character')
    expect(saved.summary).toMatchObject({ name: '한서윤', scenarios: 0, rules: [] })
  })

  it('저장할 때 모르는 키(sheets 등)는 그대로, summary 는 다시 만든다', () => {
    const raw = { ...(newCharacterContent() as object), sheets: [{ rule: '인세인' }, { rule: '크툴루의 부름 7판' }] }
    const v = resolveCharacter(raw, '')
    expect(v.rules).toEqual(['인세인', '크툴루의 부름 7판'])
    const profile = setFieldValue(setFieldValue(v.profile, 'name', '도윤재'), 'saying', '문은 열지 마')
    const saved = characterContent(raw, { ...v, profile }) as Record<string, unknown>
    expect(saved.sheets).toEqual(raw.sheets)
    // 목록의 룰은 시나리오 기록에서 센다 (2026-12-11) — 시트 룰은 쓰지 않는다
    expect(readSummary(saved.summary, '', saved.scenarios)).toMatchObject({ name: '도윤재', saying: '문은 열지 마', rules: [] })
  })

  it('목록의 룰 = 시나리오 기록의 룰 (최근 기록부터, 같은 이름은 띄어쓰기 · 대소문자 무시로 하나, 빈 룰 빼기)', () => {
    const rec = (id: string, rule: string, start: string) => ({ id, title: id, rule, start, end: '', growth: '', link: '' })
    const records = [rec('a', '인세인', '2026-01-01'), rec('b', ' 크툴루 ', '2026-03-01'), rec('c', '인 세인', '2026-05-01'), rec('d', '', '2026-06-01'), 'x']
    expect(scenarioRuleNames(records)).toEqual(['인 세인', '크툴루'])
    expect(scenarioRuleNames(null)).toEqual([])
    expect(readSummary({ rules: ['시트 룰'] }, '', records).rules).toEqual(['인 세인', '크툴루'])
  })

  it('칸 옮기기: 같은 줄 왼쪽 · 오른쪽(최대 3칸), 위 · 아래 새 줄, 다른 줄이 3칸이면 그대로', () => {
    const p = base().profile
    // 직업을 젠더 왼쪽에
    expect(moveField(p, 'job', { kind: 'cell', id: 'gender', side: 'before' }).rows[2]).toEqual(['job', 'gender'])
    // 한마디 옆에는 못 놓고, 한마디도 다른 칸 옆으로 못 간다
    expect(moveField(p, 'job', { kind: 'cell', id: 'saying', side: 'after' })).toBe(p)
    expect(moveField(p, 'saying', { kind: 'cell', id: 'job', side: 'after' })).toBe(p)
    // 3칸 줄(국적 · 나이 · 성별)에는 더 못 넣는다
    expect(moveField(p, 'job', { kind: 'cell', id: 'age', side: 'before' })).toBe(p)
    // 같은 줄 안에서 순서 바꾸기는 된다
    expect(moveField(p, 'sex', { kind: 'cell', id: 'nationality', side: 'before' }).rows[1]).toEqual(['sex', 'nationality', 'age'])
    // 새 줄로 빼면 원래 줄은 줄고, 빈 줄은 없어진다
    const moved = moveField(p, 'saying', { kind: 'row', row: 5, side: 'after' })
    expect(moved.rows[0]).toEqual(['nationality', 'age', 'sex'])
    expect(moved.rows.at(-1)).toEqual(['saying'])
  })

  it('추가 칸은 맨 아래 한 줄, 이름 · 한마디 · 테마색은 지울 수 없다', () => {
    const { profile, id } = addField(base().profile, 'text')
    expect(profile.rows.at(-1)).toEqual([id])
    expect(profile.fields.at(-1)).toMatchObject({ label: '새 칸', kind: 'text', value: '' })
    expect(removeField(profile, id).fields.some((f) => f.id === id)).toBe(false)
    for (const locked of ['name', 'saying', 'color']) expect(removeField(profile, locked)).toBe(profile)
    expect(removeField(profile, 'job').rows).not.toContainEqual(expect.arrayContaining(['job']))
  })

  it('칸 이름: 이름 · 한마디 · 테마색은 고정, 다른 기본 칸은 고친 이름을 저장 · 다시 읽는다', () => {
    let p = base().profile
    p = setFieldLabel(setFieldLabel(setFieldLabel(p, 'name', '성명'), 'saying', '대사'), 'nationality', '출신')
    expect(p.fields.find((f) => f.id === 'name')!.label).toBe('이름')
    expect(p.fields.find((f) => f.id === 'saying')!.label).toBe('한마디')
    const again = resolveCharacter(characterContent({}, { profile: p, scenarios: [], rules: [] }), '').profile
    expect(again.fields.find((f) => f.id === 'nationality')).toMatchObject({ label: '출신', builtin: 'nationality' })
  })

  it('테마 팔레트: 9단계(가운데가 테마색), 고른 순서로 최대 5개', () => {
    const shades = themeShades('#6b7fa8')
    expect(shades).toHaveLength(9)
    expect(shades[4]).toBe('#6b7fa8')
    let p = base().profile
    for (const c of shades) p = togglePalette(p, c)
    expect(p.palette).toEqual(shades.slice(0, 5))
    expect(togglePalette(p, shades[1]).palette).toEqual([shades[0], ...shades.slice(2, 5)])
  })

  it('시나리오는 시작일 최신순, 시작일 없는 기록은 맨 위', () => {
    const s = (title: string, start: string): ScenarioRecord => ({ id: title, title, rule: '', start, end: '', growth: '', link: '' })
    expect(sortScenarios([s('a', '2026-01-02'), s('b', ''), s('c', '2026-03-01')]).map((x) => x.title)).toEqual(['b', 'c', 'a'])
  })

  it('이미 저장된 순서는 그대로(이름만 칸 배치에서 빠짐), 한마디가 다른 칸과 같은 줄이면 나눈다', () => {
    const saved = characterContent(
      {},
      {
        profile: {
          ...base().profile,
          rows: [['name', 'job'], ['saying', 'age'], ['nationality', 'sex', 'gender'], ['look'], ['personality'], ['color']],
        },
        scenarios: [],
        rules: [],
      },
    )
    expect(resolveCharacter(saved, '').profile.rows).toEqual([
      ['job'],
      ['saying'],
      ['age'],
      ['nationality', 'sex', 'gender'],
      ['look'],
      ['personality'],
      ['color'],
    ])
  })

  it('룰 칩 색: 같은 룰 이름(대소문자 · 띄어쓰기 무시)은 늘 같은 색, 1~8', () => {
    expect(ruleTone('크툴루의 부름 7판')).toBe(ruleTone('크툴루의부름7판'))
    expect(ruleTone('Insane')).toBe(ruleTone('insane'))
    const tones = ['인세인', '크툴루의 부름 7판', '더블크로스 3rd', '마기카로기아', '시노비가미', '스트라토 샤우트'].map(ruleTone)
    expect(new Set(tones).size).toBe(6)
    expect(ruleTone('인세인 구판')).toBe(ruleTone('인세인'))
    expect(ruleTone('인세인 대형판')).toBe(ruleTone('인세인'))
    expect(ruleTone('알 수 없는 룰')).toBeGreaterThanOrEqual(1)
    expect(ruleTone('알 수 없는 룰')).toBeLessThanOrEqual(8)
  })

  it('테마색 꾸밈: 항목명 · 구분선은 바탕과 대비 4.5 이상(라이트 · 다크 따로), 한마디 바탕은 9단계 양끝', () => {
    const pale = setFieldValue(base().profile, 'color', '#f6e199')
    const a = profileAccent(pale)
    expect(contrastRatio(a.light, '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(a.dark).toBe('#f6e199')
    expect(a.quoteLight).toBe(themeShades('#f6e199')[0])
    expect(a.quoteDark).toBe(themeShades('#f6e199')[8])
    const deep = profileAccent(setFieldValue(base().profile, 'color', '#1a1a5a'))
    expect(deep.light).toBe('#1a1a5a')
    expect(contrastRatio(deep.dark, '#232323')).toBeGreaterThanOrEqual(4.5)
    // 저장된 테마색은 그대로
    expect(themeColor(pale)).toBe('#f6e199')
  })

  it('저널 그림은 data:image 또는 https 주소만', () => {
    expect(safeImage('https://example.com/a.png')).toBe('https://example.com/a.png')
    expect(safeImage('http://example.com/a.png')).toBe('')
    expect(safeImage('javascript:alert(1)')).toBe('')
    expect(safeImage('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA')
    expect(safeImage('data:text/html;base64,AAAA')).toBe('')
  })
})
