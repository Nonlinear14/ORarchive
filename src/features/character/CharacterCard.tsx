import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import { documentPath, type DocumentSummary } from '../../lib/documents'
import { formatRelativeTime } from '../../lib/format'
import type { CSSProperties } from 'react'
import { characterSummaryOf, ruleChipVars, type CharacterSummary } from './model'
import { findOwnedRule, isPresetColor, useOwnedRules, type OwnedRule } from './ownedRules'
import './character.css'
import { displayableImage } from '../../lib/publicUrl'

/** 저널 그림 (없으면 테마색 바탕에 이름 첫 글자) */
export function CharacterAvatar({ summary, className = '' }: { summary: Pick<CharacterSummary, 'thumb' | 'color' | 'name'>; className?: string }) {
  const thumb = displayableImage(summary.thumb)
  if (thumb) return <img className={`char-avatar ${className}`} src={thumb} alt="" referrerPolicy="no-referrer" draggable={false} />
  return (
    <span className={`char-avatar is-empty ${className}`} style={{ background: summary.color }} aria-hidden="true">
      {[...(summary.name.trim() || '?')][0]}
    </span>
  )
}

/**
 * 룰 칩 하나 (2026-12-11): 내 룰 관리에서 정한 그 룰의 색 — 8색 프리셋 또는 직접 고른 색,
 * 내 룰 목록에 없는 룰은 회색
 */
export function RuleChip({ name, owned }: { name: string; owned?: OwnedRule }) {
  if (!owned) return <span className="kind-chip tone-neutral">{name}</span>
  if (isPresetColor(owned.color)) return <span className={`kind-chip rule-tone-${owned.color.slice(1)}`}>{name}</span>
  return (
    <span className="kind-chip rule-chip-color" style={ruleChipVars(owned.color) as CSSProperties}>
      {name}
    </span>
  )
}

/** 룰 칩: 2개까지, 넘으면 +n (2026-11-29). 색은 내 룰 관리의 색 (2026-12-11) */
export function RuleChips({ rules }: { rules: string[] }) {
  const { rules: owned } = useOwnedRules()
  if (rules.length === 0) return <span className="char-muted">—</span>
  return (
    <span className="rule-chips">
      {rules.slice(0, 2).map((rule) => (
        <RuleChip key={rule} name={rule} owned={findOwnedRule(owned, rule)} />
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
