import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../../../components/Icon'
import { Modal } from '../../../../components/Modal'
import { documentPath } from '../../../../lib/documents'
import { errorMessageOf } from '../../../../lib/documentSync'
import { useRepository } from '../../../../lib/useRepository'
import { RULE_SUGGESTIONS, serializeLog } from '../model'
import { parseRoll20Log, type ParseResult } from '../parse'

/** 편집본 크기 한도. 이보다 크면 자동 저장이 느려지고 무료 DB 용량을 많이 써서 막는다 */
const MAX_CONTENT_BYTES = 8 * 1024 * 1024

function Summary({ result, fileName }: { result: ParseResult; fileName?: string }) {
  const { stats } = result
  const n = (v: number) => v.toLocaleString('ko-KR')
  return (
    <div className="import-summary callout good-callout" role="status">
      <Icon name="check" />
      <div>
        <b>{fileName ?? '붙여 넣은 로그'}</b>
        <span>
          메시지 {n(stats.messages)}개 · 화자 {n(stats.speakers)}명 · 귓속말 {n(stats.whispers)}개 · 숨긴 메시지 {n(stats.hidden)}개 ·{' '}
          {stats.sheetCss ? '시트 판정 디자인 찾음' : '시트 판정 디자인 없음 (기본 모양)'}
        </span>
        {stats.extension && (
          <span className="ext-line">
            <Icon name="check" /> 확장 프로그램 사용 감지 — 메시지와 판정 표 꾸밈을 그대로 반영해요.
          </span>
        )}
        {stats.restoredImages > 0 && (
          <span className="ext-line">
            <Icon name="check" /> PC 폴더 경로로 바뀐 저널 · 이미지 {n(stats.restoredImages)}개의 원래 주소를 파일에서 찾아 되살렸어요.
          </span>
        )}
        {stats.brokenAvatars > 0 && (
          <span className="warn-line">
            <Icon name="alert" /> 저널 {n(stats.brokenAvatars)}개가 PC 폴더 경로예요. 불러온 뒤 캐릭터 설정에서 주소를 넣을 수 있어요.
          </span>
        )}
        {stats.brokenImages > 0 && (
          <span className="warn-line">
            <Icon name="alert" /> 메시지 속 이미지 {n(stats.brokenImages)}개는 원래 주소를 찾지 못해 PC 폴더 경로로 남아요. 내보낸 파일에서 보이지 않을 수 있어요.
          </span>
        )}
      </div>
    </div>
  )
}

