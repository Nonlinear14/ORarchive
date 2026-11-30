/**
 * 룰 파일의 틀(sheet.html) · CSS 정리 (4-2, 2026-11-29).
 * 스크립트 · 이벤트 속성 · 외부 연결을 모두 지운다. 그림은 룰 파일 안의 images/ 파일만, data URI 로 바꿔 넣는다.
 */
import DOMPurify from 'dompurify'

/** images/이름 → data URI */
export type ImageMap = Record<string, string>

const TAGS = [
  'div',
  'span',
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'section',
  'header',
  'footer',
  'article',
  'aside',
  'main',
  'nav',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'small',
  'sub',
  'sup',
  'mark',
  'ruby',
  'rt',
  'rp',
  'img',
  'figure',
  'figcaption',
  'label',
  'input',
  'textarea',
  'select',
  'option',
  'optgroup',
  'button',
  'fieldset',
  'legend',
  'details',
  'summary',
  'output',
  'meter',
  'progress',
]

const ATTRS = [
  'class',
  'id',
  'style',
  'title',
  'colspan',
  'rowspan',
  'span',
  'type',
  'value',
  'placeholder',
  'min',
  'max',
  'step',
  'rows',
  'cols',
  'maxlength',
  'size',
  'checked',
  'selected',
  'readonly',
  'src',
  'alt',
  'width',
  'height',
  'for',
  'name',
  'open',
  'label',
  'lang',
  'dir',
]

const INPUT_TYPES = new Set(['text', 'number', 'checkbox'])

/** 이미 넣어 둔 그림(저장된 틀을 다시 정리할 때): 래스터 그림 data URI 만 (svg 제외) */
const SAFE_DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i

function imageRef(raw: string, images: ImageMap): string | null {
  const name = raw.trim().replace(/^\.\//, '')
  if (Object.prototype.hasOwnProperty.call(images, name)) return images[name]
  return SAFE_DATA_IMAGE.test(name) ? name : null
}

/** CSS 정리: @import · @font-face · 스크립트 · 외부 주소를 지우고 images/ 그림만 data URI 로 */
export function sanitizeCss(css: string, images: ImageMap): string {
  let out = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\uE000/g, '')
    // 이스케이프로 막은 글자를 숨기지 못하게 역슬래시 이스케이프를 지운다
    .replace(/\\[0-9a-f]{1,6}\s?|\\[\s\S]?/gi, '')
    .replace(/<\/?style[^>]*>/gi, '')
  // @font-face { … } 블록과 @import · @namespace · @charset
  out = out.replace(/@font-face\s*\{[^}]*\}/gi, '').replace(/@(import|namespace|charset)[^;{]*;?/gi, '')
  // 허용한 그림은 잠시 자리표시로 바꿔 두고, 남은 url( 을 모두 막은 뒤 되돌린다
  const kept: string[] = []
  out = out.replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (_, _q: string, ref: string) => {
    const data = imageRef(ref, images)
    if (!data) return 'none'
    kept.push(data)
    return `\uE000${kept.length - 1}\uE000`
  })
  // 남은 url( · 스크립트 흔적은 값째로 막는다
  out = out
    .replace(/url\s*\(/gi, 'none(')
    .replace(/expression\s*\(|javascript\s*:|vbscript\s*:|-moz-binding|behavior\s*:/gi, 'invalid:')
    .replace(/@import/gi, '')
  return out.replace(/\uE000(\d+)\uE000/g, (_, i: string) => `url("${kept[Number(i)]}")`)
}

let purifier: ReturnType<typeof DOMPurify> | null = null
let currentImages: ImageMap = {}

function getPurifier() {
  if (purifier) return purifier
  const p = DOMPurify(window)
  // 그림 주소는 검사 전에 바꾼다 (images/이름 → data URI, 그 밖은 비움)
  p.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'src') data.attrValue = node.tagName === 'IMG' ? (imageRef(data.attrValue, currentImages) ?? '') : ''
  })
  p.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return
    if (node.hasAttribute('style')) {
      const css = sanitizeCss(node.getAttribute('style') ?? '', currentImages)
      if (css.trim()) node.setAttribute('style', css)
      else node.removeAttribute('style')
    }
    if (node.tagName === 'IMG' && !node.getAttribute('src')) node.removeAttribute('src')
    if (node.tagName === 'INPUT') {
      const type = (node.getAttribute('type') ?? 'text').toLowerCase()
      node.setAttribute('type', INPUT_TYPES.has(type) ? type : 'text')
    }
    if (node.tagName === 'BUTTON') node.setAttribute('type', 'button')
  })
  purifier = p
  return p
}

/** 틀 정리: 허용한 태그 · 속성(+ data-* · aria-*)만, 스크립트 · 이벤트 · 링크 · 폼 · iframe 없음 */
export function sanitizeTemplate(html: string, images: ImageMap): string {
  const p = getPurifier()
  currentImages = images
  try {
    return p.sanitize(html, {
      ALLOWED_TAGS: TAGS,
      ALLOWED_ATTR: ATTRS,
      ALLOW_DATA_ATTR: true,
      ALLOW_ARIA_ATTR: true,
      KEEP_CONTENT: true,
    })
  } finally {
    currentImages = {}
  }
}
