import { useEffect, useId, useState, type ClipboardEvent, type DragEvent } from 'react'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { downloadBlob } from '../../../lib/download'
import { useOwnedRules } from '../../character/ownedRules'
import { buildEpub, convertToPng, epubFileName, sniffImageType, type EpubCover } from './epub'
import { todayLocal, type EpubInfo } from './epubInfo'
import './epub.css'

const COVER_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const COVER_MAX = 10 * 1024 * 1024

async function readCover(file: File): Promise<{ cover: EpubCover; url: string }> {
  if (!file.type.startsWith('image/') && !COVER_TYPES.includes(file.type)) throw new Error('그림 파일만 표지로 쓸 수 있어요.')
  if (file.size > COVER_MAX) throw new Error('표지 그림은 10MB 까지예요.')
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer())
  // 이름 · 종류 표시와 실제 내용이 다를 수 있다 (예: 이름은 .png 인 AVIF) — 내용을 보고, 전자책에 못 넣는 종류는 JPG 로 바꾼다
  let type = sniffImageType(bytes)
  if (!type || type === 'image/svg+xml') {
    const converted = await convertToPng(file, 'image/jpeg')
    if (!converted) throw new Error('이 그림은 읽을 수 없어요. PNG · JPG 그림으로 바꿔 넣어 주세요.')
    bytes = converted.bytes
    type = converted.type
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }))
  const size = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth || 1600, height: img.naturalHeight || 1000 })
    img.onerror = () => resolve({ width: 1600, height: 1000 })
    img.src = url
  })
  return { cover: { bytes, type, ...size }, url }
}

interface Props {
  /** 로그 문서 제목 (책 제목의 기본값) */
  title: string
  /** 이 로그에 기억해 둔 날짜 · 룰 */
  info: EpubInfo
  /** 블로그용 코드 (누를 때 만든다) */
  bodyHtml(): string
  /** 날짜 · 룰이 바뀌었으면 로그에 기억 */
  onRemember(info: EpubInfo): void
  onDone(message: string): void
  onClose(): void
}

/** 전자책(EPUB)으로 저장 (2026-12-14): 제목 · 날짜 · 룰 · 표지 그림만 적는다 */
export function EpubDialog({ title: docTitle, info, bodyHtml, onRemember, onDone, onClose }: Props) {
  const [title, setTitle] = useState(docTitle)
  const [date, setDate] = useState(info.date || todayLocal())
  const [rule, setRule] = useState(info.rule ?? '')
  const [cover, setCover] = useState<{ cover: EpubCover; url: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const { rules } = useOwnedRules()
  const listId = useId()

  useEffect(() => () => {
    if (cover) URL.revokeObjectURL(cover.url)
  }, [cover])

  async function pick(file: File | undefined | null) {
    if (!file) return
    setError(null)
    try {
      const got = await readCover(file)
      setCover({ ...got, name: file.name })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault()
    setDragging(false)
    void pick(e.dataTransfer.files[0])
  }
  const onPaste = (e: ClipboardEvent<HTMLElement>) => {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
    if (file) {
      e.preventDefault()
      void pick(file)
    }
  }

  async function save() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await buildEpub({ title: title.trim() || docTitle, date, rule, cover: cover?.cover, bodyHtml: bodyHtml() })
      downloadBlob(epubFileName(title.trim() || docTitle), result.blob)
      if ((info.date ?? '') !== date || (info.rule ?? '') !== rule.trim()) onRemember({ date, rule: rule.trim() })
      onDone(
        result.remoteImages
          ? `전자책을 저장했어요. 그림 ${result.remoteImages}개는 내려받지 못해 인터넷 주소로 남았어요 — 일부 전자책 앱에서는 보이지 않을 수 있어요.`
          : '전자책을 저장했어요.',
      )
      onClose()
    } catch (err) {
      setError(`전자책을 만들지 못했어요. ${err instanceof Error ? err.message : String(err)}`)
      setBusy(false)
    }
  }

  return (
    <Modal title="전자책으로 저장" eyebrow="LOG EDITOR / EPUB" onClose={busy ? () => {} : onClose} className="epub-dialog">
      <div className="epub-form" onPaste={onPaste}>
        <label className="epub-field">
          <span className="field-label">제목</span>
          <input className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={docTitle} />
        </label>
        <div className="epub-row">
          <label className="epub-field">
            <span className="field-label">날짜</span>
            <input className="field-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="epub-field">
            <span className="field-label">룰</span>
            <input className="field-input" value={rule} list={listId} onChange={(e) => setRule(e.target.value)} placeholder="예) 크툴루의 부름 7판" />
            <datalist id={listId}>
              {rules.map((r) => (
                <option key={r.id} value={r.name} />
              ))}
            </datalist>
          </label>
        </div>
        <span className="field-label">표지 이미지 (선택)</span>
        {cover ? (
          <div className="epub-cover">
            <img src={cover.url} alt="표지 미리보기" />
            <div className="epub-cover-info">
              <b>{cover.name}</b>
              <small>
                {cover.cover.width} × {cover.cover.height}px
              </small>
              <button type="button" className="btn small" onClick={() => setCover(null)}>
                표지 빼기
              </button>
            </div>
          </div>
        ) : (
          <label
            className={dragging ? 'dropzone small-drop dragging' : 'dropzone small-drop'}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <Icon name="image" />
            <b>표지 그림을 끌어다 놓거나, 눌러서 고르거나, 붙여 넣으세요</b>
            <small>없으면 표지 없이 본문부터 시작해요.</small>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="표지 이미지 파일"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>
        )}
        <p className="field-help">
          지금 보이는 모양 그대로(숨긴 메시지 제외) 담아요. 로그 속 그림은 내려받아 책 안에 넣어요. 작가 · 참여자 같은 정보는 Sigil 등 전자책 편집
          프로그램에서 더할 수 있어요.
        </p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose} disabled={busy}>
          취소
        </button>
        <button type="button" className="btn primary" onClick={() => void save()} disabled={busy}>
          <Icon name="download" /> {busy ? '만드는 중…' : '저장'}
        </button>
      </div>
    </Modal>
  )
}
