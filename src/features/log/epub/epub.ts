import { configure, TextReader, Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js'
import { isPrivateUrl } from '../../../lib/publicUrl'

/**
 * 로그 → 전자책(EPUB) 파일 (2026-12-14).
 *
 * 사용자가 블로그용 코드를 Sigil 에 붙여 넣고 표지 · 책 정보를 넣어 만들던 파일을 사이트에서 바로 만든다.
 * - 본문은 블로그용 코드(스타일을 요소 안에 넣은 코드) 그대로 — 지금 미리보기와 같은 모양, 숨긴 메시지 없음
 * - EPUB 3 + 예전 앱용 목차(toc.ncx). 목차는 "시작" 하나
 * - 긴 로그는 메시지 경계에서 약 500KB 마다 본문 파일을 나눈다 (읽을 때는 이어져 보임)
 * - 그림: data: 주소(사이트에 올린 저널)는 책 안 파일로, 인터넷 주소는 내려받아 넣고 못 받으면 주소 그대로 둔다
 * - 책 정보는 제목 · 날짜 · 룰(dc:type — Sigil 파일과 같은 자리) · 표지 그림만. 더 넣을 것은 다른 프로그램으로 고친다
 */

export interface EpubCover {
  bytes: Uint8Array
  type: string
  width: number
  height: number
}

export interface EpubInput {
  title: string
  /** YYYY-MM-DD */
  date: string
  rule: string
  cover?: EpubCover
  /** 블로그용 코드 (logBlogCode · ccfBlogCode) */
  bodyHtml: string
}

export interface EpubResult {
  blob: Blob
  /** 내려받지 못해 인터넷 주소로 남은 그림 수 (서로 다른 주소 기준) */
  remoteImages: number
  /** 책 안에 넣은 그림 수 (표지 제외) */
  embeddedImages: number
  sections: number
}

/** 그림 내려받기 — 테스트에서 바꿔 끼운다 */
export type ImageFetcher = (url: string) => Promise<{ bytes: Uint8Array; type: string } | null>

export const SECTION_LIMIT = 500_000
const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}
const FETCH_TIMEOUT = 15_000
const FETCH_MAX_BYTES = 10 * 1024 * 1024
const FETCH_PARALLEL = 6

export function epubFileName(title: string): string {
  const base = (title || '로그').replace(/[\\/:*?"<>|#&'%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${base || '로그'}.epub`
}

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 파일 앞부분으로 그림 종류 알아보기 (Content-Type 이 없거나 틀릴 때) */
export function sniffImageType(bytes: Uint8Array): string | null {
  const b = bytes
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif'
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return 'image/webp'
  const head = new TextDecoder().decode(b.slice(0, 300)).trimStart()
  if (/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml'
  return null
}

export const fetchImage: ImageFetcher = async (url) => {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT)
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctrl.signal })
    if (!res.ok) return null
    const buf = new Uint8Array(await res.arrayBuffer())
    if (!buf.length || buf.length > FETCH_MAX_BYTES) return null
    const type = sniffImageType(buf)
    if (type) return { bytes: buf, type }
    // 전자책에 넣을 수 없는 종류(AVIF 등)는 브라우저에서 PNG 로 바꾼다
    return await convertToPng(new Blob([buf]))
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** 브라우저가 읽을 수 있는 그림을 PNG(투명 없음이면 그대로 PNG)로 — AVIF · HEIC 등 전자책 앱이 못 여는 종류용 */
export async function convertToPng(blob: Blob, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<{ bytes: Uint8Array; type: string } | null> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92))
    return out ? { bytes: new Uint8Array(await out.arrayBuffer()), type } : null
  } catch {
    return null
  }
}

function decodeDataUri(uri: string): { bytes: Uint8Array; type: string } | null {
  const m = /^data:(image\/[\w.+-]+);base64,([\s\S]*)$/i.exec(uri.trim())
  if (!m) return null
  try {
    const bin = atob(m[2].replace(/\s+/g, ''))
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const type = sniffImageType(bytes) ?? m[1].toLowerCase().replace('image/jpg', 'image/jpeg')
    return IMAGE_TYPES[type] ? { bytes, type } : null
  } catch {
    return null
  }
}

const isRemote = (src: string) => /^https?:\/\//i.test(src.trim()) && !isPrivateUrl(src.trim())
const STYLE_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi

