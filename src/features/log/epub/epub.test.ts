import { BlobReader, TextWriter, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js'
import { describe, expect, it } from 'vitest'
import { parseRoll20Log } from '../roll20/parse'
import { logBlogCode } from '../roll20/export'
import { buildEpub, epubFileName, splitBody, sniffImageType, type ImageFetcher } from './epub'
import { readEpubInfo, setEpubInfo, todayLocal } from './epubInfo'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9])
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

async function unzip(blob: Blob) {
  const reader = new ZipReader(new BlobReader(blob))
  const entries = await reader.getEntries()
  const text = async (name: string) => {
    const e = entries.find((x) => x.filename === name)
    if (!e || e.directory) throw new Error(`없음: ${name}`)
    return e.getData(new TextWriter())
  }
  const bytes = async (name: string) => {
    const e = entries.find((x) => x.filename === name)
    if (!e || e.directory) throw new Error(`없음: ${name}`)
    return e.getData(new Uint8ArrayWriter())
  }
  return { entries, text, bytes }
}

const wellFormed = (s: string) => new DOMParser().parseFromString(s, 'application/xhtml+xml').getElementsByTagName('parsererror').length === 0

const BODY = (n: number, extra = '') =>
  `<div style="max-width:760px;margin:0 auto"><div style="background:#fff"><div style="padding:4px">${Array.from(
    { length: n },
    (_, i) => `<div style="color:#1a1a1a"><span>대사 ${i}&nbsp;&amp; &lt;b&gt;</span><br></div>`,
  ).join('')}${extra}</div></div></div>`

