import { useState } from 'react'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { copyText } from '../../../lib/clipboard'
import { profileShareUrl, useProfileShare, type ProfileShareRow } from '../profileShare'
import '../../sheet/sheet.css'

/**
 * 인적사항 공유 창 (2026-12-11, 0010)
 * - 공유 전: 무엇이 공개되는지 알리고 "공유하기"
 * - 공유 중: 링크 · 링크 복사 · 공유 해제(한 번 더 확인). 사본이 없어 저장할 때마다 링크에도 바로 반영된다
 */
export function ProfileShareDialog({
  name,
  share,
  onShare,
  onUnshare,
  onClose,
}: {
  name: string
  share: ProfileShareRow | null
  onShare(): Promise<void>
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
  const url = share ? profileShareUrl(share.id) : ''

  return (
    <Modal title="인적사항 공유" eyebrow="캐릭터" onClose={busy ? () => {} : onClose} className="share-dialog">
      <div className="share-body">
        <p className="share-what">
          <b>{name}</b>의 인적사항(이름 · 저널 · 표정 · 칸)을 링크로 공유해요. 캐릭터 시트와 시나리오 기록은 보이지 않아요.
        </p>
        <div className="callout share-warn" role="note">
          <Icon name="alert" />
          <span>링크를 아는 누구나 로그인 없이 볼 수 있어요. 인적사항을 고쳐 저장하면 링크에도 바로 반영돼요.</span>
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
                <button type="button" className="btn primary" disabled={busy} onClick={onClose}>
                  확인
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

/** 인적사항 탭 (보기 화면) 오른쪽 위: 공유하기 / 공유 중 + 공유 창 */
export function ProfileShareBar({ documentId, name, onToast }: { documentId: string; name: string; onToast(message: string): void }) {
  const share = useProfileShare(documentId)
  const [open, setOpen] = useState(false)
  return (
    <div className="cp-share-bar">
      <button
        type="button"
        className={`btn small${share.row ? ' is-shared' : ''}`}
        disabled={share.status === 'loading' || !share.repo}
        onClick={() => setOpen(true)}
      >
        <Icon name="link" /> {share.row ? '공유 중' : '공유하기'}
      </button>
      {open && share.repo && (
        <ProfileShareDialog
          name={name}
          share={share.row}
          onClose={() => setOpen(false)}
          onShare={async () => {
            share.set(await share.repo!.create(documentId))
          }}
          onUnshare={async () => {
            await share.repo!.remove(share.row!.id)
            share.set(null)
            setOpen(false)
            onToast('공유를 해제했어요.')
          }}
        />
      )}
    </div>
  )
}
