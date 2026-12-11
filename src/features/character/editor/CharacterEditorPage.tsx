import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { DeletedRecovery } from '../../../components/document/DeletedRecovery'
import { SyncNotices } from '../../../components/document/SyncNotices'
import { useManualSave, usePendingDraft } from '../../../components/document/useManualSave'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { Modal } from '../../../components/Modal'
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
import {
  characterContent,
  characterTitle,
  DELETE_CHARACTER_TEXT,
  fieldValue,
  newCharacterContent,
  resolveCharacter,
  ruleChipColors,
  ruleKeyOf,
  setFieldValue,
  themeColor,
  applyGrowth,
  currentVersion,
  type CharacterView,
  type GrowthItem,
  type ScenarioRecord,
} from '../model'
import '../character.css'
import { ProfileTab } from './ProfileTab'
import { ProfileView } from './ProfileView'
import { ProfileShareBar } from './ProfileShareDialog'
import { useCanCreateSheet } from '../../sheet/sheetPolicy'
import { nameStyle } from './profileLayout'
import { ScenarioTab } from './ScenarioTab'
import { SheetTab } from './SheetTab'
import { useGrowthTargets } from './useGrowthTargets'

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
  /** 편집 화면 (아니면 저장된 내용을 보여 주는 보기 화면, 2026-11-29) */
  editing: boolean
  edit(patch: Partial<DocumentDraft>): void
  save(): Promise<boolean>
  onStartEdit(): void
  /** 편집 취소: 고친 내용을 버리고 보기 화면으로 (새 캐릭터는 목록으로) */
  onCancel(): void
  onDelete?(): Promise<void>
  children?: ReactNode
}

