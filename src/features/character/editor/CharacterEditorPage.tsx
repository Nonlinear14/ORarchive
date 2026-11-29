import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { DeletedRecovery } from '../../../components/document/DeletedRecovery'
import { RestoredNotice } from '../../../components/document/ManualSave'
import { SyncNotices } from '../../../components/document/SyncNotices'
import { useManualSave, usePendingDraft } from '../../../components/document/useManualSave'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { SaveStatusChip } from '../../../components/SaveStatusChip'
import { Toast } from '../../../components/Toast'
import { useAuth } from '../../../lib/auth/context'
import { documentPath, type DocumentDraft, type DocumentRecord } from '../../../lib/documents'
import type { SaveStatus } from '../../../lib/documentSync'
import { formatRelativeTime } from '../../../lib/format'
import { useDocument } from '../../../lib/useDocument'
import { useRepository } from '../../../lib/useRepository'
import { useToast } from '../../../lib/useToast'
import { NotFoundPage } from '../../../pages/NotFoundPage'
import { characterContent, characterTitle, fieldValue, newCharacterContent, resolveCharacter, themeColor, type CharacterView } from '../model'
import '../character.css'
import { ProfileTab } from './ProfileTab'
import { ScenarioTab } from './ScenarioTab'

type Tab = 'profile' | 'sheet' | 'scenario'
const TABS: [Tab, string][] = [
  ['profile', '인적사항'],
  ['sheet', '캐릭터 시트'],
  ['scenario', '시나리오 기록'],
]

interface EditorProps {
  doc: DocumentRecord
  draft: DocumentDraft
  status: SaveStatus
  isNew: boolean
  dirty: boolean
  edit(patch: Partial<DocumentDraft>): void
  save(): Promise<boolean>
  children?: ReactNode
}

/** 캐릭터 화면 (4-1): 인적사항 · 캐릭터 시트(룰 등록 전 안내) · 시나리오 기록. 수동 저장 */
function CharacterEditor({ doc, draft, status, isNew, dirty, edit, save, children }: EditorProps) {
  const view = useMemo(() => resolveCharacter(draft.content, draft.title), [draft.content, draft.title])
  const [tab, setTab] = useState<Tab>('profile')
  const { toast, show } = useToast()
  const [busy, setBusy] = useState(false)
  const update = (next: Partial<Pick<CharacterView, 'profile' | 'scenarios'>>) => {
    const merged = { ...view, ...next }
    edit({ content: characterContent(draft.content, merged), title: characterTitle(merged.profile) })
  }
  const runSave = async () => {
    if (busy) return
    setBusy(true)
    const ok = await save().catch(() => false)
    setBusy(false)
    if (ok) show('저장했어요.')
    // 저장된 문서의 저장 실패 · 충돌은 머리 아래 안내(SyncNotices)가 알린다
    else if (isNew) show('저장하지 못했어요. 고친 내용은 이 화면에 그대로 있어요.', 'error')
  }
  const name = fieldValue(view.profile, 'name').trim()

  return (
    <article className="char-editor">
      <div className="char-head">
        <div>
          <div className="eyebrow">CHARACTER ARCHIVE / {isNew ? 'NEW' : 'CHARACTER'}</div>
          <h1>
            <span className="char-dot" style={{ background: themeColor(view.profile) }} aria-hidden="true" />
            {name || <span className="char-muted">이름 없는 캐릭터</span>}
          </h1>
          <div className="char-head-meta">
            {isNew
              ? '아직 저장 전 · 저장하면 캐릭터 목록에 생겨요'
              : `시나리오 ${view.scenarios.length} · 룰 ${view.rules.length} · ${formatRelativeTime(doc.updated_at)} 서버에 저장`}
          </div>
        </div>
        <div className="char-head-actions">
          {isNew ? dirty && <SaveStatusChip status="unsaved" /> : <SaveStatusChip status={status} />}
          <Link to="/characters" className="btn">
            캐릭터 목록
          </Link>
          <button type="button" className="btn primary" disabled={busy || (!dirty && !isNew)} onClick={() => void runSave()} title="저장 (Ctrl+S)">
            <Icon name="cloud" /> {busy ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
      {children}
      {/* 휴대폰(750px 이하)에서만 보인다 — 칸 끌어 옮기기는 PC 에서만 (2026-11-29) */}
      <div className="callout cp-mobile-note" role="note">
        <Icon name="alert" />
        <span>PC 편집을 권장합니다.</span>
      </div>
      {view.legacy && view.legacyText && (
        <div className="callout legacy-note" role="note">
          <Icon name="alert" />
          <div>
            예전에 만든 캐릭터 문서예요. 아래 글은 지우지 않고 그대로 보관돼요.
            <pre>{view.legacyText}</pre>
          </div>
        </div>
      )}
      <div className="char-tabs" role="tablist" aria-label="캐릭터 화면">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`char-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`char-panel-${key}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`char-panel-${tab}`} aria-labelledby={`char-tab-${tab}`}>
        {tab === 'profile' && <ProfileTab profile={view.profile} onChange={(profile) => update({ profile })} />}
        {tab === 'sheet' && (
          <div className="cp-sheet-empty">
            <strong>아직 보유한 룰이 없어요. 룰을 등록해 주세요.</strong>
            <span>룰마다 캐릭터 시트를 만들고 버전별로 기록할 수 있어요.</span>
            <button type="button" className="btn" disabled title="룰 등록은 다음 단계에서 열려요">
              <Icon name="plus" /> 룰 등록 (준비 중)
            </button>
          </div>
        )}
        {tab === 'scenario' && <ScenarioTab scenarios={view.scenarios} rules={view.rules} onChange={(scenarios) => update({ scenarios })} />}
      </div>
      <Toast toast={toast} />
    </article>
  )
}

