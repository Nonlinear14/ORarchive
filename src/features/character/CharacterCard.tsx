import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import { documentPath, type DocumentSummary } from '../../lib/documents'
import { formatRelativeTime } from '../../lib/format'
import { characterSummaryOf, ruleTone, type CharacterSummary } from './model'
import './character.css'

/** 저널 그림 (없으면 테마색 바탕에 이름 첫 글자) */
export function CharacterAvatar({ summary, className = '' }: { summary: Pick<CharacterSummary, 'thumb' | 'color' | 'name'>; className?: string }) {
  if (summary.thumb) return <img className={`char-avatar ${className}`} src={summary.thumb} alt="" referrerPolicy="no-referrer" draggable={false} />
  return (
    <span className={`char-avatar is-empty ${className}`} style={{ background: summary.color }} aria-hidden="true">
      {[...(summary.name.trim() || '?')][0]}
    </span>
  )
}

/** 룰 칩: 2개까지, 넘으면 +n (2026-11-29) */
export function RuleChips({ rules }: { rules: string[] }) {
  if (rules.length === 0) return <span className="char-muted">—</span>
  return (
    <span className="rule-chips">
      {rules.slice(0, 2).map((rule) => (
        <span key={rule} className={`kind-chip rule-tone-${ruleTone(rule)}`}>
          {rule}
        </span>
      ))}
      {rules.length > 2 && <span className="kind-chip tone-neutral">+{rules.length - 2}</span>}
    </span>
  )
}

/** 미리보기 카드: 저널 · 이름 · 한마디 (목록 · 홈) */
export function CharacterCard({
  doc,
  onDelete,
  compact = false,
}: {
  doc: DocumentSummary
  onDelete?(doc: DocumentSummary): void
  compact?: boolean
}) {
  const s = characterSummaryOf(doc)
  const name = s.name || '이름 없는 캐릭터'
  return (
    <article className={`char-card${compact ? ' is-compact' : ''}`}>
      <Link to={documentPath('character', doc.id)} className="char-card-open" aria-label={`${name} 열기`}>
        <CharacterAvatar summary={s} className="char-card-pic" />
        <div className="char-card-body">
          <strong>{name}</strong>
          {/* 한마디가 비면 보이지 않는다 (2026-11-29) */}
          {s.saying && <p>“{s.saying}”</p>}
          {!compact && (
            <small>
              기록 {s.scenarios} · 룰 {s.rules.length} · {formatRelativeTime(doc.updated_at)} 수정
            </small>
          )}
        </div>
      </Link>
      {onDelete && (
        <button type="button" className="row-icon is-delete char-card-delete" aria-label={`${name} 삭제`} title="삭제" onClick={() => onDelete(doc)}>
          <Icon name="trash" />
        </button>
      )}
    </article>
  )
}
