import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { Toast } from '../../../components/Toast'
import { copyText } from '../../../lib/clipboard'
import { useToast } from '../../../lib/useToast'
import { buildCcfolia, readCopyDefs } from '../../sheet/ccfolia'
import type { RuleTable } from '../../sheet/formula'
import { RuleRegisterDialog } from '../../sheet/RuleRegisterDialog'
import { toneFor, useRuleFiles, type RuleFileFull, type RuleFileMeta } from '../../sheet/ruleStore'
import { SheetFrame } from '../../sheet/SheetFrame'
import { analyzeTemplate, computeSheet, type SheetValues } from '../../sheet/sheetSpec'
import '../../sheet/sheet.css'
import {
  addSheet,
  copyVersion,
  DELETE_SHEET_TEXT,
  fieldValue,
  removeSheet,
  removeVersion,
  renameVersion,
  setCurrentVersion,
  setSheetValues,
  sheetColors,
  themeColor,
  type CharacterProfile,
  type CharacterSheet,
  type SheetVersion,
} from '../model'

const RULES_PATH = '/settings/rules'

/**
 * 캐릭터 시트 탭 (4-2, 2026-11-29): 룰마다 시트 하나 (작은 룰 탭), 편집 화면에서 "+ 룰 추가".
 * 보기 · 편집 · 수동 저장은 캐릭터 화면과 같다. 룰 파일이 계정에서 지워졌으면 값은 그대로 두고 안내만.
 * 4-3 (2026-11-30): 버전(고르기 · 복사 · 이름 · 지우기), 시트 지우기(`delete sheet`), 코코포리아 복사(룰 파일 copy).
 * 보기 화면에서 다른 버전을 고르면 열어 보기만 한다 (저장 값 current 는 편집 화면에서 고를 때만 바뀜).
 */
