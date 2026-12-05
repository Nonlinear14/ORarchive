import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { onQuotaFull } from '../lib/storageQuota'
import { Modal } from './Modal'

/** 한 번 닫으면 이 시간 동안은 다시 띄우지 않는다 (로그 자동 저장이 거듭 막혀도 창이 쌓이지 않게) */
const QUIET_MS = 60_000

/**
 * 클라우드 공간이 가득 차서 저장이 막혔을 때 (2026-12-05, 0006): 용량 정리를 부탁하는 안내 창.
 * 저장하지 못한 내용은 이 기기(IndexedDB)에 그대로 남아 있어, 정리한 뒤 다시 저장하면 된다.
 */
export function QuotaDialog() {
  const [open, setOpen] = useState(false)
  const quietUntil = useRef(0)
  const navigate = useNavigate()

  useEffect(
    () =>
      onQuotaFull(() => {
        if (Date.now() < quietUntil.current) return
        setOpen(true)
      }),
    [],
  )

  if (!open) return null
  const close = () => {
    quietUntil.current = Date.now() + QUIET_MS
    setOpen(false)
  }
  return (
    <Modal title="클라우드 공간이 가득 찼어요" onClose={close}>
      <div className="confirm-message">
        <p>계정마다 50MB까지 저장할 수 있어요. 공간이 모자라 방금 내용을 서버에 저장하지 못했어요.</p>
        <p>저장하지 못한 내용은 이 기기에 그대로 남아 있어요. 쓰지 않는 문서를 지우거나 휴지통을 비운 뒤 다시 저장해 주세요.</p>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={close}>
          닫기
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            close()
            navigate('/settings#cloud')
          }}
        >
          용량 정리하러 가기
        </button>
      </div>
    </Modal>
  )
}
