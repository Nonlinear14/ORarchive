import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ROLL20_CHAT_CSS } from '../../log/roll20/render'
import { renderChatHtml, ROLL20_LINK_CSS } from '../parse'

/** 메시지를 고를 수 있을 때의 모양 (그림자 DOM 안) */
const PICK_CSS = `
::selection{background:#8a8a8a;color:currentColor}
.picking .message{cursor:pointer;transition:box-shadow .12s;user-select:none;-webkit-user-select:none}
.picking .message a,.picking .message img{-webkit-user-drag:none}
.picking .message:hover:not(.is-picked){box-shadow:0 0 0 1px color-mix(in srgb, var(--point) 50%, transparent)}
.picking .message.is-picked{box-shadow:0 0 0 2px var(--point),0 0 0 6px color-mix(in srgb, var(--point) 15%, transparent);cursor:grab;position:relative;z-index:1}
.picking.is-dragging .message{cursor:grabbing}
`
/* 고른 메시지 표시는 핸드아웃 블록 선택과 같다 (2026-11-29): 포인트색 2px + 옅은 바깥 테두리, 바탕색 없음 */

/**
 * Roll20 채팅창 모양 미리보기 (그림자 DOM — 롤꾸 스타일이 사이트 화면에 새지 않게).
 * onSelect 를 주면 메시지를 눌러 고를 수 있다 (여러 메시지 롤꾸) — selected 는 강조할 메시지 번호
 */
