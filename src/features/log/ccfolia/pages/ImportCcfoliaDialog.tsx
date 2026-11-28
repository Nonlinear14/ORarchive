import { useEffect, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../../../components/Icon'
import { Modal } from '../../../../components/Modal'
import { documentPath } from '../../../../lib/documents'
import { errorMessageOf } from '../../../../lib/documentSync'
import { useRepository } from '../../../../lib/useRepository'
import { CCFOLIA_LOG_FORMAT, serializeCcfLog } from '../model'
import { avatarsFromJson } from '../avatars'
import { parseCcfoliaFile, type CcfParseResult } from '../parse'

/** 편집본 크기 한도 (Roll20 로그와 같다) */
const MAX_CONTENT_BYTES = 8 * 1024 * 1024

/** 새 코코포리아 로그 불러오기: 코코포리아 방에서 내보낸 HTML 파일 또는 JSON 파일 (붙여넣기 없음) */
export function ImportCcfoliaDialog({ onClose }: { onClose(): void }) {
  return (
    <Modal title="코코포리아 로그 불러오기" eyebrow="LOG ARCHIVE / CCFOLIA" onClose={onClose} wide className="import-modal">
      <CcfoliaImportBody onClose={onClose} />
    </Modal>
  )
}

/** 불러오기 창의 내용 (코코포리아 로그 불러오기 창 · "새 로그 불러오기" 창 코코포리아 탭) */
export function CcfoliaImportBody({ onClose, onInput }: { onClose(): void; onInput?(has: boolean): void }) {
  const repo = useRepository()
  const navigate = useNavigate()
  const [reading, setReading] = useState(false)
  const [result, setResult] = useState<CcfParseResult | null>(null)
  const [fileName, setFileName] = useState<string | undefined>()
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const hasResult = result !== null
  useEffect(() => onInput?.(hasResult), [onInput, hasResult])

  async function readFile(file: File | undefined) {
    if (!file) return
    if (!/\.(html?|json)$/i.test(file.name) && file.type !== 'text/html' && file.type !== 'application/json') {
      setError('HTML 파일(.html)이나 JSON 파일(.json)만 올릴 수 있어요.')
      return
    }
    const html = await file.text()
    setError(null)
    setResult(null)
    setReading(true)
    setTimeout(() => {
      try {
        const parsed = parseCcfoliaFile(html, file.name)
        setResult(parsed)
        setFileName(file.name)
        setTitle(parsed.title ?? '')
      } catch (err) {
        setError(errorMessageOf(err))
      } finally {
        setReading(false)
      }
    }, 0)
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setDragging(false)
    void readFile(event.dataTransfer.files[0])
  }

  async function create() {
    if (!result) return
    setSaving(true)
    setError(null)
    // JSON 로그의 프로필 이미지는 저널 크기로 줄여 캐릭터 설정에 넣는다
    let characters = result.content.characters
    let avatarFailed = 0
    if (result.avatars) {
      const shrunk = await avatarsFromJson(result.avatars)
      avatarFailed = shrunk.failed
      characters = { ...characters }
      for (const [speaker, avatar] of Object.entries(shrunk.avatars)) characters[speaker] = { ...characters[speaker], avatar }
    }
    const content = serializeCcfLog({ ...result.content, characters })
    if (JSON.stringify(content).length > MAX_CONTENT_BYTES) {
      setError('로그가 너무 커서 저장할 수 없어요. 탭별로 나눠 저장한 파일을 불러와 주세요.')
      setSaving(false)
      return
    }
    try {
      const doc = await repo.create({ type: 'log', title: title.trim() || '코코포리아 로그', content })
      // 줄이지 못한 프로필 이미지 수는 편집 화면에서 알린다 (그 캐릭터는 저널 없이 들어간다, 2026-11-29)
      navigate(documentPath(doc.type, doc.id, CCFOLIA_LOG_FORMAT), avatarFailed ? { state: { avatarFailed } } : undefined)
    } catch (err) {
      setError(errorMessageOf(err))
      setSaving(false)
    }
  }

  const n = (v: number) => v.toLocaleString('ko-KR')
  return (
    <>
      {/* 한 칸에서 HTML · JSON 을 함께 받고 형식은 파일을 보고 알아본다 (2026-11-29) */}
      <div className="import-ways single">
        <section className="import-way" aria-labelledby="import-way-ccf">
          <h3 id="import-way-ccf" className="import-way-title">
            <Icon name="upload" /> HTML · JSON 파일로 불러오기
          </h3>
          <label
            className={dragging ? 'dropzone dragging' : 'dropzone'}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <Icon name="upload" />
            <b>파일을 끌어다 놓거나 눌러서 고르세요</b>
            <input
              type="file"
              accept=".html,.htm,.json,text/html,application/json"
              className="sr-only"
              aria-label="코코포리아 로그 파일"
              onChange={(e) => void readFile(e.target.files?.[0])}
            />
          </label>
          <ol className="import-steps">
            <li>코코포리아 방 안에서 로그를 HTML 파일 또는 JSON 파일로 내보냅니다 (모든 탭 / 탭 하나 모두 돼요).</li>
            <li>저장한 .html 또는 .json 파일을 위 상자에 끌어다 놓거나 눌러서 고릅니다.</li>
          </ol>
          <p className="field-help">
            HTML인지 JSON인지는 파일을 보고 알아서 읽어요. JSON 파일에 들어 있는 프로필 이미지는 캐릭터마다 가장 많이 쓴 것 하나를 저널로 넣어요. ZIP 파일은 받지 않아요.
          </p>
        </section>
      </div>

      {reading && <p className="field-help" role="status">로그를 읽는 중이에요… 메시지가 많으면 몇 초 걸려요.</p>}
      {error && (
        <div className="callout danger" role="alert">
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      )}
      {result && (
        <div className="import-summary callout good-callout" role="status">
          <Icon name="check" />
          <div>
            <b>{fileName}</b>
            <span>
              메시지 {n(result.stats.messages)}개 · 캐릭터 {n(result.stats.speakers)}명 · 탭 {n(result.stats.tabs)}개 · 주사위 {n(result.stats.rolls)}개 · system{' '}
              {n(result.stats.system)}개
            </span>
            {result.avatars && (
              <span className="ext-line">
                <Icon name="check" /> 프로필 이미지 {n(Object.keys(result.avatars).length)}명 — 캐릭터마다 가장 많이 쓴 이미지를 저널로 넣어요.
              </span>
            )}
          </div>
        </div>
      )}
      {result && (
        <>
          <label className="field-label import-name" htmlFor="import-title">
            로그 이름
          </label>
          <input id="import-title" className="field-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </>
      )}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>
          취소
        </button>
        <button type="button" className="btn primary" disabled={!result || saving} onClick={() => void create()}>
          {saving ? '불러오는 중…' : '불러오기'}
        </button>
      </div>
      <p className="field-help">원본 파일은 서버에 올리지 않아요. 불러온 편집본만 내 계정에 비공개로 저장돼요.</p>
    </>
  )
}
