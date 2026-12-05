import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * 코드 직접 고치기 상자 (2026-12-05): 고른 메시지의 코드 줄을 강조한다.
 * 글자 입력 상자(textarea)는 일부 글자만 칠할 수 없어서, 같은 글꼴 · 줄바꿈으로 그린 강조 층을 뒤에 겹친다
 * (입력은 그대로 상자에서, 상자를 스크롤하면 뒤 층도 함께). 저장 · 복사 결과는 바뀌지 않는다.
 * 반대로 상자 안에서 커서를 어떤 메시지 줄에 두면 그 메시지를 고른다 (onCaret).
 */
export function CodeBox({
  code,
  onChange,
  highlight,
  onCaret,
}: {
  code: string
  onChange(value: string): void
  /** 고른 메시지의 글자 범위 (줄 단위로 넓혀 칠한다) */
  highlight: { start: number; end: number } | null
  /** 커서가 놓인 글자 위치 */
  onCaret(position: number): void
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLElement>(null)
  /** 커서로 고른 경우에는 상자를 스크롤하지 않는다 (사용자가 이미 거기 있음) */
  const fromCaret = useRef(false)

  // 줄 단위로 넓힌 범위
  let lines: { start: number; end: number } | null = null
  if (highlight) {
    const start = code.lastIndexOf('\n', Math.max(0, highlight.start - 1)) + 1
    const nl = code.indexOf('\n', Math.max(highlight.start, highlight.end - 1))
    lines = { start: highlight.start === 0 ? 0 : start, end: nl === -1 ? code.length : nl }
  }

  const syncScroll = () => {
    if (backRef.current && areaRef.current) backRef.current.scrollTop = areaRef.current.scrollTop
  }

  // 미리보기에서 고르면 그 줄이 상자 안에서 보이게 (상자 안만 스크롤)
  useLayoutEffect(() => {
    if (fromCaret.current) {
      fromCaret.current = false
      return
    }
    const area = areaRef.current
    const mark = markRef.current
    if (!area || !mark) return
    const top = mark.offsetTop
    const bottom = top + mark.offsetHeight
    if (top < area.scrollTop || bottom > area.scrollTop + area.clientHeight) {
      area.scrollTop = Math.max(0, top - 24)
      syncScroll()
    }
  }, [lines?.start, lines?.end])

  useEffect(syncScroll)

  const reportCaret = () => {
    const area = areaRef.current
    if (!area || document.activeElement !== area) return
    fromCaret.current = true
    onCaret(area.selectionStart)
  }

  return (
    <div className="r20-code-wrap">
      <div className="r20-code-back" ref={backRef} aria-hidden="true">
        {lines ? (
          <>
            {/* 강조 줄은 블록으로 그리므로, 앞 · 뒤의 줄바꿈 하나씩은 블록 경계가 대신한다 */}
            {code.slice(0, lines.start).replace(/\n$/, '')}
            <mark ref={markRef} className="r20-code-mark">
              {code.slice(lines.start, lines.end) || ' '}
            </mark>
            {code.slice(lines.end).replace(/^\n/, '')}
          </>
        ) : (
          code
        )}
        {'\n'}
      </div>
      <textarea
        ref={areaRef}
        id="r20-code"
        className="field-input r20-code"
        spellCheck={false}
        value={code}
        onScroll={syncScroll}
        onChange={(e) => onChange(e.target.value)}
        onClick={reportCaret}
        onKeyUp={reportCaret}
        onSelect={reportCaret}
      />
    </div>
  )
}