/** 새 Roll20 로그 불러오기: HTML 파일 올리기(왼쪽) · 채팅 아카이브 붙여넣기(오른쪽)를 한 화면에 */
export function ImportLogDialog({ onClose }: { onClose(): void }) {
  const repo = useRepository()
  const navigate = useNavigate()
  const [reading, setReading] = useState(false)
  const [result, setResult] = useState<ParseResult | null>(null)
  const [fileName, setFileName] = useState<string | undefined>()
  const [title, setTitle] = useState('')
  const [rule, setRule] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function read(html: string, name?: string) {
    setError(null)
    setResult(null)
    setReading(true)
    // 큰 로그는 읽는 데 시간이 걸린다 — '읽는 중' 표시가 먼저 그려지도록 다음 틱에 읽는다
    setTimeout(() => {
      try {
        const parsed = parseRoll20Log(html, name)
        setResult(parsed)
        setFileName(name)
        setTitle(parsed.title ?? '')
        setRule(parsed.content.rule)
      } catch (err) {
        setError(errorMessageOf(err))
      } finally {
        setReading(false)
      }
    }, 0)
  }

  async function readFile(file: File | undefined) {
    if (!file) return
    if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') {
      setError('HTML 파일(.html)만 올릴 수 있어요.')
      return
    }
    read(await file.text(), file.name)
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setDragging(false)
    void readFile(event.dataTransfer.files[0])
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const html = event.clipboardData.getData('text/html')
    const text = event.clipboardData.getData('text/plain')
    event.preventDefault()
    // 페이지에서 복사하면 text/html, 페이지 소스를 복사하면 글자(text/plain)로 HTML 이 들어온다
    const source = html || (/<div[^>]+class="[^"]*message/.test(text) ? text : '')
    if (!source) {
      setError('채팅 내용을 찾지 못했어요. 채팅 아카이브 페이지에서 Ctrl+A 로 전체 선택한 뒤 복사해 주세요.')
      return
    }
    read(source)
  }

  async function create() {
    if (!result) return
    const content = serializeLog({ ...result.content, rule: rule.trim() })
    if (JSON.stringify(content).length > MAX_CONTENT_BYTES) {
      setError('로그가 너무 커서 저장할 수 없어요. 채팅 아카이브를 기간별로 나눠서 불러와 주세요.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const doc = await repo.create({ type: 'log', title: title.trim() || 'Roll20 로그', content })
      navigate(documentPath(doc.type, doc.id))
    } catch (err) {
      setError(errorMessageOf(err))
      setSaving(false)
    }
  }

  return (
    <Modal title="Roll20 로그 불러오기" eyebrow="LOG ARCHIVE / ROLL20" onClose={onClose} wide className="import-modal">
      {/* 두 가지 불러오기를 한 화면에 (2026-11-29): 왼쪽 HTML 파일 · 오른쪽 붙여넣기 (좁은 화면은 위아래) */}
      <div className="import-ways">
        <section className="import-way" aria-labelledby="import-way-file">
          <h3 id="import-way-file" className="import-way-title">
            <Icon name="upload" /> HTML 파일로 불러오기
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
              ref={fileRef}
              type="file"
              accept=".html,.htm,text/html"
              className="sr-only"
              aria-label="채팅 로그 HTML 파일"
              onChange={(e) => void readFile(e.target.files?.[0])}
            />
          </label>
          <ol className="import-steps">
            <li>
              Roll20 채팅 아카이브(<b>Chat Archive</b>)를 엽니다.
            </li>
            <li>
              <b>Ctrl+S</b>를 누르고 파일 형식을 <b>'웹페이지, 전체'</b>로 저장합니다.
            </li>
            <li>저장한 .html 파일을 위 상자에 끌어다 놓거나 눌러서 고릅니다.</li>
          </ol>
          <p className="field-help">
            'HTML만'으로 저장하면 메시지가 담기지 않아 불러올 수 없어요. '웹페이지, 전체'로 저장하면 저널 · 이미지 주소가 PC 폴더 경로로 바뀌지만, 불러올 때 파일 안에 남아 있는 원래 주소로 되살려요.
          </p>
        </section>

        <section className="import-way" aria-labelledby="import-way-paste">
          <h3 id="import-way-paste" className="import-way-title">
            <Icon name="paste" /> 붙여넣기로 불러오기
          </h3>
          <textarea className="pastezone" aria-label="채팅 로그 붙여넣기" placeholder="여기를 누르고 Ctrl+V" value="" onChange={() => {}} onPaste={onPaste} />
          <ol className="import-steps">
            <li>
              Roll20 채팅 아카이브를 열고 <b>Show on One Page</b>를 누릅니다.
            </li>
            <li>
              페이지에서 <b>Ctrl+A</b>로 전체 선택한 뒤 <b>Ctrl+C</b>로 복사합니다.
            </li>
            <li>
              위 상자를 누르고 <b>Ctrl+V</b>로 붙여 넣습니다.
            </li>
          </ol>
          <p className="field-help">
            확장 프로그램으로 채팅을 꾸몄다면 그 꾸밈도 함께 반영돼요. 확장 프로그램을 쓰지 않은 페이지를 붙여 넣으면 시트 판정 디자인이 오지 않아 판정 표가 기본 모양으로 보여요.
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
      {result && <Summary result={result} fileName={fileName} />}

      {result && (
        <>
          <label className="field-label import-name" htmlFor="import-title">
            로그 이름
          </label>
          <input id="import-title" className="field-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          <label className="field-label import-name" htmlFor="import-rule">
            룰
          </label>
          <input
            id="import-rule"
            className="field-input"
            value={rule}
            maxLength={60}
            list="rule-suggestions"
            placeholder="예: 크툴루의 부름 (비우면 '기타')"
            onChange={(e) => setRule(e.target.value)}
          />
          <datalist id="rule-suggestions">
            {RULE_SUGGESTIONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          <p className="field-help">{result.content.rule ? `시트 판정 양식으로 '${result.content.rule}'을(를) 찾았어요. 바꿀 수 있어요.` : '룰을 알아내지 못했어요. 직접 입력하거나 비워 두세요.'}</p>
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
    </Modal>
  )
}