function CharacterStudio({ docId }: { docId: string }) {
  const {
    phase,
    doc,
    draft,
    status,
    dirty,
    conflict,
    errorMessage,
    offlineCopy,
    recoverSource,
    edit,
    saveNow,
    discardChanges,
    resolveConflict,
    restoreAsNew,
    discardDeleted,
  } = useDocument(docId, { manual: true })
  const location = useLocation()
  usePendingDraft(phase === 'ready' ? draft : null, edit)
  const [restored, setRestored] = useState<boolean | null>(null)
  if (restored === null && phase === 'ready') setRestored((location.state as { pendingDraft?: unknown } | null)?.pendingDraft ? false : dirty)
  const manualSave = useManualSave({ dirty, isNew: false, save: saveNow, discard: discardChanges, noun: '캐릭터' })

  if (phase === 'loading') return <LoadingState label="캐릭터를 불러오는 중…" />
  if (phase === 'notfound') return <NotFoundPage />
  if (phase === 'deleted')
    return draft ? (
      <DeletedRecovery
        doc={doc}
        draft={draft}
        source={recoverSource ?? 'pending'}
        bodyText={draft.title}
        restorePath={(id) => documentPath('character', id)}
        onRestore={restoreAsNew}
        onDiscard={discardDeleted}
      />
    ) : (
      <NotFoundPage />
    )
  if (phase === 'error' || !doc || !draft)
    return (
      <div className="callout danger" role="alert">
        <Icon name="alert" />
        <span>캐릭터를 불러오지 못했어요. 네트워크 연결을 확인한 뒤 새로고침해 주세요. {errorMessage}</span>
      </div>
    )
  if (doc.type !== 'character')
    return (
      <div className="callout" role="note">
        <Icon name="alert" />
        <span>캐릭터가 아닌 문서예요.</span>
      </div>
    )
  return (
    <CharacterEditor doc={doc} draft={draft} status={status} isNew={false} dirty={dirty} edit={edit} save={saveNow}>
      <SyncNotices
        conflict={conflict}
        status={status}
        errorMessage={errorMessage}
        offlineCopy={offlineCopy}
        onResolve={(c) => void resolveConflict(c)}
        manual
      />
      {restored && dirty && (
        <RestoredNotice
          onSave={() => void saveNow()}
          onDiscard={() => {
            discardChanges()
            setRestored(false)
          }}
        />
      )}
      {manualSave.dialog}
    </CharacterEditor>
  )
}

/**
 * /characters/new — 빈 캐릭터. 저장을 누를 때 문서를 만든다 (아무것도 하지 않고 나가면 남지 않는다).
 * 만들어지면 그 캐릭터 화면으로 넘어가며, 만드는 동안 더 고친 내용은 넘겨받아 '저장하지 않음' 으로 이어 간다.
 */
function NewCharacter() {
  const repo = useRepository()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [draft, setDraft] = useState<DocumentDraft>(() => ({
    title: characterTitle(resolveCharacter(newCharacterContent(), '').profile),
    content: newCharacterContent(),
  }))
  const [touched, setTouched] = useState(false)
  const latest = useRef(draft)
  const now = useMemo(() => new Date().toISOString(), [])
  const doc: DocumentRecord = useMemo(
    () =>
      ({
        id: 'new',
        owner_id: user?.id ?? '',
        project_id: null,
        type: 'character',
        title: draft.title,
        content: draft.content,
        visibility: 'private',
        version: 0,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      }) as DocumentRecord,
    [user?.id, draft, now],
  )
  const edit = useCallback((patch: Partial<DocumentDraft>) => {
    latest.current = { ...latest.current, ...patch }
    setDraft(latest.current)
    setTouched(true)
  }, [])
  const create = async (open: boolean) => {
    const sent = latest.current
    const created = await repo.create({ type: 'character', title: sent.title, content: sent.content })
    setTouched(false)
    manualSave.allowNext()
    if (open)
      navigate(documentPath('character', created.id), { replace: true, state: latest.current !== sent ? { pendingDraft: latest.current } : null })
    return true
  }
  const manualSave = useManualSave({
    dirty: touched,
    isNew: true,
    save: () => create(true),
    saveBeforeLeave: () => create(false),
    discard: () => setTouched(false),
    noun: '캐릭터',
  })

  return (
    <CharacterEditor doc={doc} draft={draft} status="saved" isNew dirty={touched} edit={edit} save={() => create(true)}>
      {manualSave.dialog}
    </CharacterEditor>
  )
}

/** /characters/:id — 캐릭터 화면 */
export default function CharacterEditorPage() {
  const { id = '' } = useParams()
  return id === 'new' ? <NewCharacter /> : <CharacterStudio key={id} docId={id} />
}
