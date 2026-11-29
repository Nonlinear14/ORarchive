import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import type { RuleTable } from '../../sheet/formula'
import { RuleRegisterDialog } from '../../sheet/RuleRegisterDialog'
import type { RuleManifest } from '../../sheet/ruleFile'
import { toneFor, useRuleFiles, type RuleFileFull, type RuleFileMeta } from '../../sheet/ruleStore'
import { SheetFrame } from '../../sheet/SheetFrame'
import type { SheetValues } from '../../sheet/sheetSpec'
import '../../sheet/sheet.css'
import { addSheet, currentVersion, setSheetValues, sheetColors, type CharacterProfile, type CharacterSheet } from '../model'

const RULES_PATH = '/settings/rules'

/**
 * 캐릭터 시트 탭 (4-2, 2026-11-29): 룰마다 시트 하나 (작은 룰 탭), 편집 화면에서 "+ 룰 추가".
 * 보기 · 편집 · 수동 저장은 캐릭터 화면과 같다. 룰 파일이 계정에서 지워졌으면 값은 그대로 두고 안내만.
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
          <Link className="text-link" to={RULES_PATH}>
            내 룰 관리
          </Link>
        </div>
      </div>
      <SheetBody
        key={selected.id}
        sheet={selected}
        colors={sheetColors(profile)}
        editing={editing}
        status={ruleFiles.status}
        meta={ruleFiles.rules.find((r) => r.key === selected.ruleKey)}
        getFull={ruleFiles.getFull}
        onRegister={() => setRegistering(true)}
        onValues={(values) => onChange(setSheetValues(sheets, selected.id, values))}
      />
      {registering && <RuleRegisterDialog onClose={() => setRegistering(false)} onDone={(rule) => editing && add(rule)} />}
    </div>
  )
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
  colors,
  editing,
  status,
  meta,
  getFull,
  onRegister,
  onValues,
}: {
  sheet: CharacterSheet
  colors: string[]
  editing: boolean
  status: 'loading' | 'ready' | 'error'
  meta: RuleFileMeta | undefined
  getFull(key: string): Promise<RuleFileFull | null>
  onRegister(): void
  onValues(values: SheetValues): void
}) {
  const [loaded, setLoaded] = useState<{ stamp: string; value: Loaded } | null>(null)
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
  const manifest = current.file.manifest as RuleManifest
  const tables = (manifest.tables ?? {}) as Record<string, RuleTable>
  return (
    <div className="sheet-body">
      <div className="sheet-scroll">
        <SheetFrame
          template={current.file.template}
          styles={current.file.styles}
          tables={tables}
          values={currentVersion(sheet).values as SheetValues}
          editing={editing}
          colors={colors}
          onChange={onValues}
          label={`${current.file.name} 시트`}
        />
      </div>
      <div className="sheet-foot">
        {current.file.name} · 룰 파일 버전 {current.file.version}
        {editing && ' · 계산 칸 중 고칠 수 있는 칸은 눌러서 바꾸고, 비우면 다시 계산한 값으로 돌아가요.'}
      </div>
    </div>
  )
}
