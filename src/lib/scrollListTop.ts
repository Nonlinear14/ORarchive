/** 쪽을 바꾸면 목록 맨 위(검색창)가 보이게 — 이미 화면 안이면 그대로 */
export function scrollListTop(el: HTMLElement | null) {
  if (!el || el.getBoundingClientRect().top >= 0) return
  el.scrollIntoView?.({ block: 'start' })
}
