import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { PAGE_SIZE, pageCount } from './pagination'

/**
 * 주소의 ?page= 로 지금 쪽을 정한다 — 편집기에 들어갔다 뒤로 오면 보던 쪽으로.
 * 범위를 벗어나면(마지막 쪽의 마지막 항목을 지움 등) 가까운 쪽을 보여 준다.
 */
export function usePage<T>(items: T[]) {
  const [params, setParams] = useSearchParams()
  const total = pageCount(items.length)
  const asked = Number.parseInt(params.get('page') ?? '1', 10)
  const page = Math.min(Math.max(Number.isFinite(asked) ? asked : 1, 1), total)
  const setPage = useCallback(
    (next: number) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (next <= 1) p.delete('page')
          else p.set('page', String(next))
          return p
        },
        { replace: true },
      )
    },
    [setParams],
  )
  return { page, total, setPage, visible: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) }
}
