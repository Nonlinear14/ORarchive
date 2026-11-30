import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Modal } from '../../components/Modal'
import { copyText } from '../../lib/clipboard'
import { formatRelativeTime } from '../../lib/format'
import { shareUrl, type ShareRow } from './shareStore'

/**
 * 시트 공유 창 (4-4, 2026-11-30)
 * - 공유 전: 무엇이 공개되는지 알리고 "공유하기"
 * - 공유 중: 링크 · 링크 복사 · 지금 내용으로 바꾸기 · 공유 해제(한 번 더 확인)
 */
export function ShareDialog({
  title,
  share,
  onShare,
  onRefresh,
  onUnshare,
  onClose,
}: {
  /** "룰 · 버전" */
  title: string
  share: ShareRow | null
  onShare(): Promise<void>
  onRefresh(): Promise<void>
  onUnshare(): Promise<void>
  onClose(): void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmUnshare, setConfirmUnshare] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : '잠시 뒤에 다시 해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  const url = share ? shareUrl(share.id) : ''

  return (
    <Modal title="시트 공유" eyebrow="캐릭터 시트" onClose={busy ? () => {} : onClose} className="share-dialog">
      <div className="share-body">
        <p className="share-what">
          <b>{title}</b> 시트와 인적사항을 링크로 공유해요.
        </p>
        <div className="callout share-warn" role="note">
          <Icon name="alert" />
          <span>링크를 아는 누구나 로그인 없이 볼 수 있어요. 공유한 뒤에 고친 내용은 "지금 내용으로 바꾸기"를 눌러야 링크에 반영돼요.</span>
        </div>
        {share && (
          <>
            <label className="field-label" htmlFor="share-url">
              공유 링크
            </label>
            <div className="share-link">
              <input id="share-url" className="field-input" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void copyText(url).then(
                    () => setCopied(true),
                    () => setError('클립보드에 복사하지 못했어요. 링크를 직접 골라 복사해 주세요.'),
                  )
                }
              >
                <Icon name="copy" /> {copied ? '복사했어요' : '링크 복사'}
              </button>
            </div>
            <p className="share-when">마지막으로 공유한 내용: {formatRelativeTime(share.updated_at)}</p>
          </>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {confirmUnshare ? (
          <div className="share-confirm" role="group" aria-label="공유 해제 확인">
            <span>공유를 해제할까요? 이 링크는 더 이상 열리지 않아요.</span>
            <div className="modal-actions">
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirmUnshare(false)}>
                취소
              </button>
              <button type="button" className="btn danger" disabled={busy} onClick={() => void run(onUnshare)}>
                공유 해제
              </button>
            </div>
          </div>
        ) : (
          <div className="modal-actions">
            {share ? (
              <>
                <button type="button" className="btn danger" disabled={busy} onClick={() => setConfirmUnshare(true)}>
                  공유 해제
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await onRefresh()
                      setCopied(false)
                    })
                  }
                >
                  {busy ? '바꾸는 중…' : '지금 내용으로 바꾸기'}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn" disabled={busy} onClick={onClose}>
                  취소
                </button>
                <button type="button" className="btn primary" disabled={busy} onClick={() => void run(onShare)}>
                  {busy ? '공유하는 중…' : '공유하기'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
