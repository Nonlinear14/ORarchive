import { useState } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Icon } from '../../components/Icon'
import { useRuleFiles, type RuleFileMeta } from './ruleStore'
import { useCanCreateSheet } from './sheetPolicy'
import './sheet.css'

/**
 * 계정 설정 > 내 룰 파일 (2026-12-11, 시트 닫기 · 0009).
 * 시트가 닫혀 있으면 내 룰 관리 화면이 없으므로, 등록해 둔 룰 파일을 지워 공간을 비울 수 있게 여기에 목록과 지우기만 둔다.
 * 다시 등록할 수 없으니 지우기 전에 그 룰의 시트를 볼 수 없게 된다는 점을 알린다. 시트가 열려 있으면(관리자 포함) 보이지 않는다.
 */
export function RuleFilesCard() {
  const { canCreate, status } = useCanCreateSheet()
  const ruleFiles = useRuleFiles()
  const [removing, setRemoving] = useState<RuleFileMeta | null>(null)
  const [message, setMessage] = useState<{ tone: 'good' | 'error'; text: string } | null>(null)

  if (canCreate || status === 'loading' || ruleFiles.status === 'loading' || ruleFiles.rules.length === 0) return null

  return (
    <section className="settings-card" aria-labelledby="rule-files-card">
      <h3 id="rule-files-card">내 룰 파일</h3>
      <p>예전에 등록한 룰 파일이에요. 지우면 클라우드 공간이 비지만, 이 룰로 만든 캐릭터 시트는 더 이상 볼 수 없어요.</p>
      {ruleFiles.rules.map((rule) => (
        <div key={rule.id} className="connected">
          <span>
            <span className={`kind-chip rule-tone-${rule.color}`}>{rule.name}</span> <small>버전 {rule.version}</small>
          </span>
          <button type="button" className="btn small danger" aria-label={`${rule.name} 룰 파일 지우기`} onClick={() => setRemoving(rule)}>
            <Icon name="trash" /> 지우기
          </button>
        </div>
      ))}
      {message && (
        <p className="field-help" role="status">
          {message.text}
        </p>
      )}
      {removing && (
        <ConfirmDialog
          title="룰 파일을 지울까요?"
          message={
            <>
              <b>{removing.name}</b> 룰 파일을 이 계정에서 지워요. 지금은 룰 파일을 다시 등록할 수 없어서, 이 룰로 만든 캐릭터 시트는 더 이상 볼 수
              없어요. 캐릭터에 적어 둔 시트 값은 지워지지 않아요.
            </>
          }
          confirmLabel="지우기"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const name = removing.name
            try {
              await ruleFiles.remove(removing)
              setMessage({ tone: 'good', text: `${name} 룰 파일을 지웠어요.` })
            } catch {
              setMessage({ tone: 'error', text: '룰 파일을 지우지 못했어요. 잠시 뒤에 다시 해 주세요.' })
            }
            setRemoving(null)
          }}
        />
      )}
    </section>
  )
}
