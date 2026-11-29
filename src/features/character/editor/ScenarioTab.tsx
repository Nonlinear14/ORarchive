import { useId, useState } from 'react'
import { Icon } from '../../../components/Icon'
import { toneFor, useRuleFiles } from '../../sheet/ruleStore'
import { emptyScenario, isWebUrl, sortScenarios, type ScenarioRecord } from '../model'

const COLUMNS = ['시나리오', '룰', '시작일', '완료일', '성장', '링크'] as const

function ViewRow({ s, onEdit, onRemove }: { s: ScenarioRecord; onEdit?(): void; onRemove?(): void }) {
  const title = s.title.trim() || '이름 없는 시나리오'
  const { rules: files } = useRuleFiles()
  return (
    <tr>
      <td className="is-title" data-label="시나리오">
        {title}
      </td>
      <td data-label="룰">
        {s.rule ? <span className={`kind-chip rule-tone-${toneFor(s.rule, files)}`}>{s.rule}</span> : <span className="char-muted">—</span>}
      </td>
      <td data-label="시작일">{s.start || <span className="char-muted">—</span>}</td>
      <td data-label="완료일">{s.end || <span className="char-muted">{s.start ? '진행 중' : '—'}</span>}</td>
      <td data-label="성장">{s.growth || <span className="char-muted">—</span>}</td>
      <td className="col-link">
        {s.link && isWebUrl(s.link) ? (
          <a className="scenario-link" href={s.link} target="_blank" rel="noopener noreferrer" title={s.link} aria-label={`${title} 링크 열기`}>
            <Icon name="link" />
          </a>
        ) : null}
      </td>
      <td className="col-tools">
        {onEdit && onRemove && (
          <span className="row-tools">
            <button type="button" className="row-icon" aria-label={`${title} 수정`} title="수정" onClick={onEdit}>
              <Icon name="edit" />
            </button>
            <button type="button" className="row-icon is-delete" aria-label={`${title} 삭제`} title="삭제" onClick={onRemove}>
              <Icon name="trash" />
            </button>
          </span>
        )}
      </td>
    </tr>
  )
}

function EditRow({
  initial,
  rules,
  onDone,
  onCancel,
}: {
  initial: ScenarioRecord
  rules: string[]
  onDone(s: ScenarioRecord): void
  onCancel(): void
}) {
  const [s, setS] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const listId = useId()
  const set = (patch: Partial<ScenarioRecord>) => setS((cur) => ({ ...cur, ...patch }))
  function done() {
    const link = s.link.trim()
    if (link && !isWebUrl(link)) {
      setError('링크는 http:// 또는 https:// 로 시작하는 주소만 넣을 수 있어요.')
      return
    }
    if (s.start && s.end && s.end < s.start) {
      setError('완료일이 시작일보다 앞서요.')
      return
    }
    onDone({ ...s, title: s.title.trim(), rule: s.rule.trim(), growth: s.growth.trim(), link })
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault()
      done()
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      onCancel()
    }
  }
  return (
    <tr className="is-editing" onKeyDown={onKey}>
      <td data-label="시나리오">
        <input
          className="field-input"
          autoFocus
          value={s.title}
          placeholder="시나리오 이름"
          aria-label="시나리오 이름"
          onChange={(e) => set({ title: e.target.value })}
        />
      </td>
      <td data-label="룰">
        <input
          className="field-input"
          list={listId}
          value={s.rule}
          placeholder="룰"
          aria-label="룰"
          onChange={(e) => set({ rule: e.target.value })}
        />
        <datalist id={listId}>
          {rules.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
      </td>
      <td data-label="시작일">
        <input className="field-input" type="date" value={s.start} aria-label="시작일" onChange={(e) => set({ start: e.target.value })} />
      </td>
      <td data-label="완료일">
        <input className="field-input" type="date" value={s.end} aria-label="완료일" onChange={(e) => set({ end: e.target.value })} />
      </td>
      <td data-label="성장">
        <input
          className="field-input"
          value={s.growth}
          placeholder="예: 공적점 +2"
          aria-label="성장"
          onChange={(e) => set({ growth: e.target.value })}
        />
      </td>
      <td data-label="링크" colSpan={2}>
        <input className="field-input" value={s.link} placeholder="https://…" aria-label="링크" onChange={(e) => set({ link: e.target.value })} />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="scenario-edit-actions" style={{ marginTop: 6 }}>
          <button type="button" className="btn small" onClick={onCancel}>
            취소
          </button>
          <button type="button" className="btn small primary" onClick={done}>
            완료
          </button>
        </div>
      </td>
    </tr>
  )
}

/** 시나리오 기록 탭: 표 안에서 바로 추가 · 수정 (2026-11-29), 마우스를 올리면 수정 · 삭제 */
export function ScenarioTab({
  scenarios,
  rules,
  onChange,
  readOnly = false,
}: {
  scenarios: ScenarioRecord[]
  rules: string[]
  onChange(next: ScenarioRecord[]): void
  /** 보기 화면: 추가 · 수정 · 삭제 없음 (2026-11-29) */
  readOnly?: boolean
}) {
  // 수정 중인 기록 (새로 추가한 기록은 아직 목록에 없다)
  const [editing, setEditing] = useState<{ record: ScenarioRecord; isNew: boolean } | null>(null)
  const rows = sortScenarios(scenarios)
  return (
    <section aria-label="시나리오 기록">
      <div className="scenario-top">
        <div className="scenario-count">
          <b>{scenarios.length}</b>개 시나리오를 다녀왔어요
        </div>
        {!readOnly && (
          <button
            type="button"
            className="btn primary"
            disabled={!!editing?.isNew}
            onClick={() => setEditing({ record: emptyScenario(), isNew: true })}
          >
            <Icon name="plus" /> 기록 추가
          </button>
        )}
      </div>
      {rows.length === 0 && !editing ? (
        <div className="scenario-empty">
          아직 기록이 없어요. {readOnly ? '편집을 눌러 다녀온 시나리오를 추가해 보세요.' : '다녀온 시나리오를 추가해 보세요.'}
        </div>
      ) : (
        <table className="scenario-table">
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th key={c} className={c === '링크' ? 'col-link' : undefined}>
                  {c}
                </th>
              ))}
              <th className="col-tools">
                <span className="sr-only">작업</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {editing?.isNew && (
              <EditRow
                key={editing.record.id}
                initial={editing.record}
                rules={rules}
                onCancel={() => setEditing(null)}
                onDone={(s) => {
                  onChange([s, ...scenarios])
                  setEditing(null)
                }}
              />
            )}
            {rows.map((s) =>
              editing && !editing.isNew && editing.record.id === s.id ? (
                <EditRow
                  key={s.id}
                  initial={s}
                  rules={rules}
                  onCancel={() => setEditing(null)}
                  onDone={(next) => {
                    onChange(scenarios.map((x) => (x.id === s.id ? next : x)))
                    setEditing(null)
                  }}
                />
              ) : (
                <ViewRow
                  key={s.id}
                  s={s}
                  onEdit={readOnly ? undefined : () => setEditing({ record: s, isNew: false })}
                  onRemove={readOnly ? undefined : () => onChange(scenarios.filter((x) => x.id !== s.id))}
                />
              ),
            )}
          </tbody>
        </table>
      )}
    </section>
  )
}
