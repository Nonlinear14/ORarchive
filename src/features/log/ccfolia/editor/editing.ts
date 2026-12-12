import type { CcfRow } from '../render'

/** 내용을 고칠 수 있는 메시지 — 2026-12-12 부터 모두 (system · 주사위 · 표도 원래 글 한 줄을 고친다, 고치면 카드를 다시 읽는다) */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- 메시지마다 묻는 자리는 남겨 둔다
export const isCcfEditable = (_row: Pick<CcfRow, 'kind'>) => true

/** 고친 글자 칸 → 저장할 글 (줄바꿈 \n, 꾸밈 없음) */
export function plainEditableToText(root: Node): string {
  let out = ''
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        out += (child.textContent ?? '').replace(/\u00a0/g, ' ')
        continue
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue
      const tag = (child as Element).tagName.toLowerCase()
      if (tag === 'br') {
        out += '\n'
        continue
      }
      if ((tag === 'div' || tag === 'p') && out && !out.endsWith('\n')) out += '\n'
      walk(child)
    }
  }
  walk(root)
  return out.replace(/\n+$/, '')
}
