import { useId, useState } from 'react'
import { Icon } from '../../../components/Icon'
import { RuleChip } from '../CharacterCard'
import { findOwnedRule, useOwnedRules, type OwnedRule } from '../ownedRules'
import { emptyScenario, isWebUrl, sortScenarios, type GrowthItem, type ScenarioRecord } from '../model'
import type { SheetTargets } from './useGrowthTargets'

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const itemsText = (items: GrowthItem[]) => items.map((i) => `${i.label} ${signed(i.delta)}`).join(', ')

const COLUMNS = ['시나리오', '룰', '시작일', '완료일', '성장', '링크'] as const

function ViewRow({ s, owned, onEdit, onRemove }: { s: ScenarioRecord; owned: OwnedRule[]; onEdit?(): void; onRemove?(): void }) {
  const title = s.title.trim() || '이름 없는 시나리오'
  return (
    <tr>
      <td className="is-title" data-label="시나리오">
        {title}
      </td>
      <td data-label="룰">
        {s.rule ? <RuleChip name={s.rule} owned={findOwnedRule(owned, s.rule)} /> : <span className="char-muted">—</span>}
      </td>
      <td data-label="시작일">{s.start || <span className="char-muted">—</span>}</td>
      <td data-label="완료일">{s.end || <span className="char-muted">{s.start ? '진행 중' : '—'}</span>}</td>
      <td data-label="성장">
        {s.growth || (!s.applied?.length && <span className="char-muted">—</span>)}
        {s.applied?.map((a) => (
          <div key={a.versionId} className="sg-applied">
            시트 반영 → 버전 ‘{a.name}’ · {itemsText(a.items)}
          </div>
        ))}
      </td>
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

type DraftItem = { id: number; key: string; delta: string }

function EditRow({
  initial,
  sheets,
  onDone,
  onCancel,
  onApply,
}: {
  initial: ScenarioRecord
  sheets: SheetTargets[]
  onDone(s: ScenarioRecord): void
  onCancel(): void
  onApply?(s: ScenarioRecord, sheetId: string, items: GrowthItem[]): void
}) {
  const [s, setS] = useState(initial)
  // 시트에 반영 (4-3): 고른 시트 · 칸 · 증감
  const defaultSheet =
    sheets.find((x) => x.sheetId === initial.sheetGrowth?.sheetId) ??
    sheets.find((x) => x.rule.replace(/\s+/g, '').toLowerCase() === initial.rule.replace(/\s+/g, '').toLowerCase()) ??
    sheets[0]
  const [sheetId, setSheetId] = useState(defaultSheet?.sheetId ?? '')
  const [items, setItems] = useState<DraftItem[]>(() =>
    (initial.sheetGrowth?.items ?? []).map((i, n) => ({ id: n, key: i.key, delta: String(i.delta) })),
  )
  const [seq, setSeq] = useState(items.length)
  const target = sheets.find((x) => x.sheetId === sheetId)
  const growthItems = (): GrowthItem[] =>
    items
      .map((i) => ({ key: i.key, delta: Number(i.delta), label: target?.targets?.find((t) => t.key === i.key)?.label ?? i.key }))
      .filter((i) => i.key && Number.isFinite(i.delta) && i.delta !== 0)
  const [error, setError] = useState<string | null>(null)
  const listId = useId()
  const { rules: owned } = useOwnedRules()
  const set = (patch: Partial<ScenarioRecord>) => setS((cur) => ({ ...cur, ...patch }))
  /** 검사 후 정리한 기록 (문제가 있으면 null) */
  function finish(): ScenarioRecord | null {
    const link = s.link.trim()
    if (link && !isWebUrl(link)) {
      setError('링크는 http:// 또는 https:// 로 시작하는 주소만 넣을 수 있어요.')
      return null
    }
    if (s.start && s.end && s.end < s.start) {
      setError('완료일이 시작일보다 앞서요.')
      return null
    }
    const next: ScenarioRecord = { ...s, title: s.title.trim(), rule: s.rule.trim(), growth: s.growth.trim(), link }
    const g = growthItems()
    if (sheetId && g.length) next.sheetGrowth = { sheetId, items: g }
    else delete next.sheetGrowth
    return next
  }
  function done() {
    const next = finish()
    if (next) onDone(next)
  }
  function apply() {
    const g = growthItems()
    if (!g.length) {
      setError('반영할 칸과 증감을 적어 주세요.')
      return
    }
    const next = finish()
    if (next && onApply) onApply(next, sheetId, g)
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
    <>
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
          {/* 룰: 내 룰 관리의 목록에서 고르거나 직접 입력 (2026-12-11) */}
          <input className="field-input" list={listId} value={s.rule} placeholder="룰" aria-label="룰" onChange={(e) => set({ rule: e.target.value })} />
          <datalist id={listId}>
            {owned.map((r) => (
              <option key={r.id} value={r.name} />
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
      {sheets.length > 0 && onApply && (
        <tr className="is-editing sg-row" onKeyDown={(e) => e.key === 'Escape' && onKey(e)}>
          <td colSpan={COLUMNS.length + 1}>
            <div className="sg-panel" role="group" aria-label="시트에 반영">
              <div className="sg-head">
                <b>시트에 반영</b>
                <select className="field-input" aria-label="반영할 시트" value={sheetId} onChange={(e) => setSheetId(e.target.value)}>
                  {sheets.map((x) => (
                    <option key={x.sheetId} value={x.sheetId}>
                      {x.rule}
                    </option>
                  ))}
                </select>
                <span className="sg-hint">칸을 고르고 늘거나 줄어든 만큼 적은 뒤 반영하면, 지금 버전을 복사해 값을 더한 새 버전이 생겨요.</span>
              </div>
              {!target?.targets ? (
                <p className="sg-hint">{target?.missing ? '이 룰의 룰 파일이 없어 반영할 칸을 고를 수 없어요.' : '반영할 칸을 불러오는 중…'}</p>
              ) : target.targets.length === 0 ? (
                <p className="sg-hint">이 룰 파일에는 반영할 수 있는 칸이 없어요.</p>
              ) : (
                <>
                  {items.map((it) => (
                    <div key={it.id} className="sg-item">
                      <select
                        className="field-input"
                        aria-label="반영할 칸"
                        value={it.key}
                        onChange={(e) => setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, key: e.target.value } : x)))}
                      >
                        <option value="">칸 고르기</option>
                        {target.targets!.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        className="field-input sg-delta"
                        type="number"
                        aria-label="증감"
                        placeholder="+1"
                        value={it.delta}
                        onChange={(e) => setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, delta: e.target.value } : x)))}
                      />
                      <button
                        type="button"
                        className="row-icon is-delete"
                        aria-label="이 칸 빼기"
                        title="빼기"
                        onClick={() => setItems((cur) => cur.filter((x) => x.id !== it.id))}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  ))}
                  <div className="sg-actions">
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        setItems((cur) => [...cur, { id: seq, key: '', delta: '' }])
                        setSeq((n) => n + 1)
                      }}
                    >
                      <Icon name="plus" /> 칸 추가
                    </button>
                    <button type="button" className="btn small primary" disabled={growthItems().length === 0} onClick={apply}>
                      새 버전으로 반영
                    </button>
                  </div>
                </>
              )}
              {(s.applied ?? []).map((a) => (
                <div key={a.versionId} className="sg-applied">
                  반영함 → 버전 ‘{a.name}’ · {itemsText(a.items)}
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

/** 시나리오 기록 탭: 표 안에서 바로 추가 · 수정 (2026-11-29), 마우스를 올리면 수정 · 삭제 */
export function ScenarioTab({
  scenarios,
  onChange,
  readOnly = false,
  sheets = [],
  onApply,
}: {
  scenarios: ScenarioRecord[]
  onChange(next: ScenarioRecord[]): void
  /** 보기 화면: 추가 · 수정 · 삭제 없음 (2026-11-29) */
  readOnly?: boolean
  /** 성장 반영에 쓸 캐릭터 시트 (4-3) */
  sheets?: SheetTargets[]
  /** 성장 반영: 기록(반영 정보 포함)과 시트를 함께 바꾼다 */
  onApply?(record: ScenarioRecord, sheetId: string, items: GrowthItem[]): void
}) {
  const { rules: owned } = useOwnedRules()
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
                sheets={sheets}
                onApply={
                  onApply &&
                  ((rec, sheetId, items) => {
                    onApply(rec, sheetId, items)
                    setEditing(null)
                  })
                }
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
                  sheets={sheets}
                  onApply={
                    onApply &&
                    ((rec, sheetId, items) => {
                      onApply(rec, sheetId, items)
                      setEditing(null)
                    })
                  }
                  onCancel={() => setEditing(null)}
                  onDone={(next) => {
                    onChange(scenarios.map((x) => (x.id === s.id ? next : x)))
                    setEditing(null)
                  }}
                />
              ) : (
                <ViewRow
                  owned={owned}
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