/** 본문에서 쓰인 그림 주소 (img src · style 의 url()) */
function collectSources(root: Element): string[] {
  const out = new Set<string>()
  for (const img of root.querySelectorAll('img')) {
    const src = img.getAttribute('src')
    if (src) out.add(src.trim())
  }
  for (const el of root.querySelectorAll('[style]')) {
    for (const m of (el.getAttribute('style') ?? '').matchAll(STYLE_URL)) out.add(m[2].trim())
  }
  return [...out]
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/** 메시지 목록을 담은 요소: 위에서부터 자식이 하나뿐인 동안 내려간다 */
function messageHolder(root: Element): Element[] {
  const chain: Element[] = [root]
  let el = root
  while (el.children.length === 1) {
    el = el.children[0]
    chain.push(el)
  }
  return chain
}

const serializer = () => new XMLSerializer()

/** 본문을 약 limit 바이트씩 나눈 XHTML body 안쪽 코드들 */
export function splitBody(root: Element, limit = SECTION_LIMIT): string[] {
  const chain = messageHolder(root)
  const holder = chain[chain.length - 1]
  const children = [...holder.childNodes]
  const s = serializer()
  const groups: Node[][] = []
  let cur: Node[] = []
  let size = 0
  for (const node of children) {
    const len = node.nodeType === 1 ? s.serializeToString(node).length : (node.textContent ?? '').length
    if (cur.length && size + len > limit && node.nodeType === 1) {
      groups.push(cur)
      cur = []
      size = 0
    }
    cur.push(node)
    size += len
  }
  if (cur.length || !groups.length) groups.push(cur)
  return groups.map((group) => {
    // 바깥 상자들을 껍데기만 복사해 감싼다 (모든 본문 파일이 같은 바탕 · 폭)
    let top: Element | null = null
    let parent: Element | null = null
    for (const el of chain) {
      const copy = el.cloneNode(false) as Element
      if (parent) parent.appendChild(copy)
      else top = copy
      parent = copy
    }
    for (const node of group) parent!.appendChild(node.cloneNode(true))
    return (
      s
        .serializeToString(top!)
        .replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '')
        // XML 에 넣을 수 없는 제어 문자
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    )
  })
}

function xhtmlPage(title: string, body: string, bodyStyle = 'margin:0;padding:0'): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="ko" xml:lang="ko">
<head>
<meta charset="utf-8"/>
<title>${xml(title)}</title>
</head>
<body style="${bodyStyle}">
${body}
</body>
</html>
`
}

function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export async function buildEpub(input: EpubInput, fetcher: ImageFetcher = fetchImage): Promise<EpubResult> {
  const title = input.title.trim() || '로그'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : new Date().toISOString().slice(0, 10)
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${input.bodyHtml}</body></html>`, 'text/html')
  for (const el of doc.body.querySelectorAll('script, style, link, iframe, object, embed')) el.remove()
  const root = doc.body.firstElementChild ?? doc.body

  // ---- 그림 모으기
  const images: { href: string; type: string; bytes: Uint8Array }[] = []
  const bySrc = new Map<string, string>() // 원래 주소 → 책 안 경로
  const sources = collectSources(root)
  const loaded = await mapLimit(sources, FETCH_PARALLEL, async (src) => {
    if (/^data:/i.test(src)) return decodeDataUri(src)
    if (isRemote(src)) {
      const got = await fetcher(src)
      return got && IMAGE_TYPES[got.type] ? got : null
    }
    return null
  })
  let remoteImages = 0
  const seen = new Map<string, string>() // 같은 그림(크기 + 앞 64바이트 + 끝 64바이트)은 한 번만
  sources.forEach((src, i) => {
    const got = loaded[i]
    if (!got) {
      if (isRemote(src)) remoteImages++
      return
    }
    const key = `${got.type}:${got.bytes.length}:${got.bytes.slice(0, 64).join(',')}:${got.bytes.slice(-64).join(',')}`
    let href = seen.get(key)
    if (!href) {
      href = `Images/img${String(images.length + 1).padStart(3, '0')}.${IMAGE_TYPES[got.type]}`
      images.push({ href, type: got.type, bytes: got.bytes })
      seen.set(key, href)
    }
    bySrc.set(src, href)
  })
  // 주소 바꾸기 (본문 파일은 Text/ 안에 있으므로 ../Images/…), 못 넣은 data: 그림은 뺀다
  for (const img of root.querySelectorAll('img')) {
    const src = (img.getAttribute('src') ?? '').trim()
    const href = bySrc.get(src)
    if (href) img.setAttribute('src', `../${href}`)
    else if (!isRemote(src)) img.removeAttribute('src')
    if (!img.hasAttribute('alt')) img.setAttribute('alt', '')
  }
  for (const el of root.querySelectorAll('[style]')) {
    const style = el.getAttribute('style') ?? ''
    if (!/url\(/i.test(style)) continue
    el.setAttribute(
      'style',
      style.replace(STYLE_URL, (all, _q: string, src: string) => {
        const href = bySrc.get(src.trim())
        if (href) return `url('../${href}')`
        return isRemote(src) ? all : 'none'
      }),
    )
  }

  // ---- 본문 나누기
  const bodies = splitBody(root)
  const sections = bodies.map((body, i) => ({
    id: `section${String(i + 1).padStart(4, '0')}`,
    href: `Text/section${String(i + 1).padStart(4, '0')}.xhtml`,
    xhtml: xhtmlPage(title, body),
  }))

  // ---- 표지
  const cover = input.cover && IMAGE_TYPES[input.cover.type] ? input.cover : undefined
  const coverHref = cover ? `Images/cover.${IMAGE_TYPES[cover.type]}` : ''
  const coverPage = cover
    ? xhtmlPage(
        '표지',
        `<div style="text-align:center;padding:0;margin:0;height:100%">
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="100%" height="100%" viewBox="0 0 ${cover.width} ${cover.height}" preserveAspectRatio="xMidYMid meet">
<image width="${cover.width}" height="${cover.height}" xlink:href="../${coverHref}"/>
</svg>
</div>`,
      )
    : ''

  // ---- 책 정보 · 목차
  const id = `urn:uuid:${uuid()}`
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  const firstHref = sections[0].href
  const manifest = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    ...(cover
      ? [
          `<item id="cover-image" href="${coverHref}" media-type="${cover.type}" properties="cover-image"/>`,
          `<item id="cover" href="Text/cover.xhtml" media-type="application/xhtml+xml" properties="svg"/>`,
        ]
      : []),
    ...sections.map((s) => `<item id="${s.id}" href="${s.href}" media-type="application/xhtml+xml"/>`),
    ...images.map((img, i) => `<item id="img${i + 1}" href="${img.href}" media-type="${img.type}"/>`),
  ]
  const spine = [...(cover ? [`<itemref idref="cover"/>`] : []), ...sections.map((s) => `<itemref idref="${s.id}"/>`)]
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId" xml:lang="ko">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${id}</dc:identifier>
    <dc:title>${xml(title)}</dc:title>
    <dc:language>ko</dc:language>
    <dc:date>${date}</dc:date>
