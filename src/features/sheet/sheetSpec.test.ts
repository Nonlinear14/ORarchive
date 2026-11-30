import { describe, expect, it } from 'vitest'
import { analyzeTemplate, computeSheet, growthBase, validateSpec, type SheetResults, type SheetValues } from './sheetSpec'
import { readManifest } from './ruleFile'
import manifestText from './testRule/rule.json?raw'
import html from './testRule/sheet.html?raw'

const manifest = readManifest(manifestText)

function valueOf(res: SheetResults, html2: string, selector: string) {
  const doc = new DOMParser().parseFromString(html2, 'text/html')
  const cid = doc.querySelector(selector)?.getAttribute('data-cid') ?? ''
  const r = res.global[cid]
  return r?.ok ? r.value : r?.error
}

describe('시트 틀 읽기 · 계산 (테스트 룰)', () => {
  const spec = analyzeTemplate(html)

  it('칸 · 계산 · 목록을 찾고 검사를 통과한다', () => {
    expect(spec.fields.map((f) => f.key)).toEqual(['str', 'dex', 'mind', 'job', 'hurt', 'grow', 'elem', 'side', 'memo'])
    expect(spec.fields.find((f) => f.key === 'str')).toMatchObject({ kind: 'number', initial: '5' })
    expect(spec.fields.find((f) => f.key === 'hurt')).toMatchObject({ kind: 'bool', initial: false })
    expect(spec.fields.find((f) => f.key === 'elem')).toMatchObject({ initial: '불' })
    expect(spec.repeats).toHaveLength(1)
    expect(spec.repeats[0]).toMatchObject({ key: 'skills', min: 2, max: 3 })
    expect(spec.repeats[0].fields.map((f) => f.key)).toEqual(['name', 'points'])
    expect(validateSpec(spec, manifest.tables)).toEqual([])
  })

  it('시작값으로 계산한다 (값이 비어도)', () => {
    const res = computeSheet(spec, {}, manifest.tables)
    expect(valueOf(res, spec.html, '[data-key="hp"]')).toBe(20)
    expect(valueOf(res, spec.html, '[data-key="rank"]')).toBe('중')
    expect(valueOf(res, spec.html, '[data-field="job"]')).toBe(20)
    expect(valueOf(res, spec.html, '[data-key="left"]')).toBe(20)
    expect(valueOf(res, spec.html, '.summary')).toBe('등급 중 · 체력 20')
    expect(res.rows.skills).toHaveLength(2)
  })

  it('고친 값 · 목록 · 고칠 수 있는 계산 칸', () => {
    const values: SheetValues = {
      str: '15',
      dex: '9',
      job: '50',
      skills: [
        { _id: 'a', name: '검술', points: '20' },
        { _id: 'b', name: '', points: '5' },
        { _id: 'c', name: '요리', points: '' },
      ],
      hurt: true,
      grow: '2',
      elem: '바람',
    }
    const res = computeSheet(spec, values, manifest.tables)
    expect(valueOf(res, spec.html, '[data-key="rank"]')).toBe('상')
    // 직업 점수: 고친 값 50 이 다른 식에 쓰인다 (식의 값은 그대로 36)
    expect(valueOf(res, spec.html, '[data-field="job"]')).toBe(36)
    expect(valueOf(res, spec.html, '[data-key="left"]')).toBe(25)
    expect(valueOf(res, spec.html, '[data-calc="COUNT(skills)"]')).toBe(3)
    expect(valueOf(res, spec.html, '[data-calc^="JOIN"]')).toBe('검술 / 요리')
    expect(valueOf(res, spec.html, '[data-calc^="INDEX"]')).toBe('폭풍')
    expect(res.rows.skills.map((r) => Object.values(r)[0])).toEqual([
      { ok: true, value: 30 },
      { ok: true, value: 15 },
      { ok: true, value: 10 },
    ])
    const show = new DOMParser().parseFromString(spec.html, 'text/html').querySelector('[data-show]')!.getAttribute('data-show-id')!
    expect(res.global[show]).toEqual({ ok: true, value: true })
  })

  it('서로 부르는 칸은 되풀이해 맞추고, 끝나지 않으면 알린다', () => {
    const loop = analyzeTemplate(
      '<input type="number" data-field="a"><span data-calc="a + b" data-key="c"></span><span data-calc="c + 1" data-key="b"></span>',
    )
    expect(validateSpec(loop, {})).toEqual([])
    const res = computeSheet(loop, { a: '1' }, {})
    expect(Object.values(res.global).some((r) => !r.ok && r.error === '계산이 끝나지 않아요')).toBe(true)

    const chain = analyzeTemplate(
      '<span data-calc="b * 2" data-key="a"></span><span data-calc="c + 1" data-key="b"></span><span data-calc="3" data-key="c"></span>',
    )
    const ok = computeSheet(chain, {}, {})
    expect(Object.values(ok.global)).toEqual([
      { ok: true, value: 8 },
      { ok: true, value: 4 },
      { ok: true, value: 3 },
    ])
  })

  it('검사: 모르는 이름 · 표 · 겹치는 칸 · @ 를 바깥에서', () => {
    const bad = analyzeTemplate(
      '<input data-field="a"><input data-field="a"><span data-calc="zz + 1"></span><span data-calc="LOOKUP(\'none\', 1)"></span><span data-calc="@x"></span><span data-calc="1 +"></span>',
    )
    const problems = validateSpec(bad, {})
    expect(problems.join('\n')).toMatch(/같은 칸 이름이 두 번 있어요: a/)
    expect(problems.join('\n')).toMatch(/모르는 이름 zz/)
    expect(problems.join('\n')).toMatch(/모르는 표 none/)
    expect(problems.join('\n')).toMatch(/@x 는 목록 줄 안에서만/)
    expect(problems.join('\n')).toMatch(/식 "1 \+"/)
  })

  it('growthBase: 고칠 수 있는 계산 칸은 보이는 계산값, 그 밖은 틀 시작값', () => {
    const tpl = analyzeTemplate(
      '<input type="number" data-field="a" value="3" data-label="가"><input type="number" data-field="b" data-calc="a * 2" data-label="나"><input type="number" data-field="c" data-label="다">',
    )
    expect(growthBase(tpl, {}, {}, 'b')).toBe('6')
    expect(growthBase(tpl, { a: '5' }, {}, 'b')).toBe('10')
    expect(growthBase(tpl, {}, {}, 'a')).toBe('3')
    expect(growthBase(tpl, {}, {}, 'c')).toBe('')
  })

  it('data-max: 숫자가 아니면 제한 없음, 최소보다 작으면 최소로', () => {
    const r = (attrs: string) => analyzeTemplate(`<table><tbody data-repeat="a" ${attrs}><tr data-row><td><input data-field="x"></td></tr></tbody></table>`).repeats[0]
    expect(r('data-min="2"').max).toBeUndefined()
    expect(r('data-max="x"').max).toBeUndefined()
    expect(r('data-min="4" data-max="2"').max).toBe(4)
    expect(r('data-max="10"').max).toBe(10)
  })
})