describe('전자책(EPUB) 만들기', () => {
  it('mimetype 이 맨 앞(압축 없음), EPUB 3 책 정보 · 목차 · 본문이 잘 짜인 XML', async () => {
    const result = await buildEpub({ title: '마법소녀 & 죽음', date: '2026-11-29', rule: '크툴루의 부름 7판', bodyHtml: BODY(3) }, async () => null)
    const { entries, text } = await unzip(result.blob)
    expect(entries[0].filename).toBe('mimetype')
    expect(entries[0].compressionMethod).toBe(0)
    expect(await text('mimetype')).toBe('application/epub+zip')
    const opf = await text('OEBPS/content.opf')
    expect(opf).toContain('version="3.0"')
    expect(opf).toContain('<dc:title>마법소녀 &amp; 죽음</dc:title>')
    expect(opf).toContain('<dc:date>2026-11-29</dc:date>')
    expect(opf).toContain('<dc:type>크툴루의 부름 7판</dc:type>')
    expect(opf).toContain('<dc:language>ko</dc:language>')
    expect(opf).toMatch(/dcterms:modified">\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ</)
    expect(opf).not.toContain('cover')
    for (const name of ['OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/toc.ncx', 'META-INF/container.xml', 'OEBPS/Text/section0001.xhtml'])
      expect(wellFormed(await text(name))).toBe(true)
    expect(await text('OEBPS/nav.xhtml')).toContain('<a href="Text/section0001.xhtml">시작</a>')
    const section = await text('OEBPS/Text/section0001.xhtml')
    expect(section).toContain('<div style="max-width:760px;margin:0 auto">')
    expect(section).toMatch(/대사 2\u00a0&amp; &lt;b&gt;<\/span><br ?\/>/)
    expect(result.sections).toBe(1)
  })

  it('표지: 그림 · 표지 화면을 첫 장에, 책 정보에 cover-image', async () => {
    const result = await buildEpub(
      { title: 't', date: '2026-12-14', rule: '', bodyHtml: BODY(1), cover: { bytes: PNG, type: 'image/png', width: 1000, height: 600 } },
      async () => null,
    )
    const { text, bytes } = await unzip(result.blob)
    const opf = await text('OEBPS/content.opf')
    expect(opf).toContain('href="Images/cover.png" media-type="image/png" properties="cover-image"')
    expect(opf).toMatch(/<spine toc="ncx">\s*<itemref idref="cover"\/>\s*<itemref idref="section0001"\/>/)
    expect(opf).not.toContain('<dc:type>')
    const cover = await text('OEBPS/Text/cover.xhtml')
    expect(wellFormed(cover)).toBe(true)
    expect(cover).toContain('viewBox="0 0 1000 600"')
    expect(cover).toContain('xlink:href="../Images/cover.png"')
    expect([...(await bytes('OEBPS/Images/cover.png'))]).toEqual([...PNG])
  })

  it('그림: data: 는 파일로(같은 그림은 하나), 인터넷 주소는 내려받아 넣고 못 받으면 주소 그대로 · style url() 도', async () => {
    const data = `data:image/png;base64,${b64(PNG)}`
    const extra = `<img src="${data}"><img src="${data}"><img src="https://ok.example/a.jpg"><img src="https://ok.example/a.jpg"><img src="https://fail.example/b.png"><img src="http://192.168.0.2/x.png"><a style="background-image:url('https://ok.example/a.jpg')">x</a>`
    const asked: string[] = []
    const fetcher: ImageFetcher = async (url) => {
      asked.push(url)
      return url.includes('ok.example') ? { bytes: JPG, type: 'image/jpeg' } : null
    }
    const result = await buildEpub({ title: 't', date: '2026-12-14', rule: '', bodyHtml: BODY(1, extra) }, fetcher)
    expect(asked.sort()).toEqual(['https://fail.example/b.png', 'https://ok.example/a.jpg']) // 같은 주소는 한 번, 내부망은 묻지 않음
    expect(result.embeddedImages).toBe(2)
    expect(result.remoteImages).toBe(1)
    const { text } = await unzip(result.blob)
    const section = await text('OEBPS/Text/section0001.xhtml')
    expect(section.match(/src="\.\.\/Images\/img001\.png"/g)).toHaveLength(2)
    expect(section.match(/src="\.\.\/Images\/img002\.jpg"/g)).toHaveLength(2)
    expect(section).toContain('src="https://fail.example/b.png"')
    expect(section).not.toContain('192.168.0.2')
    expect(section).toContain("background-image:url('../Images/img002.jpg')")
    expect(section).not.toContain('data:image')
    const opf = await text('OEBPS/content.opf')
    expect(opf).toContain('href="Images/img001.png" media-type="image/png"')
    expect(opf).toContain('href="Images/img002.jpg" media-type="image/jpeg"')
  })

  it('긴 로그는 메시지 경계에서 나누고, 바깥 상자는 파일마다 같다', () => {
    const doc = new DOMParser().parseFromString(`<body>${BODY(300)}</body>`, 'text/html')
    const parts = splitBody(doc.body.firstElementChild!, 4000)
    expect(parts.length).toBeGreaterThan(2)
    for (const part of parts) {
      expect(part.startsWith('<div style="max-width:760px;margin:0 auto"><div style="background:#fff"><div style="padding:4px">')).toBe(true)
      expect(wellFormed(`<html xmlns="http://www.w3.org/1999/xhtml"><body>${part}</body></html>`)).toBe(true)
    }
    expect(parts.join('').match(/대사 \d+/g)).toHaveLength(300)
  })

  it('실제 블로그용 코드(Roll20 로그)도 잘 짜인 본문이 된다', async () => {
    const html = `<!DOCTYPE html><html><head><title>x</title></head><body><div id="textchat"><div class="content">
<div class="message general" data-messageid="-a1"><span class="by">엘리너:</span>안녕 &amp; <b>반가워</b></div>
<div class="message desc" data-messageid="-a2">안개가 낀다.</div>
</div></div></body></html>`
    const result = await buildEpub({ title: 't', date: '2026-12-14', rule: '', bodyHtml: logBlogCode(parseRoll20Log(html).content) }, async () => null)
    const { text } = await unzip(result.blob)
    const section = await text('OEBPS/Text/section0001.xhtml')
    expect(wellFormed(section)).toBe(true)
    expect(section).toContain('안개가 낀다.')
    expect(section).not.toContain('class=')
  })

  it('파일 이름 · 그림 종류 · 기억해 둔 책 정보', () => {
    expect(epubFileName('청춘보존법칙 1부 : 개화의 장')).toBe('청춘보존법칙 1부 개화의 장.epub')
    expect(epubFileName('')).toBe('로그.epub')
    expect(sniffImageType(PNG)).toBe('image/png')
    expect(sniffImageType(JPG)).toBe('image/jpeg')
    expect(sniffImageType(new TextEncoder().encode('<svg xmlns="x"></svg>'))).toBe('image/svg+xml')
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull()
    expect(readEpubInfo({ date: '2026-11-29', rule: '시노비가미' })).toEqual({ date: '2026-11-29', rule: '시노비가미' })
    expect(readEpubInfo({ date: '어제' })).toEqual({})
    expect(readEpubInfo(undefined)).toBeUndefined()
    const stored = { format: 'roll20-log', messages: [1] }
    expect(setEpubInfo({ date: '2026-11-29', rule: '' })(stored as never)).toEqual({ ...stored, epub: { date: '2026-11-29' } })
    expect(todayLocal(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})
