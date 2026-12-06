import { describe, expect, it } from 'vitest'
import { buildCcfolia, readCopyDefs, validateCopyDefs } from './ccfolia'
import { buildRulePackage } from './ruleFile'
import { analyzeTemplate, computeSheet, specScope, type SheetValues } from './sheetSpec'
import manifest from './testRule/rule.json?raw'
import html from './testRule/sheet.html?raw'

const pkg = buildRulePackage({ manifest, html, css: '', images: {} })
const spec = analyzeTemplate(pkg.template)

describe('코코포리아 복사 (4-3)', () => {
  it('rule.json 의 copy 로 코코포리아 말 JSON 을 만든다 (조건 · 목록 줄마다 · {식})', () => {
    const values: SheetValues = {
      str: '12',
      dex: '9',
      hurt: true,
      skills: [
        { _id: 'a', name: '검술', points: '20' },
        { _id: 'b', name: '', points: '5' },
        { _id: 'c', name: '요리', points: '' },
      ],
    }
    const results = computeSheet(spec, values, pkg.manifest.tables)
    const out = buildCcfolia(pkg.manifest.copy[0], results, { name: '한서윤', color: '#6b7fa8' })
    expect(out).toEqual({
      kind: 'character',
      data: {
        name: '한서윤',
        memo: '',
        initiative: 9,
        status: [
          { label: '체력', value: 34, max: 34 },
          { label: '남은 점수', value: 11, max: 11 },
        ],
        params: [{ label: '등급', value: '상' }],
        commands: '능력 판정\nCC<=60 힘 {체력}\n부상 중\nCC<=30 검술\nCC<=10 요리',
        color: '#6b7fa8',
        secret: false,
        invisible: false,
        hideStatus: false,
      },
    })
    // 조건이 거짓이면 그 줄은 빠진다
    const calm = buildCcfolia(pkg.manifest.copy[0], computeSheet(spec, {}, pkg.manifest.tables), { name: 'x', color: '#000000' })
    expect(calm.data.commands).toBe('능력 판정\nCC<=25 힘 {체력}')
  })

  it('명령 줄에 넣은 값의 줄바꿈은 띄어쓰기로 (한 줄이 갈라지지 않게)', () => {
    const values: SheetValues = { skills: [{ _id: 'a', name: '검술\n  두 번째 줄\r\n셋', points: '20' }] }
    const results = computeSheet(spec, values, pkg.manifest.tables)
    const out = buildCcfolia(pkg.manifest.copy[0], results, { name: 'x', color: '#000000' })
    expect(out.data.commands.split('\n')).toContain('CC<=30 검술 두 번째 줄 셋')
  })

  it('status · params 의 if: 참일 때만 넣는다', () => {
    const problems: string[] = []
    const [def] = readCopyDefs(
      [{ label: 'a', status: [{ label: '상처', value: '1', if: 'hurt' }], params: [{ label: '부상', value: '1', if: 'hurt' }, { label: '항상', value: '2' }], commands: [] }],
      problems,
    )
    expect(problems).toEqual([])
    expect(validateCopyDefs([def], specScope(spec, pkg.manifest.tables))).toEqual([])
    const on = buildCcfolia(def, computeSheet(spec, { hurt: true }, pkg.manifest.tables), { name: 'x', color: '#000000' })
    expect(on.data.status.map((x) => x.label)).toEqual(['상처'])
    expect(on.data.params.map((x) => x.label)).toEqual(['부상', '항상'])
    const off = buildCcfolia(def, computeSheet(spec, {}, pkg.manifest.tables), { name: 'x', color: '#000000' })
    expect(off.data.status).toEqual([])
    expect(off.data.params.map((x) => x.label)).toEqual(['항상'])
    const [sv] = readCopyDefs([{ label: '종자', nameSuffix: '의 종자', commands: [] }], problems)
    expect(buildCcfolia(sv, computeSheet(spec, {}, pkg.manifest.tables), { name: '한서윤', color: '#000000' }).data.name).toBe('한서윤의 종자')
    const bad = readCopyDefs([{ label: 'b', params: [{ label: 'p', value: '1', if: 'nope' }] }], problems)
    expect(validateCopyDefs(bad, specScope(spec, pkg.manifest.tables)).join('\n')).toMatch(/모르는 이름 nope/)
  })

  it('status 의 each: 목록 줄마다 하나씩, label 은 그 줄 값으로', () => {
    const problems: string[] = []
    const [def] = readCopyDefs(
      [{ label: 'a', status: [{ label: '체력', value: '3' }, { each: 'skills', label: '{@name}', value: '@points', max: '@points + 1', if: "@name != ''" }], commands: [] }],
      problems,
    )
    expect(problems).toEqual([])
    expect(validateCopyDefs([def], specScope(spec, pkg.manifest.tables))).toEqual([])
    const values: SheetValues = { skills: [{ _id: 'a', name: '검술', points: '20' }, { _id: 'b', name: '', points: '5' }, { _id: 'c', name: '요리', points: '' }] }
    const out = buildCcfolia(def, computeSheet(spec, values, pkg.manifest.tables), { name: 'x', color: '#000000' })
    expect(out.data.status).toEqual([
      { label: '체력', value: 3, max: 3 },
      { label: '검술', value: 20, max: 21 },
      { label: '요리', value: 0, max: 1 },
    ])
    const bad = readCopyDefs([{ label: 'b', status: [{ each: 'none', label: 'x', value: '1' }] }], problems)
    expect(validateCopyDefs(bad, specScope(spec, pkg.manifest.tables)).join('\n')).toMatch(/모르는 목록 none/)
  })

  it('lines: 목록 한 줄마다 여러 줄을 차례로 (줄마다 if)', () => {
    const problems: string[] = []
    const [def] = readCopyDefs(
      [{ label: 'a', commands: [{ each: 'skills', if: "@name != ''", lines: ['[{@name}]', { text: '+{@points}', if: "@points != ''" }] }] }],
      problems,
    )
    expect(problems).toEqual([])
    expect(validateCopyDefs([def], specScope(spec, pkg.manifest.tables))).toEqual([])
    const values: SheetValues = { skills: [{ _id: 'a', name: '검술', points: '20' }, { _id: 'b', name: '요리', points: '' }, { _id: 'c', name: '', points: '3' }] }
    const out = buildCcfolia(def, computeSheet(spec, values, pkg.manifest.tables), { name: 'x', color: '#000000' })
    expect(out.data.commands).toBe('[검술]\n+20\n[요리]')
    const bad = readCopyDefs([{ label: 'b', commands: [{ each: 'skills', lines: [{ text: '{@nope}', if: '@zzz' }] }] }], problems)
    const msg = validateCopyDefs(bad, specScope(spec, pkg.manifest.tables)).join('\n')
    expect(msg).toMatch(/nope/)
    expect(msg).toMatch(/zzz/)
  })

  it('검사: 모르는 이름 · 목록 · @칸 을 바깥에서', () => {
    const problems: string[] = []
    const defs = readCopyDefs([{ label: 'a', status: [{ label: 'x', value: 'nope' }], commands: [{ each: 'none', text: 'x' }, '{@name}'] }], problems)
    expect(problems).toEqual([])
    const out = validateCopyDefs(defs, specScope(spec, pkg.manifest.tables))
    expect(out.join('\n')).toMatch(/모르는 이름 nope/)
    expect(out.join('\n')).toMatch(/모르는 목록 none/)
    expect(out.join('\n')).toMatch(/@name 는 목록 줄 안에서만/)
    expect(() => buildRulePackage({ manifest: manifest.replace('"dex"', '"zzz"'), html, css: '', images: {} })).toThrow('시트 틀에 문제가 있어요.')
  })
})
