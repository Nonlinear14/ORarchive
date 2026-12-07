import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { copyText } from '../../../lib/clipboard'
import { buildCcfolia, readCopyDefs } from '../../sheet/ccfolia'
import type { RuleTable } from '../../sheet/formula'
import { RuleRegisterDialog } from '../../sheet/RuleRegisterDialog'
import { toneFor, useRuleFiles, type RuleFileFull, type RuleFileMeta } from '../../sheet/ruleStore'
import { ShareDialog } from '../../sheet/ShareDialog'
import { useShares, SHARE_FORMAT, type SharePayload } from '../../sheet/shareStore'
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

/**
 * 캐릭터 시트 탭 (4-2, 2026-11-29): 룰마다 시트 하나 (작은 룰 탭), 편집 화면에서 "+ 룰 추가".
 * 보기 · 편집 · 수동 저장은 캐릭터 화면과 같다. 룰 파일이 계정에서 지워졌으면 값은 그대로 두고 안내만.
 * 4-3 (2026-11-30): 룰 탭 오른쪽에 버전(고르기 · 편집에서 이름 · 복사 · 지우기), 오른쪽 끝에 룰 파일의 복사 버튼
 * (코코포리아, 룰 파일 copy) · 공유하기(4-4) · 룰 추가 · 시트 지우기(`delete sheet`) — 한 줄(좁으면 아래로 넘어감).
 * 내 룰 관리 링크는 시트 탭에 두지 않는다 (사이드바 설정 > 내 룰 관리, 2026-11-30).
 * 보기 화면에서 다른 버전을 고르면 열어 보기만 한다 (저장 값 current 는 편집 화면에서 고를 때만 바뀜).
 * 새로 만들기 잠금 (2026-12-07, 0008 — `sheetPolicy.ts`): canCreate 가 false 면 룰 추가 · 버전 복사를 숨기고
 * 룰 등록을 마쳐도 시트를 만들지 않는다. 이미 있는 시트의 수정 · 버전 이름 · 지우기 · 공유 · 코코포 복사는 그대로.
 */