/** 캐릭터 화면: 보기(캐릭터 삭제 · 편집) ↔ 편집(취소 · 저장). 인적사항 · 캐릭터 시트(룰별, 4-2) · 시나리오 기록 */
function CharacterEditor({ doc, draft, status, isNew, dirty, editing, edit, save, onStartEdit, onCancel, onDelete, children }: EditorProps) {
  const view = useMemo(() => resolveCharacter(draft.content, draft.title), [draft.content, draft.title])
  const [tab, setTab] = useState<Tab>('profile')
  const { toast, show } = useToast()
  const [busy, setBusy] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // 시트는 시트를 고칠 때만 저장 값에 쓴다 (저장된 값은 사용자가 고칠 때만 바꾼다)
  const update = (next: Partial<Pick<CharacterView, 'profile' | 'scenarios' | 'sheets'>>) => {
    const merged = { ...view, ...next }
    edit({ content: characterContent(draft.content, { ...merged, sheets: next.sheets }), title: characterTitle(merged.profile) })
  }
  const growthSheets = useGrowthTargets(view.sheets)
  // 새로 만들기 잠금 (2026-12-07, 0008): 관리자가 아니면 시트 추가 · 버전 복사 · 성장 반영(새 버전)을 숨긴다
  const { canCreate } = useCanCreateSheet()
  // 시트 닫기 (2026-12-11, 0009): 닫혀 있으면 시트가 있는(있던) 캐릭터에만 시트 탭을 둔다
  // (편집 중 마지막 시트를 지워도 저장 전까지는 탭이 남아 취소로 되돌릴 수 있게 저장된 내용도 본다)
  const savedHasSheets = useMemo(() => !isNew && resolveCharacter(doc.content, doc.title).sheets.length > 0, [isNew, doc.content, doc.title])
  const showSheetTab = canCreate || view.sheets.length > 0 || savedHasSheets
  const tabs = TABS.filter(([key]) => key !== 'sheet' || showSheetTab)
  const shownTab: Tab = tab === 'sheet' && !showSheetTab ? 'profile' : tab
  // 성장 반영 (4-3): 지금 버전을 복사해 값을 더한 새 버전 + 기록에 무엇을 얼마나 반영했는지
  const applyScenarioGrowth = (record: ScenarioRecord, sheetId: string, items: GrowthItem[]) => {
    const g = growthSheets.find((x) => x.sheetId === sheetId)
    const targets = g?.targets ?? []
    const sheet = view.sheets.find((x) => x.id === sheetId)
    const values = sheet ? currentVersion(sheet).values : {}
    const name = record.title || '시나리오 반영'
    const res = applyGrowth(
      view.sheets,
      sheetId,
      name,
      items.map((i) => ({ key: i.key, delta: i.delta, initial: g?.baseOf ? g.baseOf(values, i.key) : (targets.find((t) => t.key === i.key)?.initial ?? '') })),
    )
    if (!res) return
    const next: ScenarioRecord = {
      ...record,
      applied: [...(record.applied ?? []), { sheetId, versionId: res.versionId, name, items, at: new Date().toISOString() }],
    }
    const exists = view.scenarios.some((x) => x.id === record.id)
    update({ sheets: res.sheets, scenarios: exists ? view.scenarios.map((x) => (x.id === record.id ? next : x)) : [next, ...view.scenarios] })
    show(`‘${name}’ 버전을 만들었어요. 저장하면 남아요.`)
  }
  // 시나리오 기록의 룰 칩 색: 이 캐릭터 팔레트를 룰마다 돌아가며 (2026-12-11 — 목록과 같은 규칙)
  const chipColors = useMemo(() => ruleChipColors(view), [view])
  const ruleColor = (name: string) => chipColors[ruleKeyOf(name)] ?? view.profile.palette[0] ?? themeColor(view.profile)
  const runSave = async () => {
    if (busy) return
    setBusy(true)
    const ok = await save().catch(() => false)
    setBusy(false)
    if (ok) {
      show('저장했어요.')
    }
    // 저장된 문서의 저장 실패 · 충돌은 머리 아래 안내(SyncNotices)가 알린다
    else if (isNew) show('저장하지 못했어요. 고친 내용은 이 화면에 그대로 있어요.', 'error')
  }
  const name = fieldValue(view.profile, 'name')

  return (
    <article className={`char-editor${editing ? ' is-editing' : ''}`}>
      <div className="char-head">
        <div className="char-head-main">
          <div className="eyebrow">CHARACTER ARCHIVE / {isNew ? 'NEW' : 'CHARACTER'}</div>
          {/* 큰 이름 색 = 고른 색 2 (2026-12-11) */}
          <h1 className={nameStyle(view.profile) ? 'char-name-colored' : undefined} style={nameStyle(view.profile)}>
            <span className="char-dot" style={{ background: themeColor(view.profile) }} aria-hidden="true" />
            {/* 이름 칸 = 경로 표시 아래의 큰 이름 (편집 화면에서 그 자리에서 고친다, 2026-11-29) */}
            {editing ? (
              <input
                className="char-name-input"
                value={name}
                placeholder="이름"
                aria-label="이름"
                onChange={(e) => update({ profile: setFieldValue(view.profile, 'name', e.target.value) })}
              />
            ) : (
              name.trim() || <span className="char-muted">이름 없는 캐릭터</span>
            )}
          </h1>
          <div className="char-head-meta">
            {isNew
              ? '아직 저장 전 · 저장하면 캐릭터 목록에 생겨요'
              : `시나리오 ${view.scenarios.length} · 룰 ${view.rules.length} · ${formatRelativeTime(doc.updated_at)} 서버에 저장`}
          </div>
        </div>
        <div className="char-head-actions">
          {editing ? (
            <>
              {isNew ? dirty && <SaveStatusChip status="unsaved" /> : <SaveStatusChip status={status} />}
              <button type="button" className="btn" disabled={busy} onClick={() => (dirty ? setConfirmCancel(true) : onCancel())}>
                취소
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={busy || (!dirty && !isNew)}
                onClick={() => void runSave()}
                title="저장 (Ctrl+S)"
              >
                <Icon name="cloud" /> {busy ? '저장 중…' : '저장'}
              </button>
            </>
          ) : (
            <>
              {onDelete && (
                <button type="button" className="btn danger" onClick={() => setDeleting(true)}>
                  <Icon name="trash" /> 캐릭터 삭제
                </button>
              )}
              <button type="button" className="btn primary" onClick={onStartEdit}>
                <Icon name="edit" /> 편집
              </button>
            </>
          )}
        </div>
      </div>
      {children}
      {editing && (
        // 휴대폰(750px 이하)에서만 보인다 — 칸 끌어 옮기기는 PC 에서만 (2026-11-29)
        <div className="callout cp-mobile-note" role="note">
          <Icon name="alert" />
          <span>PC 편집을 권장합니다.</span>
        </div>
      )}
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
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`char-tab-${key}`}
            aria-selected={shownTab === key}
            aria-controls={`char-panel-${key}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`char-panel-${shownTab}`} aria-labelledby={`char-tab-${shownTab}`}>
        {shownTab === 'profile' &&
          (editing ? (
            <ProfileTab profile={view.profile} onChange={(profile) => update({ profile })} />
          ) : (
            <>
              {/* 인적사항 공유 (2026-12-11, 0010): 저장한 캐릭터의 보기 화면에서만 */}
              {!isNew && <ProfileShareBar documentId={doc.id} name={name.trim() || '이름 없는 캐릭터'} onToast={show} />}
              <ProfileView profile={view.profile} />
            </>
          ))}
        {shownTab === 'sheet' && (
          <SheetTab
            sheets={view.sheets}
            profile={view.profile}
            editing={editing}
            canCreate={canCreate}
            onChange={(sheets) => update({ sheets })}
            onToast={show}
          />
        )}
        {shownTab === 'scenario' && (
          <ScenarioTab
            scenarios={view.scenarios}
            ruleColor={ruleColor}
            readOnly={!editing}
            onChange={(scenarios) => update({ scenarios })}
            sheets={growthSheets}
            onApply={canCreate ? applyScenarioGrowth : undefined}
          />
        )}
      </div>
      {confirmCancel && (
        <Modal title="고친 내용을 버릴까요?" eyebrow="편집 취소" onClose={() => setConfirmCancel(false)}>
          <p>{isNew ? '아직 저장하지 않은 새 캐릭터예요. 버리면 남지 않아요.' : '저장하지 않은 변경을 버리고 마지막으로 저장한 상태로 돌아가요.'}</p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setConfirmCancel(false)}>
              계속 편집
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                setConfirmCancel(false)
                onCancel()
              }}
            >
              버리기
            </button>
          </div>
        </Modal>
      )}
      {deleting && onDelete && (
        <ConfirmDialog
          title="캐릭터를 삭제할까요?"
          message={
            <>
              <b>{name.trim() || '이름 없는 캐릭터'}</b>의 인적사항 · 캐릭터 시트 · 시나리오 기록이 모두 지워져요. 모든 기기에서 사라져요.
            </>
          }
          confirmLabel="삭제"
          requireText={DELETE_CHARACTER_TEXT}
          danger
          onClose={() => setDeleting(false)}
          onConfirm={onDelete}
        />
      )}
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
  const navigate = useNavigate()
  const repo = useRepository()
  const handedOver = !!(location.state as { pendingDraft?: unknown } | null)?.pendingDraft
  usePendingDraft(phase === 'ready' ? draft : null, edit)
  const [editing, setEditing] = useState(false)
  // 열 때 저장하지 않은 변경이 이 기기에 남아 있으면 "계속 편집할까요?" 를 묻는다 (null = 아직 모름)
  const [askRestore, setAskRestore] = useState<boolean | null>(null)
  if (askRestore === null && phase === 'ready') {
    // 새 캐릭터를 저장하는 동안 더 고친 내용을 넘겨받았으면 묻지 않고 편집을 이어 간다
    setAskRestore(handedOver ? false : dirty)
    if (handedOver) setEditing(true)
  }
  const manualSave = useManualSave({ dirty, isNew: false, save: saveNow, discard: discardChanges, noun: '캐릭터' })
  // 저장하면 보기 화면으로 (2026-11-29)
  const save = async () => {
    const ok = await saveNow()
    if (ok) setEditing(false)
    return ok
  }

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
    <CharacterEditor
      doc={doc}
      draft={draft}
      status={status}
      isNew={false}
      dirty={dirty}
      editing={editing}
      edit={edit}
      save={save}
      onStartEdit={() => setEditing(true)}
      onCancel={() => {
        discardChanges()
        setEditing(false)
      }}
      onDelete={async () => {
        await repo.softDelete(doc.id)
        if (dirty) discardChanges()
        manualSave.allowNext()
        navigate('/characters', { replace: true })
      }}
    >
      <SyncNotices
        conflict={conflict}
        status={status}
        errorMessage={errorMessage}
        offlineCopy={offlineCopy}
        onResolve={(c) => void resolveConflict(c)}
        manual
      />
      {askRestore && dirty && (
        <Modal title="저장하지 않은 변경이 남아있어요. 계속 편집할까요?" eyebrow="저장하지 않은 변경" onClose={() => setAskRestore(false)}>
          <p>지난번에 이 기기에서 고치고 저장하지 않은 내용이 있어요. 편집을 버리면 마지막으로 저장한 인적사항으로 돌아가요.</p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                discardChanges()
                setAskRestore(false)
                setEditing(false)
              }}
            >
              편집 버리기
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setAskRestore(false)
                setEditing(true)
              }}
            >
              계속 편집
            </button>
          </div>
        </Modal>
      )}
      {manualSave.dialog}
    </CharacterEditor>
  )
}

/**
 * /characters/new — 빈 캐릭터(바로 편집 화면). 저장을 누를 때 문서를 만든다 (아무것도 하지 않고 나가면 남지 않는다).
 * 만들어지면 그 캐릭터의 보기 화면으로 넘어가며, 만드는 동안 더 고친 내용은 넘겨받아 편집을 이어 간다.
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
    <CharacterEditor
      doc={doc}
      draft={draft}
      status="saved"
      isNew
      dirty={touched}
      editing
      edit={edit}
      save={() => create(true)}
      onStartEdit={() => {}}
      onCancel={() => {
        setTouched(false)
        manualSave.allowNext()
        navigate('/characters')
      }}
    >
      {manualSave.dialog}
    </CharacterEditor>
  )
}

/** /characters/:id — 캐릭터 화면 */
export default function CharacterEditorPage() {
  const { id = '' } = useParams()
  return id === 'new' ? <NewCharacter /> : <CharacterStudio key={id} docId={id} />
}