${input.rule.trim() ? `    <dc:type>${xml(input.rule.trim())}</dc:type>\n` : ''}    <meta property="dcterms:modified">${modified}</meta>
${cover ? '    <meta name="cover" content="cover-image"/>\n' : ''}  </metadata>
  <manifest>
    ${manifest.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spine.join('\n    ')}
  </spine>
${cover ? '  <guide>\n    <reference type="cover" title="표지" href="Text/cover.xhtml"/>\n  </guide>\n' : ''}</package>
`
  const nav = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="ko" xml:lang="ko">
<head><meta charset="utf-8"/><title>목차</title></head>
<body>
<nav epub:type="toc" id="toc"><h1>목차</h1><ol><li><a href="${firstHref}">시작</a></li></ol></nav>
${cover ? `<nav epub:type="landmarks" hidden=""><ol><li><a epub:type="cover" href="Text/cover.xhtml">표지</a></li><li><a epub:type="bodymatter" href="${firstHref}">시작</a></li></ol></nav>\n` : ''}</body>
</html>
`
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${id}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${xml(title)}</text></docTitle>
  <navMap>
    <navPoint id="navPoint-1" playOrder="1">
      <navLabel><text>시작</text></navLabel>
      <content src="${firstHref}"/>
    </navPoint>
  </navMap>
</ncx>
`
  const container = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`

  // ---- 묶기: mimetype 은 맨 앞, 압축하지 않음
  configure({ useWebWorkers: false })
  const writer = new ZipWriter(new Uint8ArrayWriter(), { extendedTimestamp: false })
  await writer.add('mimetype', new TextReader('application/epub+zip'), { level: 0, dataDescriptor: false })
  await writer.add('META-INF/container.xml', new TextReader(container))
  await writer.add('OEBPS/content.opf', new TextReader(opf))
  await writer.add('OEBPS/nav.xhtml', new TextReader(nav))
  await writer.add('OEBPS/toc.ncx', new TextReader(ncx))
  if (cover) {
    await writer.add('OEBPS/Text/cover.xhtml', new TextReader(coverPage))
    await writer.add(`OEBPS/${coverHref}`, new Uint8ArrayReader(cover.bytes), { level: 0 })
  }
  for (const s of sections) await writer.add(`OEBPS/${s.href}`, new TextReader(s.xhtml))
  for (const img of images) await writer.add(`OEBPS/${img.href}`, new Uint8ArrayReader(img.bytes), { level: 0 })
  const bytes = await writer.close()
  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/epub+zip' }),
    remoteImages,
    embeddedImages: images.length,
    sections: sections.length,
  }
}
