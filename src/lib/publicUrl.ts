/**
 * 내 컴퓨터 · 내부망 주소 막기 (5단계 보안 점검, 2026-11-30).
 *
 * 핸드아웃 · 로그 · 캐릭터 시트의 이미지는 받는 사람의 브라우저가 불러온다. 주소가 내부망(공유기 · 사내 서버)
 * 이나 자기 컴퓨터를 가리키면 그 사람의 브라우저가 자기 내부망으로 요청을 보내게 되므로 막는다.
 * - 새로 넣을 때: 입력을 받지 않는다 (PRIVATE_URL_MESSAGE)
 * - 이미 저장된 값: 지우지 않고, 그릴 때만 뺀다 (displayableImage · stripPrivateImages)
 * 공개 IP 숫자 주소는 막지 않는다.
 */

export const PRIVATE_URL_MESSAGE = '내 컴퓨터나 내부망 주소는 다른 사람이 볼 수 없어서 쓸 수 없어요.'

const PRIVATE_NAMES = /(^|\.)(localhost|local|lan|internal|home\.arpa)$/i

function ipv4Private(a: number, b: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  return a >= 224 // 멀티캐스트 · 예약 · 255.255.255.255
}

/** 주소의 호스트 이름(URL 이 정리한 모양: 소문자, IPv4 는 점 네 개, IPv6 는 [ ])이 내 컴퓨터 · 내부망인가 */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host) return true
  if (PRIVATE_NAMES.test(host)) return true
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (v4) return ipv4Private(Number(v4[1]), Number(v4[2]))
  if (host.startsWith('[') && host.endsWith(']')) {
    const v6 = host.slice(1, -1)
    if (v6 === '::' || v6 === '::1') return true
    // IPv4 를 담은 IPv6 (::ffff:7f00:1 · ::ffff:127.0.0.1)
    const mapped = /^::ffff:(?:([0-9a-f]{1,4}):([0-9a-f]{1,4})|(\d+)\.(\d+)\.\d+\.\d+)$/.exec(v6)
    if (mapped) {
      if (mapped[3] !== undefined) return ipv4Private(Number(mapped[3]), Number(mapped[4]))
      const hi = parseInt(mapped[1], 16)
      return ipv4Private(hi >> 8, hi & 0xff)
    }
    const first = parseInt(v6.split(':')[0] || '0', 16)
    if ((first & 0xfe00) === 0xfc00) return true // fc00::/7 고유 로컬
    if ((first & 0xffc0) === 0xfe80) return true // fe80::/10 링크 로컬
    return false
  }
  return false
}

/** 웹 주소이고 호스트가 내 컴퓨터 · 내부망인가 (주소가 아니면 false — PC 폴더 경로 등은 다른 검사가 맡는다) */
export function isPrivateUrl(raw: string): boolean {
  const value = raw.trim()
  if (!/^(https?:)?\/\//i.test(value)) return false
  try {
    return isPrivateHost(new URL(value.startsWith('//') ? `https:${value}` : value).hostname)
  } catch {
    return false
  }
}

/** 그려도 되는 그림 주소: 내부망 주소면 '' (data: 그림 · 그 밖은 그대로) */
export function displayableImage(src: string | undefined): string {
  if (!src) return ''
  return isPrivateUrl(src) ? '' : src
}

const URL_IN_CSS = /url\(\s*(['"]?)([^'")]*)\1\s*\)/gi

/** HTML 조각에서 내부망 주소 그림(<img> · style 의 url())을 뺀다. 저장된 값은 그대로, 그릴 때만 */
export function stripPrivateImages(html: string): string {
  if (!/(src|url)\s*[=(]/i.test(html) || typeof document === 'undefined') return html
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  let changed = false
  for (const img of tpl.content.querySelectorAll('img[src], source[src]')) {
    if (isPrivateUrl(img.getAttribute('src') ?? '')) {
      img.removeAttribute('src')
      changed = true
    }
  }
  for (const el of tpl.content.querySelectorAll<HTMLElement>('[style]')) {
    const style = el.getAttribute('style') ?? ''
    const next = style.replace(URL_IN_CSS, (all, _q: string, ref: string) => (isPrivateUrl(ref) ? 'none' : all))
    if (next !== style) {
      el.setAttribute('style', next)
      changed = true
    }
  }
  return changed ? tpl.innerHTML : html
}
