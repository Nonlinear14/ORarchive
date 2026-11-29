import { TextReader, Uint8ArrayReader, Uint8ArrayWriter, ZipWriter, configure } from '@zip.js/zip.js'
import { describe, expect, it } from 'vitest'
import { buildRulePackage, readRulePackage, RuleFileError } from './ruleFile'
import { sanitizeCss, sanitizeTemplate } from './sanitize'
import html from './testRule/sheet.html?raw'
import manifest from './testRule/rule.json?raw'

configure({ useWebWorkers: false })
// vitest 는 .css?raw 를 비워서 주므로 짧은 CSS 를 직접 쓴다
const css = '.sheet { border-top: 4px solid var(--sheet-1); }'

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) =>
  c.charCodeAt(0),
)

async function makeZip(files: Record<string, string | Uint8Array>, password?: string, folder = ''): Promise<Blob> {
  const writer = new ZipWriter(new Uint8ArrayWriter(), password ? { password, encryptionStrength: 3 } : {})
  for (const [name, body] of Object.entries(files)) {
    await writer.add(folder + name, typeof body === 'string' ? new TextReader(body) : new Uint8ArrayReader(body))
  }
  return new Blob([await writer.close()])
}

const ruleFiles = { 'rule.json': manifest, 'sheet.html': html, 'sheet.css': css }

describe('룰 파일 (암호 ZIP)', () => {
  it('암호 ZIP 을 풀어 검사 · 정리한다', async () => {
    const zip = await makeZip(ruleFiles, 'rulebook')
    const pkg = await readRulePackage(zip, 'rulebook')
    expect(pkg.manifest).toMatchObject({ key: 'test-rule', name: '테스트 룰', version: 1, color: 3 })
    expect(pkg.stats).toEqual({ fields: 10, calcs: 10, lists: 1 })
    expect(pkg.template).toContain('data-field="str"')
    expect(pkg.template).toMatch(/<input type="number" data-field="str" value="5" data-label="힘">/)
    expect(pkg.template).toMatch(/<input type="checkbox" data-field="hurt">/)
    expect(pkg.styles).toContain('var(--sheet-1)')
  })

  it('암호가 틀리거나 없으면 알린다', async () => {
    const zip = await makeZip(ruleFiles, 'rulebook')
    await expect(readRulePackage(zip, 'wrong')).rejects.toThrow('암호가 맞지 않아요.')
    await expect(readRulePackage(zip, '')).rejects.toThrow('암호를 넣어 주세요.')
  })

  it('한 폴더 안에 든 ZIP · 그림도 읽는다 (암호 없는 ZIP 도 받는다)', async () => {
    const zip = await makeZip(
      { ...ruleFiles, 'sheet.html': '<img src="images/logo.png"><img src="https://evil.example/x.png">' + html, 'images/logo.png': PNG },
      undefined,
      'coc/',
    )
    const pkg = await readRulePackage(zip, '')
    expect(pkg.template).toMatch(/<img src="data:image\/png;base64,/)
    expect(pkg.template).not.toContain('evil.example')
  })

  it('룰 파일이 아니거나 틀에 문제가 있으면 이유와 함께', async () => {
    await expect(readRulePackage(await makeZip({ 'a.txt': 'x' }), '')).rejects.toThrow('rule.json 이 없어요')
    await expect(readRulePackage(new Blob(['not a zip']), '')).rejects.toThrow(RuleFileError)
    const bad = await makeZip({ ...ruleFiles, 'sheet.html': '<span data-calc="nope + 1"></span>' })
    const err = await readRulePackage(bad, '').catch((e: RuleFileError) => e)
    expect(err).toBeInstanceOf(RuleFileError)
    expect((err as RuleFileError).problems).toContain('식 "nope + 1": 모르는 이름 nope')
    expect(() => buildRulePackage({ manifest: '{"format":"x"}', html, css: '', images: {} })).toThrow('rule.json 에 문제가 있어요.')
  })
})

describe('틀 · CSS 정리', () => {
  it('스크립트 · 이벤트 · 링크 · 폼 · 외부 주소를 지운다', () => {
    const out = sanitizeTemplate(
      '<div onclick="x()" style="background:url(https://e.x/a.png);color:red">a<script>alert(1)</script><a href="https://e.x">b</a><form><input type="file" data-field="f"></form><iframe src="x"></iframe><button>c</button></div>',
      {},
    )
    expect(out).not.toMatch(/onclick|script|href|<a|<form|iframe|https:/)
    expect(out).toContain('type="text"')
    expect(out).toContain('type="button"')
    expect(out).toContain('color:red')
    expect(out).toContain('data-field="f"')
  })

  it('CSS: @import · @font-face · url · expression 을 막는다', () => {
    const out = sanitizeCss(
      '@import url(https://e.x/a.css); @font-face { font-family: x; src: url(https://e.x/f.woff) } .a { background: url("images/a.png"); b: url(https://e.x); c: expression(alert(1)); d: \\75 rl(x) }',
      { 'images/a.png': 'data:image/png;base64,AAAA' },
    )
    expect(out).not.toMatch(/@import|@font-face|https:|expression\(/)
    expect(out).toContain('url("data:image/png;base64,AAAA")')
    expect(out).not.toMatch(/\\/)
  })
})