export function SheetTab({
  documentId,
  sheets,
  profile,
  editing,
  canCreate,
  onChange,
  onToast,
}: {
  /** 저장된 캐릭터 문서 id (새 캐릭터는 null — 공유 없음) */
  documentId: string | null
  sheets: CharacterSheet[]
  profile: CharacterProfile
  editing: boolean
  /** 새 룰의 시트 · 버전 사본을 만들 수 있는지 (잠금이 없거나 관리자, 0008) */
  canCreate: boolean
  onChange(sheets: CharacterSheet[]): void
  /** 캐릭터 화면의 알림 (알림이 겹치지 않게 하나만 쓴다) */
  onToast(message: string, tone?: 'good' | 'error'): void
}) {
  const ruleFiles = useRuleFiles()
  const [picked, setPicked] = useState<string | null>(null)
  const [registering, setRegistering] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removingVersion, setRemovingVersion] = useState(false)
  // 보기 화면에서 열어 본 버전 (저장하지 않음)
  const [viewing, setViewing] = useState<Record<string, string>>({})
  const selected = sheets.find((s) => s.id === picked) ?? sheets[0]
  const meta = selected ? ruleFiles.rules.find((r) => r.key === selected.ruleKey) : undefined
  const loaded = useRuleFull(meta, ruleFiles.getFull, ruleFiles.status)
  const shares = useShares(documentId)
  const [sharing, setSharing] = useState(false)

  const add = (rule: RuleFileMeta) => {
    if (!canCreate) return
    const next = addSheet(sheets, rule.key, rule.name)
    onChange(next)
    setPicked(next.find((s) => s.ruleKey === rule.key)?.id ?? null)
  }

  if (sheets.length === 0) {
    if (ruleFiles.status === 'loading') return <LoadingState label="룰 목록을 불러오는 중…" />
    const none = ruleFiles.rules.length === 0
    return (
      <div className="cp-sheet-empty">
        {!canCreate ? (
          <>
            <strong>지금은 새 캐릭터 시트를 만들 수 없어요.</strong>
            <span>캐릭터 시트 만들기를 잠시 막아 두었어요. 인적사항과 시나리오 기록은 그대로 쓸 수 있어요.</span>
          </>
        ) : none ? (
          <>
            <strong>아직 보유한 룰이 없어요. 룰을 등록해 주세요.</strong>
            <span>관리자에게 받은 룰 파일(.zip)을 등록하면 룰마다 캐릭터 시트를 만들 수 있어요.</span>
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

  const version = shownVersion(selected, editing ? undefined : viewing[selected.id])
  const values = version.values as SheetValues
  const file = loaded.state === 'ready' ? loaded.file : null
  const tables = (file?.manifest.tables ?? {}) as Record<string, RuleTable>
  // 예전에 등록한 룰 파일의 copy 도 다시 읽어 모양을 맞춘다
  const copyDefs = file ? readCopyDefs(file.manifest.copy, []) : []
  const who = { name: fieldValue(profile, 'name').trim() || '이름 없는 캐릭터', color: themeColor(profile) }

  // 클릭 안에서 곧바로 복사해야 한다 (await 없이 — clipboard.ts)
  const copyCcfolia = (index: number) => {
    if (!file) return
    try {
      const results = computeSheet(analyzeTemplate(file.template), values, tables)
      copyText(JSON.stringify(buildCcfolia(copyDefs[index], results, who))).then(
        () => onToast('복사했어요. 코코포리아 방에서 Ctrl+V(⌘+V)로 붙여 넣으세요.'),
        () => onToast('클립보드에 복사하지 못했어요. 브라우저 권한을 확인해 주세요.', 'error'),
      )
    } catch {
      onToast('코코포리아 말을 만들지 못했어요.', 'error')
    }
  }

  const share = shares.rows.find((r) => r.sheet_id === selected.id && r.version_id === version.id) ?? null
  const payload = (): SharePayload => {
    if (!file) throw new Error('룰 파일을 불러온 뒤에 공유할 수 있어요.')
    return {
      format: SHARE_FORMAT,
      v: 1,
      character: { name: who.name, profile },
      rule: { key: file.key, name: file.name, fileVersion: file.version, template: file.template, styles: file.styles, tables, copy: copyDefs },
      version: { name: version.name.trim() || '이름 없는 버전', values },
      colors: sheetColors(profile),
    }
  }

  return (
    <div className="sheet-tab">
      <div className="sheet-bar">
        <RulePicker
          options={sheets.map((s) => {
            const m = ruleFiles.rules.find((r) => r.key === s.ruleKey)
            const name = m?.name ?? s.rule
            return { id: s.id, name, tone: m?.color ?? toneFor(name, ruleFiles.rules) }
          })}
          value={selected.id}
          onPick={setPicked}
        />
        <div className="sheet-versions">
          <select
            className="field-input sheet-version-pick"
            aria-label="버전"
            title="버전"
            value={version.id}
            onChange={(e) =>
              editing
                ? onChange(setCurrentVersion(sheets, selected.id, e.target.value))
                : setViewing((v) => ({ ...v, [selected.id]: e.target.value }))
            }
          >
            {selected.versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name.trim() || '이름 없는 버전'}
              </option>
            ))}
          </select>
          {editing && (
            <>
              <input
                className="field-input sheet-version-name"
                aria-label="버전 이름"
                placeholder="버전 이름"
                value={version.name}
                maxLength={40}
                onChange={(e) => onChange(renameVersion(sheets, selected.id, version.id, e.target.value))}
              />
              {canCreate && (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    onChange(copyVersion(sheets, selected.id, version.id))
                    onToast('버전을 복사했어요. 저장하면 남아요.')
                  }}
                >
                  <Icon name="copy" /> 버전 복사
                </button>
              )}
              <button type="button" className="btn small danger" disabled={selected.versions.length <= 1} onClick={() => setRemovingVersion(true)}>
                버전 지우기
              </button>
            </>
          )}
        </div>
        <div className="sheet-bar-actions">
          {copyDefs.map((d, i) => (
            <button key={d.label} type="button" className="btn small" onClick={() => copyCcfolia(i)}>
              <Icon name="copy" /> {d.label}
            </button>
          ))}
          {documentId && (
            <button
              type="button"
              className={`btn small${share ? ' is-shared' : ''}`}
              disabled={editing || !file || shares.status !== 'ready'}
              title={editing ? '저장한 뒤에 공유할 수 있어요' : undefined}
              onClick={() => setSharing(true)}
            >
              <Icon name="link" /> {share ? '공유 중' : '공유하기'}
            </button>
          )}
          {editing && canCreate && <AddRule rules={ruleFiles.rules} sheets={sheets} onAdd={add} onRegister={() => setRegistering(true)} compact />}
          {editing && (
            <button type="button" className="btn small danger" onClick={() => setRemoving(true)}>
              <Icon name="trash" /> 시트 지우기
            </button>
          )}
        </div>
      </div>
      <SheetBody
        sheet={selected}
        version={version}
        loaded={loaded}
        colors={sheetColors(profile)}
        editing={editing}
        onRegister={() => setRegistering(true)}
        onValues={(next) => onChange(setSheetValues(sheets, selected.id, next))}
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
      {sharing && documentId && shares.repo && (
        <ShareDialog
          title={`${file?.name ?? selected.rule} · ${version.name.trim() || '이름 없는 버전'}`}
          share={share}
          onClose={() => setSharing(false)}
          onShare={async () => {
            await shares.repo!.create(documentId, selected.id, version.id, payload())
            await shares.reload()
          }}
          onRefresh={async () => {
            await shares.repo!.refresh(share!.id, payload())
            await shares.reload()
            onToast('링크 내용을 지금 내용으로 바꿨어요.')
          }}
          onUnshare={async () => {
            await shares.repo!.remove(share!.id)
            await shares.reload()
            setSharing(false)
            onToast('공유를 해제했어요.')
          }}
        />
      )}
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
            onChange(removeVersion(sheets, selected.id, version.id))
            setRemovingVersion(false)
          }}
        />
      )}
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

