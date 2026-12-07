import { useLayoutEffect, useRef, useState } from 'react'

/** 수정 중 이름 옆 표정 고르기 자리 (그림자 DOM 의 이름 HTML 안에 넣고, 드롭다운은 포털로 그린다) */
export const FACE_SLOT = '<span class="face-slot"></span>'

/** 이름 HTML 안의 표정 자리를 찾는다 (이름 HTML 이 바뀌면 다시) */
export function useFaceSlot(enabled: boolean, html: string) {
  const headRef = useRef<HTMLSpanElement>(null)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setSlot(enabled ? (headRef.current?.querySelector<HTMLElement>('.face-slot') ?? null) : null)
  }, [enabled, html])
  return { headRef, slot }
}