export function ChatPreview({
  code,
  answers,
  label = 'Roll20 채팅 미리보기',
  selected = null,
  onSelect,
  onMove,
}: {
  code: string
  answers: Record<string, string>
  label?: string
  selected?: number | null
  onSelect?(message: number): void
  /** 고른 메시지를 끌어서 다른 메시지 앞/뒤로 (여러 메시지 롤꾸, PC) */
  onMove?(from: number, target: number, side: 'before' | 'after'): void
}) {
  const host = useRef<HTMLDivElement>(null)
  const pick = useRef(onSelect)
  const move = useRef(onMove)
  const selectedRef = useRef(selected)
  useLayoutEffect(() => {
    pick.current = onSelect
    move.current = onMove
    selectedRef.current = selected
  })
  const [dropLine, setDropLine] = useState<{
    top: number
    left: number
    width: number
  } | null>(null)
  const html = useMemo(() => renderChatHtml(code, answers), [code, answers])
  const picking = !!onSelect
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' })
    root.innerHTML = `<style>${ROLL20_CHAT_CSS}${ROLL20_LINK_CSS}${PICK_CSS}:host{display:block}</style><div class="textchatcontainer withoutavatars${
      picking ? ' picking' : ''
    }"><div class="content">${
      html || '<div class="message desc"><div class="spacer"></div><span style="color:#888">코드를 넣으면 여기에 보여요</span></div>'
    }</div></div>`
  }, [html, picking])
  // 고른 메시지 강조 (다시 그리지 않고 표시만)
  useLayoutEffect(() => {
    const root = host.current?.shadowRoot
    if (!root) return
    root.querySelectorAll('.message.is-picked').forEach((m) => m.classList.remove('is-picked'))
    if (selected !== null) root.querySelector(`.message[data-msg="${selected}"]`)?.classList.add('is-picked')
  }, [selected, html, picking])
  // 메시지 누르기: 그림자 DOM 안의 .message[data-msg]
  useLayoutEffect(() => {
    const root = host.current?.shadowRoot
    if (!root || !picking) return
    const onClick = (e: Event) => {
      const msg = (e.target as Element | null)?.closest?.('.message[data-msg]')
      if (!msg) return
      e.preventDefault()
      pick.current?.(Number(msg.getAttribute('data-msg')))
    }
    root.addEventListener('click', onClick)
    return () => root.removeEventListener('click', onClick)
  }, [picking])
  // 고른 메시지 끌기: 놓을 자리(각 메시지 가운데 기준 앞/뒤)에 가로선, 놓으면 옮긴다. 끈 뒤의 click 은 버린다
  useEffect(() => {
    const root = host.current?.shadowRoot
    if (!root || !picking) return
    let drag: {
      from: number
      y: number
      dragging: boolean
      drop: { target: number; side: 'before' | 'after' } | null
    } | null = null
    const rows = () => [...root.querySelectorAll<HTMLElement>('.message[data-msg]')]
    const onDown = (e: Event) => {
      const ev = e as MouseEvent
      if (ev.button !== 0 || !move.current) return
      const msg = (ev.target as Element | null)?.closest?.('.message[data-msg]')
      const from = msg ? Number(msg.getAttribute('data-msg')) : NaN
      if (!msg || from !== selectedRef.current) return
      // 메시지 속 링크 · 이미지를 브라우저가 끌어 가지 않게 (그러면 mouseup 이 오지 않는다)
      ev.preventDefault()
      drag = { from, y: ev.clientY, dragging: false, drop: null }
    }
    const onMoveEv = (ev: MouseEvent) => {
      if (!drag) return
      if (!drag.dragging && Math.abs(ev.clientY - drag.y) < 4) return
      drag.dragging = true
      ev.preventDefault()
      root.querySelector('.textchatcontainer')?.classList.add('is-dragging')
      const list = rows()
      const box = host.current!.getBoundingClientRect()
      let hit: { target: number; side: 'before' | 'after'; y: number } | null = null
      for (const r of list) {
        const rect = r.getBoundingClientRect()
        if (ev.clientY < rect.top + rect.height / 2) {
          hit = { target: Number(r.dataset.msg), side: 'before', y: rect.top }
          break
        }
      }
      if (!hit && list.length) {
        const last = list[list.length - 1]
        hit = {
          target: Number(last.dataset.msg),
          side: 'after',
          y: last.getBoundingClientRect().bottom,
        }
      }
      const from = drag.from
      const noop =
        !hit || hit.target === from || (hit.side === 'before' && hit.target === from + 1) || (hit.side === 'after' && hit.target === from - 1)
      drag.drop = hit && !noop ? { target: hit.target, side: hit.side } : null
      setDropLine(hit && !noop ? { top: hit.y - 1, left: box.left + 6, width: box.width - 12 } : null)
    }
    const onUp = () => {
      const d = drag
      drag = null
      root.querySelector('.textchatcontainer')?.classList.remove('is-dragging')
      setDropLine(null)
      if (!d?.dragging) return
      const swallow = (ev: Event) => {
        ev.stopPropagation()
        ev.preventDefault()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      root.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => {
        window.removeEventListener('click', swallow, { capture: true })
        root.removeEventListener('click', swallow, { capture: true })
      }, 0)
      if (d.drop) move.current?.(d.from, d.drop.target, d.drop.side)
    }
    root.addEventListener('mousedown', onDown)
    document.addEventListener('mousemove', onMoveEv)
    document.addEventListener('mouseup', onUp)
    return () => {
      root.removeEventListener('mousedown', onDown)
      document.removeEventListener('mousemove', onMoveEv)
      document.removeEventListener('mouseup', onUp)
    }
  }, [picking, html])
  return (
    <>
      <div
        ref={host}
        className={`r20-chat${picking ? ' is-picking' : ''}`}
        role={picking ? 'group' : 'img'}
        aria-label={picking ? `${label} — 메시지를 누르면 그 메시지만 고쳐요` : label}
        data-testid="roll20-chat"
      />
      {/* 그림자 DOM 의 host 안에는 그릴 수 없어 옆에 둔다 (화면 기준 위치) */}
      {dropLine && (
        <div
          className="r20-drop-line"
          style={{
            top: dropLine.top,
            left: dropLine.left,
            width: dropLine.width,
          }}
          aria-hidden="true"
        />
      )}
    </>
  )
}
