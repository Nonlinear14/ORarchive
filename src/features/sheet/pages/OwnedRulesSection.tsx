import { useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Icon } from '../../../components/Icon'
import { formatRelativeTime } from '../../../lib/format'
import { RuleChip } from '../../character/CharacterCard'
import { ruleKeyOf } from '../../character/model'
import { MAX_OWNED_RULES, newOwnedRule, splitSupplements, supplementsText, useOwnedRules, type OwnedRule } from '../../character/ownedRules'
import { RuleColorPicker } from '../RuleColorPicker'

function EditRow({
  initial,
  others,
  onDone,
  onCancel,
}: {
  initial: OwnedRule
  /** 이름이 겹치면 안 되는 다른 룰 */
  others: OwnedRule[]
  onDone(rule: OwnedRule): void
  onCancel(): void
}) {
  const [name, setName] = useState(initial.name)
  const [supplements, setSupplements] = useState(initial.supplements.join(', '))
  const [color, setColor] = useState(initial.color)
  const [error, setError] = useState<string | null>(null)
  const finish = () => {
    const n = name.trim()
    if (!n) return setError('룰 이름을 적어 주세요.')
    if (others.some((r) => ruleKeyOf(r.name) === ruleKeyOf(n))) return setError('이미 있는 룰이에요.')
    onDone({ ...initial, name: n, supplements: splitSupplements(supplements), color, updatedAt: new Date().toISOString() })
  }
  return (
    <tr className="is-editing" onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <td data-label="룰">
        <input
          className="field-input"
          value={name}
          placeholder="룰 이름"
          aria-label="룰 이름"
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && finish()}
        />
      </td>
      <td data-label="서플리먼트">
        <input
          className="field-input"
          value={supplements}
          placeholder="쉼표로 나눠 적기 (예: IC, EA)"
          aria-label="서플리먼트"
          onChange={(e) => setSupplements(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && finish()}
        />
      </td>
      <td data-label="칩 색">
        <RuleColorPicker value={color} onChange={setColor} />
      </td>
      <td data-label="마지막 수정">
        <div className="row-edit-actions">
          <button type="button" className="btn small" onClick={onCancel}>
            취소
          </button>
          <button type="button" className="btn small primary" onClick={finish}>
            완료
          </button>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </td>
      <td className="col-tools" />
    </tr>
  )
}

/**
 * 설정 > 내 룰 관리 (2026-12-11): 가지고 있는 룰을 직접 적어 둔다.
 * 표 안에서 추가 · 수정(룰 이름 · 서플리먼트 · 칩 색), 마우스를 올린 줄에만 수정 · 삭제 (시나리오 기록과 같음).
 * 칩 색은 줄의 "색 바꾸기"로 바로 바꿀 수도 있다. 저장은 계정(prefs.rules) — 고칠 때마다 곧바로.
 */