export function SheetTab({
  sheets,
  profile,
  editing,
  onChange,
}: {
  sheets: CharacterSheet[]
  profile: CharacterProfile
  editing: boolean
  onChange(sheets: CharacterSheet[]): void
}) {
  const ruleFiles = useRuleFiles()
  const [picked, setPicked] = useState<string | null>(null)
  const [registering, setRegistering] = useState(false)
  const [removing, setRemoving] = useState(false)
  // 보기 화면에서 열어 본 버전 (저장하지 않음)
  const [viewing, setViewing] = useState<Record<string, string>>({})
  const { toast, show } = useToast()
  const selected = sheets.find((s) => s.id === picked) ?? sheets[0]

  const add = (rule: RuleFileMeta) => {
    const next = addSheet(sheets, rule.key, rule.name)
    onChange(next)
    setPicked(next.find((s) => s.ruleKey === rule.key)?.id ?? null)
  }

  if (sheets.length === 0) {
    if (ruleFiles.status === 'loading') return <LoadingState label="룰 목록을 불러오는 중…" />
    const none = ruleFiles.rules.length === 0
    return (
      <div className="cp-sheet-empty">
        {none ? (
          <>
            <strong>아직 보유한 룰이 없어요. 룰을 등록해 주세요.</strong>
            <span>운영자에게 받은 룰 파일(.zip)을 등록하면 룰마다 캐릭터 시트를 만들 수 있어요.</span>
            <button type="button" className="btn" onClick={() => setRegistering(true)}>
              <Icon name="plus" /> 룰 등록
            </button>
          </>
        ) : editing ? (
          <>
            <strong>이 캐릭터에 시트를 만들 룰을 골라 주세요.</strong>
            <AddRule rules={ruleFiles.rules} sheets={sheets} onAdd={add} onRegister={() => setRegistering(true)} />
          </>
        ) : (
          <>
            <strong>아직 만든 캐릭터 시트가 없어요.</strong>
            <span>편집을 눌러 룰을 추가해 주세요.</span>
          </>
        )}
        {registering && <RuleRegisterDialog onClose={() => setRegistering(false)} onDone={(rule) => editing && add(rule)} />}
      </div>
    )
  }

  return (
    <div className="sheet-tab">
      <div className="sheet-bar">
        <div className="sheet-rules" role="tablist" aria-label="룰 시트">
          {sheets.map((s) => {
            const meta = ruleFiles.rules.find((r) => r.key === s.ruleKey)
            const name = meta?.name ?? s.rule
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={s.id === selected.id}
                className={`sheet-rule-tab${s.id === selected.id ? ' is-on' : ''}`}
                onClick={() => setPicked(s.id)}
              >
                <span className={`tone-dot rule-tone-${meta?.color ?? toneFor(name, ruleFiles.rules)}`} aria-hidden="true" />
                {name}
              </button>
            )
          })}
        </div>
        <div className="sheet-bar-actions">
          {editing && <AddRule rules={ruleFiles.rules} sheets={sheets} onAdd={add} onRegister={() => setRegistering(true)} compact />}
          {editing && (
            <button type="button" className="btn small danger" onClick={() => setRemoving(true)}>
              <Icon name="trash" /> 시트 지우기
            </button>
          )}
          <Link className="text-link" to={RULES_PATH}>
            내 룰 관리
          </Link>
        </div>
      </div>
      <SheetBody
        key={selected.id}
        sheet={selected}
        version={shownVersion(selected, editing ? undefined : viewing[selected.id])}
        colors={sheetColors(profile)}
        who={{ name: fieldValue(profile, 'name').trim() || '이름 없는 캐릭터', color: themeColor(profile) }}
        editing={editing}
        status={ruleFiles.status}
        meta={ruleFiles.rules.find((r) => r.key === selected.ruleKey)}
        getFull={ruleFiles.getFull}
        onRegister={() => setRegistering(true)}
        onValues={(values) => onChange(setSheetValues(sheets, selected.id, values))}
        onPickVersion={(id) => (editing ? onChange(setCurrentVersion(sheets, selected.id, id)) : setViewing((v) => ({ ...v, [selected.id]: id })))}
        onCopyVersion={(id) => {
          onChange(copyVersion(sheets, selected.id, id))
          show('버전을 복사했어요. 저장하면 남아요.')
        }}
        onRenameVersion={(id, name) => onChange(renameVersion(sheets, selected.id, id, name))}
        onRemoveVersion={(id) => onChange(removeVersion(sheets, selected.id, id))}
        onToast={show}
      />
      {registering && <RuleRegisterDialog onClose={() => setRegistering(false)} onDone={(rule) => editing && add(rule)} />}
      {removing && (
        <ConfirmDialog
          title="시트를 지울까요?"
          message={
            <>
              <b>{selected.rule}</b> 시트의 모든 버전({selected.versions.length}개)이 지워져요. 저장을 누르기 전에는 취소로 되돌릴 수 있어요.
            </>
          }
          confirmLabel="시트 지우기"
          requireText={DELETE_SHEET_TEXT}
          danger
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            onChange(removeSheet(sheets, selected.id))
            setPicked(null)
            setRemoving(false)
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  )
}

function shownVersion(sheet: CharacterSheet, viewed?: string): SheetVersion {
  return sheet.versions.find((v) => v.id === (viewed ?? sheet.current)) ?? sheet.versions[0]
}

/** "+ 룰 추가" — 등록한 룰 중 아직 시트가 없는 룰 */
function AddRule({
  rules,
  sheets,
  onAdd,
  onRegister,
  compact = false,
}: {
  rules: RuleFileMeta[]
  sheets: CharacterSheet[]
  onAdd(rule: RuleFileMeta): void
  onRegister(): void
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const left = rules.filter((r) => !sheets.some((s) => s.ruleKey === r.key))
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div className="add-rule" ref={boxRef}>
      <button type="button" className={compact ? 'btn small' : 'btn'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="plus" /> 룰 추가
      </button>
      {open && (
        <div className="add-rule-menu" role="menu">
          {left.length === 0 ? (
            <div className="add-rule-none">등록한 룰을 모두 추가했어요.</div>
          ) : (
            left.map((r) => (
              <button
                key={r.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onAdd(r)
                }}
              >
                <span className={`tone-dot rule-tone-${r.color}`} aria-hidden="true" />
                {r.name}
              </button>
            ))
          )}
          <button
            type="button"
            role="menuitem"
            className="add-rule-register"
            onClick={() => {
              setOpen(false)
              onRegister()
            }}
          >
            새 룰 파일 등록…
          </button>
        </div>
      )}
    </div>
  )
}

type Loaded = { state: 'loading' } | { state: 'missing' } | { state: 'error' } | { state: 'ready'; file: RuleFileFull }

function SheetBody({
  sheet,
  version,
  colors,
  who,
  editing,
  status,
  meta,
  getFull,
  onRegister,
  onValues,
  onPickVersion,
  onCopyVersion,
  onRenameVersion,
  onRemoveVersion,
  onToast,
}: {
  sheet: CharacterSheet
  version: SheetVersion
  colors: string[]
  who: { name: string; color: string }
  editing: boolean
  status: 'loading' | 'ready' | 'error'
  meta: RuleFileMeta | undefined
  getFull(key: string): Promise<RuleFileFull | null>
  onRegister(): void
  onValues(values: SheetValues): void
  onPickVersion(id: string): void
  onCopyVersion(id: string): void
  onRenameVersion(id: string, name: string): void
  onRemoveVersion(id: string): void
  onToast(message: string, tone?: 'error'): void
}) {
  const [loaded, setLoaded] = useState<{ stamp: string; value: Loaded } | null>(null)
  const [removingVersion, setRemovingVersion] = useState(false)
  // 같은 룰이라도 룰 파일을 바꿔 등록하면(updated_at) 다시 받는다
  const stamp = meta ? `${meta.key}@${meta.updated_at}` : ''
  useEffect(() => {
    if (!meta) return
    let alive = true
    getFull(meta.key).then(
      (file) => alive && setLoaded({ stamp, value: file ? { state: 'ready', file } : { state: 'missing' } }),
      () => alive && setLoaded({ stamp, value: { state: 'error' } }),
    )
    return () => {
      alive = false
    }
  }, [meta, stamp, getFull])

  if (status === 'loading') return <LoadingState label="룰 파일을 불러오는 중…" />
  const current: Loaded = !meta
    ? status === 'error'
      ? { state: 'error' }
      : { state: 'missing' }
    : loaded?.stamp === stamp
      ? loaded.value
      : { state: 'loading' }

  if (current.state === 'loading') return <LoadingState label="시트를 그리는 중…" />
  if (current.state === 'error')
    return (
      <div className="callout danger" role="alert">
        <Icon name="alert" />
        <span>룰 파일을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</span>
      </div>
    )
  if (current.state === 'missing')
    return (
      <div className="cp-sheet-empty">
        <strong>‘{sheet.rule}’ 룰 파일이 없어요. 다시 등록하면 보여요.</strong>
        <span>이 캐릭터에 적어 둔 시트 값은 그대로 남아 있어요.</span>
        <button type="button" className="btn" onClick={onRegister}>
          <Icon name="plus" /> 룰 등록
        </button>
      </div>
    )
  const file = current.file
  const tables = (file.manifest.tables ?? {}) as Record<string, RuleTable>
  // 예전에 등록한 룰 파일의 copy 도 다시 읽어 모양을 맞춘다
  const copyDefs = readCopyDefs(file.manifest.copy, [])
  const values = version.values as SheetValues

  // 클릭 안에서 곧바로 복사해야 한다 (await 없이 — clipboard.ts)
  const copyCcfolia = (index: number) => {
    const def = copyDefs[index]
    try {
      const results = computeSheet(analyzeTemplate(file.template), values, tables)
      const payload = buildCcfolia(def, results, who)
      copyText(JSON.stringify(payload)).then(
        () => onToast('복사했어요. 코코포리아 방에서 Ctrl+V(⌘+V)로 붙여 넣으세요.'),
        () => onToast('클립보드에 복사하지 못했어요. 브라우저 권한을 확인해 주세요.', 'error'),
      )
    } catch {
      onToast('코코포리아 말을 만들지 못했어요.', 'error')
    }
  }

  return (
    <>
      <div className="sheet-versions">
        <label className="sheet-version-pick">
          <span>버전</span>
          <select className="field-input" value={version.id} onChange={(e) => onPickVersion(e.target.value)}>
            {sheet.versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name.trim() || '이름 없는 버전'}
              </option>
            ))}
          </select>
        </label>
        {editing && (
          <>
            <input
              className="field-input sheet-version-name"
              aria-label="버전 이름"
              placeholder="버전 이름"
              value={version.name}
              maxLength={40}
              onChange={(e) => onRenameVersion(version.id, e.target.value)}
            />
            <button type="button" className="btn small" onClick={() => onCopyVersion(version.id)}>
              <Icon name="copy" /> 버전 복사
            </button>
            <button type="button" className="btn small danger" disabled={sheet.versions.length <= 1} onClick={() => setRemovingVersion(true)}>
              버전 지우기
            </button>
          </>
        )}
        <span className="sheet-versions-gap" />
        {copyDefs.map((d, i) => (
          <button key={d.label} type="button" className="btn small" onClick={() => copyCcfolia(i)}>
            <Icon name="copy" /> {d.label}
          </button>
        ))}
      </div>
      <div className="sheet-body">
        <div className="sheet-scroll">
          <SheetFrame
            key={version.id}
            template={file.template}
            styles={file.styles}
            tables={tables}
            values={values}
            editing={editing}
            colors={colors}
            onChange={onValues}
            label={`${file.name} 시트`}
          />
        </div>
        <div className="sheet-foot">
          {file.name} · 룰 파일 버전 {file.version}
          {editing && ' · 계산 칸 중 고칠 수 있는 칸은 눌러서 바꾸고, 비우면 다시 계산한 값으로 돌아가요.'}
        </div>
      </div>
      {removingVersion && (
        <ConfirmDialog
          title="버전을 지울까요?"
          message={
            <>
              <b>{version.name.trim() || '이름 없는 버전'}</b> 버전이 지워져요. 저장을 누르기 전에는 취소로 되돌릴 수 있어요.
            </>
          }
          confirmLabel="버전 지우기"
          danger
          onClose={() => setRemovingVersion(false)}
          onConfirm={async () => {
            onRemoveVersion(version.id)
            setRemovingVersion(false)
          }}
        />
      )}
    </>
  )
}