/**
 * 룰 고르기 (2026-11-30): 룰이 여럿이면 지금 룰 칩을 누르면 아래로 룰 목록이 열린다 (화살표 없음).
 * 목록 안에 색 점을 넣으려고 select 대신 버튼 + listbox. ↑↓ 이동 · Enter 고르기 · Esc 닫기. 룰이 하나면 칩만
 */
function RulePicker({ options, value, onPick }: { options: { id: string; name: string; tone: number }[]; value: string; onPick(id: string): void }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const boxRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.id === value) ?? options[0]
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  useEffect(() => {
    if (open) listRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[active]?.focus()
  }, [open, active])
  const chip = (o: { name: string; tone: number }) => (
    <>
      <span className={`tone-dot rule-tone-${o.tone}`} aria-hidden="true" />
      {o.name}
    </>
  )
  if (options.length <= 1) {
    return (
      <div className="sheet-rule-pick single" aria-label="룰">
        {current && chip(current)}
      </div>
    )
  }
  const openList = () => {
    setActive(Math.max(0, options.findIndex((o) => o.id === value)))
    setOpen(true)
  }
  const pick = (id: string) => {
    setOpen(false)
    onPick(id)
    btnRef.current?.focus()
  }
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      btnRef.current?.focus()
    } else if (e.key === 'Tab') setOpen(false)
  }
  return (
    <div className="sheet-rule-box" ref={boxRef}>
      <button
        ref={btnRef}
        type="button"
        className="sheet-rule-pick"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`룰: ${current?.name ?? ''}`}
        title="룰 바꾸기"
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            openList()
          }
        }}
      >
        {current && chip(current)}
      </button>
      {open && (
        <div className="sheet-rule-list" role="listbox" aria-label="룰" ref={listRef} onKeyDown={onListKey}>
          {options.map((o, i) => (
            <button
              key={o.id}
              type="button"
              role="option"
              aria-selected={o.id === value}
              tabIndex={i === active ? 0 : -1}
              className={o.id === value ? 'is-on' : undefined}
              onClick={() => pick(o.id)}
              onMouseEnter={() => setActive(i)}
            >
              {chip(o)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

type Loaded = { state: 'loading' } | { state: 'missing' } | { state: 'error' } | { state: 'ready'; file: RuleFileFull }

/** 고른 시트의 룰 파일 전체 (같은 룰이라도 다시 등록하면 — updated_at — 다시 받는다) */
function useRuleFull(
  meta: RuleFileMeta | undefined,
  getFull: (key: string) => Promise<RuleFileFull | null>,
  status: 'loading' | 'ready' | 'error',
): Loaded {
  const [loaded, setLoaded] = useState<{ stamp: string; value: Loaded } | null>(null)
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
  if (status === 'loading') return { state: 'loading' }
  if (!meta) return status === 'error' ? { state: 'error' } : { state: 'missing' }
  return loaded?.stamp === stamp ? loaded.value : { state: 'loading' }
}

function SheetBody({
  sheet,
  version,
  loaded,
  colors,
  editing,
  onRegister,
  onValues,
}: {
  sheet: CharacterSheet
  version: SheetVersion
  loaded: Loaded
  colors: string[]
  editing: boolean
  onRegister(): void
  onValues(values: SheetValues): void
}) {
  if (loaded.state === 'loading') return <LoadingState label="시트를 그리는 중…" />
  if (loaded.state === 'error')
    return (
      <div className="callout danger" role="alert">
        <Icon name="alert" />
        <span>룰 파일을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</span>
      </div>
    )
  if (loaded.state === 'missing')
    return (
      <div className="cp-sheet-empty">
        <strong>‘{sheet.rule}’ 룰 파일이 없어요. 다시 등록하면 보여요.</strong>
        <span>이 캐릭터에 적어 둔 시트 값은 그대로 남아 있어요.</span>
        <button type="button" className="btn" onClick={onRegister}>
          <Icon name="plus" /> 룰 등록
        </button>
      </div>
    )
  const file = loaded.file
  return (
    <div className="sheet-body">
      <div className="sheet-scroll">
        <SheetFrame
          key={`${sheet.id}:${version.id}`}
          template={file.template}
          styles={file.styles}
          tables={(file.manifest.tables ?? {}) as Record<string, RuleTable>}
          values={version.values as SheetValues}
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
  )
}
