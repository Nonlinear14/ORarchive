import { useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { PageHeading } from '../../../components/PageHeading'
import { Toast } from '../../../components/Toast'
import { formatRelativeTime } from '../../../lib/format'
import { useToast } from '../../../lib/useToast'
import { RuleRegisterDialog } from '../RuleRegisterDialog'
import { useCanCreateSheet } from '../sheetPolicy'
import { OwnedRulesSection } from './OwnedRulesSection'
import { useRuleFiles, type RuleFileMeta } from '../ruleStore'
import { ToneSwatches } from '../ToneSwatches'
import '../../../components/DocumentList.css'
import '../../character/character.css'
import '../sheet.css'

/**
 * 설정 > 내 룰 관리 (2026-12-11 개편): 위는 가지고 있는 룰 목록(직접 입력, 모든 계정 — OwnedRulesSection),
 * 아래는 시트가 열려 있을 때(관리자)만 룰 파일(4-2: 등록한 룰 파일 목록 · 칩 색 바꾸기 · 지우기 · 등록).
 */
export default function RulesPage() {
  const { toast, show } = useToast()
  const { canCreate } = useCanCreateSheet()
  return (
    <>
      <PageHeading eyebrow="SETTING / RULES" title="내 룰 관리" description="가지고 있는 룰과 서플리먼트를 적어 두고, 칩 색을 정하세요." />
      <OwnedRulesSection onToast={show} />
      {canCreate && <RuleFilesSection onToast={show} />}
      <Toast toast={toast} />
    </>
  )
}

/** 룰 파일 (관리자, 4-2): 캐릭터 시트용 암호 ZIP */
function RuleFilesSection({ onToast: show }: { onToast(message: string, tone?: 'good' | 'error'): void }) {
  const ruleFiles = useRuleFiles()
  const [registering, setRegistering] = useState(false)
  const [removing, setRemoving] = useState<RuleFileMeta | null>(null)
  const [coloring, setColoring] = useState<string | null>(null)

  const changeColor = async (rule: RuleFileMeta, tone: number) => {
    setColoring(null)
    if (tone === rule.color) return
    try {
      await ruleFiles.setColor(rule.id, tone)
    } catch {
      show('색을 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.', 'error')
    }
  }

  return (
    <section className="owned-rules rule-files-admin" aria-labelledby="rule-files-title">
      <div className="owned-rules-head">
        <h2 id="rule-files-title">룰 파일 (관리자)</h2>
        <button type="button" className="btn" onClick={() => setRegistering(true)}>
          <Icon name="plus" /> 룰 파일 등록
        </button>
      </div>
      <p className="rules-foot">캐릭터 시트용 룰 파일(.zip)이에요. 시트가 열려 있을 때(관리자)만 보여요.</p>
      {ruleFiles.status === 'loading' ? (
        <LoadingState label="룰 목록을 불러오는 중…" />
      ) : ruleFiles.status === 'error' && ruleFiles.rules.length === 0 ? (
        <div className="callout danger" role="alert">
          <Icon name="alert" />
          <span>
            룰 목록을 불러오지 못했어요.{' '}
            <button type="button" className="text-link" onClick={() => void ruleFiles.reload()}>
              다시 불러오기
            </button>
          </span>
        </div>
      ) : ruleFiles.rules.length === 0 ? (
        <div className="rules-empty">
          <strong>아직 등록한 룰이 없어요.</strong>
          <span>관리자에게 받은 룰 파일(.zip)과 암호로 등록해 주세요.</span>
          <button type="button" className="btn" onClick={() => setRegistering(true)}>
            <Icon name="plus" /> 룰 등록
          </button>
        </div>
      ) : (
        <div className="rules-table" role="table" aria-label="내 룰">
          <div className="rules-row rules-head" role="row">
            <span role="columnheader">룰</span>
            <span role="columnheader">룰 파일 버전</span>
            <span role="columnheader">등록 · 바꾼 날</span>
            <span role="columnheader">칩 색</span>
            <span role="columnheader" className="sr-only">
              지우기
            </span>
          </div>
          {ruleFiles.rules.map((rule) => (
            <div key={rule.id} className="rules-row" role="row">
              <span role="cell">
                <span className={`kind-chip rule-tone-${rule.color}`}>{rule.name}</span>
              </span>
              <span role="cell">버전 {rule.version}</span>
              <span role="cell" className="char-muted">
                {formatRelativeTime(rule.updated_at)}
              </span>
              <span role="cell" className="rules-color">
                {coloring === rule.id ? (
                  <ToneSwatches value={rule.color} onChange={(tone) => void changeColor(rule, tone)} label={`${rule.name} 칩 색`} />
                ) : (
                  <button type="button" className="btn small" onClick={() => setColoring(rule.id)}>
                    <span className={`tone-dot rule-tone-${rule.color}`} aria-hidden="true" /> 색 바꾸기
                  </button>
                )}
              </span>
              <span role="cell">
                <button
                  type="button"
                  className="row-icon is-delete"
                  title="지우기"
                  aria-label={`${rule.name} 룰 파일 지우기`}
                  onClick={() => setRemoving(rule)}
                >
                  <Icon name="trash" />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="rules-foot">룰 파일은 50개까지 등록할 수 있어요. 같은 룰의 새 파일을 등록하면 바꿔서 등록돼요.</p>
      {registering && <RuleRegisterDialog onClose={() => setRegistering(false)} onDone={(rule) => show(`${rule.name} 룰을 등록했어요.`)} />}
      {removing && (
        <ConfirmDialog
          title="룰 파일을 지울까요?"
          message={
            <>
              <b>{removing.name}</b> 룰 파일을 이 계정에서 지워요. 캐릭터에 적어 둔 시트 값은 지워지지 않고, 같은 룰 파일을 다시 등록하면 다시 보여요.
            </>
          }
          confirmLabel="지우기"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await ruleFiles.remove(removing)
            setRemoving(null)
            show('룰 파일을 지웠어요.')
          }}
        />
      )}
    </section>
  )
}