export function OwnedRulesSection({ onToast }: { onToast(message: string, tone?: 'good' | 'error'): void }) {
  const { rules, save, ready } = useOwnedRules()
  const [editing, setEditing] = useState<{ rule: OwnedRule; isNew: boolean } | null>(null)
  const [coloring, setColoring] = useState<string | null>(null)
  const [removing, setRemoving] = useState<OwnedRule | null>(null)

  const commit = async (next: OwnedRule[], message?: string) => {
    try {
      await save(next)
      if (message) onToast(message)
      return true
    } catch (e) {
      onToast(e instanceof Error ? e.message : '저장하지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error')
      return false
    }
  }
  const full = rules.length >= MAX_OWNED_RULES

  return (
    <section className="owned-rules" aria-labelledby="owned-rules-title">
      <div className="owned-rules-head">
        <h2 id="owned-rules-title">
          내 룰 <span className="char-muted">{rules.length}</span>
        </h2>
        <button
          type="button"
          className="btn primary"
          disabled={!ready || full || !!editing?.isNew}
          onClick={() => setEditing({ rule: newOwnedRule(), isNew: true })}
        >
          <Icon name="plus" /> 룰 추가
        </button>
      </div>
      {rules.length === 0 && !editing ? (
        <div className="scenario-empty">아직 적어 둔 룰이 없어요. 가지고 있는 룰을 추가해 보세요.</div>
      ) : (
        <table className="scenario-table owned-rules-table">
          <thead>
            <tr>
              <th>룰</th>
              <th>서플리먼트</th>
              <th>칩 색</th>
              <th>마지막 수정</th>
              <th className="col-tools">
                <span className="sr-only">작업</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {editing?.isNew && (
              <EditRow
                key={editing.rule.id}
                initial={editing.rule}
                others={rules}
                onCancel={() => setEditing(null)}
                onDone={(r) => void commit([r, ...rules], `${r.name} 룰을 추가했어요.`).then((ok) => ok && setEditing(null))}
              />
            )}
            {rules.map((r) =>
              editing && !editing.isNew && editing.rule.id === r.id ? (
                <EditRow
                  key={r.id}
                  initial={r}
                  others={rules.filter((x) => x.id !== r.id)}
                  onCancel={() => setEditing(null)}
                  onDone={(next) => void commit(rules.map((x) => (x.id === r.id ? next : x))).then((ok) => ok && setEditing(null))}
                />
              ) : (
                <tr key={r.id}>
                  <td data-label="룰">
                    <RuleChip name={r.name} owned={r} />
                  </td>
                  <td data-label="서플리먼트">
                    {r.supplements.length ? (
                      <span className="owned-supps" title={r.supplements.join(', ')}>
                        {supplementsText(r.supplements).shown}
                        {supplementsText(r.supplements).more > 0 && <span className="kind-chip tone-neutral">+{supplementsText(r.supplements).more}</span>}
                      </span>
                    ) : (
                      <span className="char-muted">—</span>
                    )}
                  </td>
                  <td data-label="칩 색">
                    {coloring === r.id ? (
                      <RuleColorPicker
                        value={r.color}
                        label={`${r.name} 칩 색`}
                        onChange={(color) => {
                          setColoring(null)
                          if (color !== r.color) void commit(rules.map((x) => (x.id === r.id ? { ...x, color, updatedAt: new Date().toISOString() } : x)))
                        }}
                      />
                    ) : (
                      <button type="button" className="btn small" onClick={() => setColoring(r.id)}>
                        색 바꾸기
                      </button>
                    )}
                  </td>
                  <td data-label="마지막 수정" className="char-muted">
                    {r.updatedAt ? formatRelativeTime(r.updatedAt) : '—'}
                  </td>
                  <td className="col-tools">
                    <span className="row-tools">
                      <button type="button" className="row-icon" aria-label={`${r.name} 수정`} title="수정" onClick={() => setEditing({ rule: r, isNew: false })}>
                        <Icon name="edit" />
                      </button>
                      <button type="button" className="row-icon is-delete" aria-label={`${r.name} 삭제`} title="삭제" onClick={() => setRemoving(r)}>
                        <Icon name="trash" />
                      </button>
                    </span>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
      <p className="rules-foot">적어 둔 룰은 시나리오 기록의 룰 칸에서 고를 수 있고, 칩 색은 시나리오 기록 · 캐릭터 목록에 쓰여요. 목록에 없는 룰은 회색이에요.</p>
      {removing && (
        <ConfirmDialog
          title="룰을 지울까요?"
          message={
            <>
              <b>{removing.name}</b> 룰을 내 룰 목록에서 지워요. 캐릭터의 시나리오 기록에 적힌 룰 이름은 그대로 남고, 칩만 회색이 돼요.
            </>
          }
          confirmLabel="지우기"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const name = removing.name
            if (await commit(rules.filter((x) => x.id !== removing.id), `${name} 룰을 지웠어요.`)) setRemoving(null)
          }}
        />
      )}
    </section>
  )
}
