import { useCallback, useState } from 'react'
import { Modal } from '../../../components/Modal'
import { CcfoliaImportBody } from '../ccfolia/pages/ImportCcfoliaDialog'
import { Roll20ImportBody } from '../roll20/pages/ImportLogDialog'

type Platform = 'roll20' | 'ccfolia'

const LABELS: Record<Platform, string> = { roll20: 'Roll20 로그', ccfolia: '코코포리아 로그' }

/**
 * 로그 목록의 "새 로그 불러오기" (2026-11-29): Roll20 / 코코포리아 탭. 처음엔 Roll20 탭.
 * 한쪽 탭에서 로그를 읽으면(결과가 생기면) 다른 탭은 누를 수 없다 — 섞여서 헷갈리지 않게. 다른 플랫폼은 창을 닫고 다시 연다.
 * 두 탭은 함께 그려 두고 고른 탭만 보인다 (탭을 오가도 읽은 결과 · 이름이 남는다).
 */
export function NewLogDialog({ onClose }: { onClose(): void }) {
  const [tab, setTab] = useState<Platform>('roll20')
  const [filled, setFilled] = useState<Platform | null>(null)
  const onRoll20 = useCallback((has: boolean) => setFilled((f) => (has ? 'roll20' : f === 'roll20' ? null : f)), [])
  const onCcfolia = useCallback((has: boolean) => setFilled((f) => (has ? 'ccfolia' : f === 'ccfolia' ? null : f)), [])
  const tabs: Platform[] = ['roll20', 'ccfolia']

  return (
    <Modal title="새 로그 불러오기" eyebrow="LOG ARCHIVE / NEW" onClose={onClose} wide className="import-modal">
      <div className="segmented import-platforms" role="tablist" aria-label="플랫폼">
        {tabs.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            id={`new-log-tab-${p}`}
            aria-controls={`new-log-panel-${p}`}
            aria-selected={tab === p}
            className={tab === p ? 'active' : ''}
            disabled={filled !== null && filled !== p}
            onClick={() => setTab(p)}
          >
            {LABELS[p]}
          </button>
        ))}
      </div>
      {filled && (
        <p className="field-help import-lock" role="note">
          {LABELS[filled]}를 읽었어요. 다른 플랫폼의 로그를 불러오려면 이 창을 닫고 다시 열어 주세요.
        </p>
      )}
      <div role="tabpanel" id="new-log-panel-roll20" aria-labelledby="new-log-tab-roll20" hidden={tab !== 'roll20'}>
        <Roll20ImportBody onClose={onClose} onInput={onRoll20} />
      </div>
      <div role="tabpanel" id="new-log-panel-ccfolia" aria-labelledby="new-log-tab-ccfolia" hidden={tab !== 'ccfolia'}>
        <CcfoliaImportBody onClose={onClose} onInput={onCcfolia} />
      </div>
    </Modal>
  )
}
