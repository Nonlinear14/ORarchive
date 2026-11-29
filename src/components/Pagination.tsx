import { pageItems } from '../lib/pagination'
import { Icon } from './Icon'
import './Pagination.css'

/** 목록 아래 쪽 번호 (< 1 2 ••• 5 ••• 9 10 >). 쪽이 하나여도 보인다 */
export function Pagination({ page, total, onChange }: { page: number; total: number; onChange(page: number): void }) {
  return (
    <nav className="pagination" aria-label="페이지">
      <button type="button" className="page-step" aria-label="이전 페이지" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <Icon name="chev" />
      </button>
      {pageItems(page, total).map((item, i) =>
        item === 'gap' ? (
          <span key={`gap${i}`} className="page-gap" aria-hidden="true">
            •••
          </span>
        ) : (
          <button
            key={item}
            type="button"
            className={item === page ? 'page-num active' : 'page-num'}
            aria-label={`${item}페이지`}
            aria-current={item === page ? 'page' : undefined}
            onClick={() => item !== page && onChange(item)}
          >
            {item}
          </button>
        ),
      )}
      <button type="button" className="page-step" aria-label="다음 페이지" disabled={page >= total} onClick={() => onChange(page + 1)}>
        <Icon name="chev" />
      </button>
    </nav>
  )
}
