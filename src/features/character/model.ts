import type { DocumentContent, DocumentSummary } from '../../lib/documents'
import { isPrivateUrl } from '../../lib/publicUrl'

/**
 * 캐릭터 문서 (type: 'character', 4단계 · 2026-11-29).
 * - profile: 인적사항 — 칸(fields) + 줄 배치(rows, 한 줄에 최대 3칸) + 저널 이미지 + 테마색 팔레트
 * - scenarios: 다녀온 시나리오 기록
 * - sheets: 룰별 캐릭터 시트 (4-2): { id, ruleKey, rule(이름), versions: [{ id, name, values }], current }
 *   ruleKey 가 없는 예전 항목은 보이지 않고 그대로 둔다. 값(values)은 시트 칸 키 → 값 (sheet/sheetSpec.ts)
 * - summary: 목록 · 홈 카드용 요약 (저장할 때마다 다시 만든다. 목록은 본문 대신 이것만 가져온다)
 * 저장 값에 모르는 키가 있으면 그대로 둔다 (예전 1단계 문서의 text 등).
 */
export const CHARACTER_FORMAT = 'character'
export const CHARACTER_VERSION = 1

/** 새 캐릭터 · 이름이 빈 캐릭터의 문서 제목 */
export const UNNAMED_CHARACTER = '이름 없는 캐릭터'
export const NEW_CHARACTER_PATH = '/characters/new'
/** 캐릭터 삭제 확인 문구 (2026-11-29: 룰 전체 삭제처럼 입력해야 지워진다) */
export const DELETE_CHARACTER_TEXT = 'delete character'

/** link (2026-12-11): 외부 링크 — value 는 주소, text 는 대체 텍스트 */
export type FieldKind = 'line' | 'text' | 'color' | 'link'

export interface ProfileField {
  id: string
  /** 칸 이름 (기본 칸은 고정, 추가 칸은 사용자가 정함) */
  label: string
  kind: FieldKind
  value: string
  /** 외부 링크 칸의 대체 텍스트 (kind 'link' 만) */
  text?: string
  /** 기본 칸 표시 (이름 · 한마디 · 테마색은 지울 수 없음) */
  builtin?: BuiltinKey
}

export type BuiltinKey = 'name' | 'nationality' | 'age' | 'sex' | 'gender' | 'job' | 'saying' | 'look' | 'personality' | 'color'

/** 지울 수 없는 기본 칸 (테마색은 시트 색에 쓰이므로 함께) */
export const LOCKED_FIELDS: ReadonlySet<string> = new Set<BuiltinKey>(['name', 'saying', 'color'])
/** 칸 이름을 고칠 수 없는 기본 칸 (2026-11-29: 이름 · 한마디만 — 그 밖의 기본 칸은 칸 이름도 고친다) */
export const FIXED_LABELS: ReadonlySet<string> = new Set<BuiltinKey>(['name', 'saying', 'color'])

export function labelEditable(field: Pick<ProfileField, 'builtin'>): boolean {
  return !field.builtin || !FIXED_LABELS.has(field.builtin)
}

/** 한 줄에 놓을 수 있는 칸 수 */
export const MAX_COLUMNS = 3
/** 고를 수 있는 색 수 — 고른 순서대로 인적사항 색 1~5 (2026-12-11, 예전 시트 색 1~5 도 같은 값) */
export const MAX_PALETTE = 5
/** 표정 이미지 수 (2026-12-11) */
export const MAX_FACES = 10
/** 고른 색 1~5 가 칠하는 인적사항 자리 (2026-12-11) */
export const PALETTE_ROLES = ['항목명 · 구분선', '큰 이름', '한마디 선', '한마디 바탕', '저널 · 표정 테두리'] as const
/** 테마색 9단계 옆에 직접 추가할 수 있는 색 수 (2026-11-29) */
export const MAX_CUSTOM_COLORS = 6
export const DEFAULT_THEME = '#6b7fa8'

const BUILTINS: { key: BuiltinKey; label: string; kind: FieldKind }[] = [
  { key: 'name', label: '이름', kind: 'line' },
  { key: 'nationality', label: '국적', kind: 'line' },
  { key: 'age', label: '나이', kind: 'line' },
  { key: 'sex', label: '성별', kind: 'line' },
  { key: 'gender', label: '젠더', kind: 'line' },
  { key: 'job', label: '직업', kind: 'line' },
  { key: 'saying', label: '한마디', kind: 'line' },
  { key: 'look', label: '외관', kind: 'text' },
  { key: 'personality', label: '성격', kind: 'text' },
  { key: 'color', label: '테마색', kind: 'color' },
]

/**
 * 새 캐릭터의 칸 순서 (2026-11-29): 한마디 → 국적 · 나이 · 성별 → 젠더 · 직업 → 외관 → 성격 → 테마색.
 * 이름은 칸 배치에 없다 — 화면 위 경로 표시 아래의 큰 이름이 이름 칸이다.
 */
const DEFAULT_ROWS: BuiltinKey[][] = [['saying'], ['nationality', 'age', 'sex'], ['gender', 'job'], ['look'], ['personality'], ['color']]

/** 칸 배치에 넣지 않는 칸 (이름은 머리에서 고친다) */
const OUTSIDE_ROWS: ReadonlySet<string> = new Set(['name'])
/** 늘 한 줄을 혼자 쓰는 칸 (옆에 다른 칸을 놓지 못함) */
export const SOLO_FIELDS: ReadonlySet<string> = new Set(['saying'])

export interface CharacterProfile {
  fields: ProfileField[]
  /** 칸 id 의 줄 배치 (한 줄에 1~3칸) */
  rows: string[][]
  /** 저널 이미지: 256px 정사각형 data URL 또는 https 주소 */
  journal: string
  /** 목록 카드 · 목록 아이콘용 작은 그림 (data URL, 주소로 넣었으면 같은 주소) */
  thumb: string
  /** 고른 색: 테마색 9단계 · 직접 추가한 색에서 고른 색 (최대 5개, 고른 순서) — 인적사항 색 1~5 (PALETTE_ROLES), 예전 시트 색도 같은 값 */
  palette: string[]
  /** 직접 추가한 색 (최대 6개) */
  customColors: string[]
  /** 표정 이미지 (2026-12-11, 저널 아래 2열 · 최대 10개) */
  faces: CharacterFace[]
}

export interface CharacterFace {
  id: string
  /** 짧은 이름 (예: 웃음) — 비면 보기 화면에 안 보임 */
  name: string
  /** 200px 정사각형 data URL 또는 https 주소 */
  image: string
}

export interface ScenarioRecord {
  id: string
  title: string
  /** 룰 이름 (등록한 룰에서 고르거나 직접 입력) */
  rule: string
  /** YYYY-MM-DD (없으면 '') */
  start: string
  end: string
  /** 성장 (글) */
  growth: string
  /** 관련 링크 (http · https 만) */
  link: string
  /** 시트에 반영할 성장 (4-3): 어느 시트의 어느 칸을 얼마나 */
  sheetGrowth?: SheetGrowth
  /** 반영해 만든 버전 기록 (반영할 때마다 하나씩 — 다시 반영하면 또 새 버전) */
  applied?: AppliedGrowth[]
}

export interface GrowthItem {
  /** 시트 칸 키 */
  key: string
  /** 반영할 때의 칸 이름 (룰 파일의 data-label) */
  label: string
  delta: number
}

export interface SheetGrowth {
  sheetId: string
  items: GrowthItem[]
}

export interface AppliedGrowth {
  sheetId: string
  versionId: string
  /** 만든 버전 이름 */
  name: string
  items: GrowthItem[]
  /** ISO 시각 */
  at: string
}

export interface CharacterSummary {
  name: string
  saying: string
  thumb: string
  color: string
  scenarios: number
  /** 룰 이름 (시트를 등록한 순서) */
  rules: string[]
  /** 룰 칩 색 (2026-12-11): 룰 이름(띄어쓰기 · 대소문자 무시) → 색. 저장할 때 만든다 — 예전 요약에는 없음(테마색) */
  ruleColors: Record<string, string>
}

export interface SheetVersion {
  id: string
  name: string
  /** 시트 칸 값 (사용자가 고친 칸만) — 모양은 sheetSpec.ts 의 SheetValues */
  values: Record<string, unknown>
}

export interface CharacterSheet {
  id: string
  /** 룰 파일 키 (rule_files.rule_key) */
  ruleKey: string
  /** 룰 이름 (추가할 때의 룰 파일 이름 — 룰 파일이 없어져도 보이게) */
  rule: string
  versions: SheetVersion[]
  /** 보고 있는 버전 id */
  current: string
}

/** 4-2 에서는 버전이 하나 ("기본") — 4-3 에서 늘린다 */
export const BASE_VERSION_NAME = '기본'

export interface CharacterView {
  profile: CharacterProfile
  scenarios: ScenarioRecord[]
  /** 룰 시트 (ruleKey 가 있는 것만) */
  sheets: CharacterSheet[]
  /** 룰 이름 목록 (예전 항목 포함, 시트 순서) */
  rules: string[]
  /** 예전(1단계) 문서의 본문 글 — 지우지 않고 보여 주기만 */
  legacyText: string
  /** 캐릭터 형식으로 저장된 적이 없는 문서 */
  legacy: boolean
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function isCharacter(raw: unknown): boolean {
  return obj(raw).format === CHARACTER_FORMAT
}

let seq = 0
/** 칸 · 기록 id (문서 안에서만 쓰므로 짧게) */
export function newId(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function defaultProfile(name: string): CharacterProfile {
  return {
    fields: BUILTINS.map((b) => ({
      id: b.key,
      label: b.label,
      kind: b.kind,
      value: b.key === 'name' ? name : b.key === 'color' ? DEFAULT_THEME : '',
      builtin: b.key,
    })),
    rows: DEFAULT_ROWS.map((row) => [...row]),
    journal: '',
    thumb: '',
    palette: [],
    customColors: [],
    faces: [],
  }
}

function resolveField(raw: unknown): ProfileField | null {
  const f = obj(raw)
  const id = str(f.id)
  if (!id) return null
  const builtin = BUILTINS.find((b) => b.key === f.builtin)
  const kind: FieldKind = builtin ? builtin.kind : f.kind === 'text' ? 'text' : f.kind === 'link' ? 'link' : 'line'
  return {
    id,
    // 이름 · 한마디 · 테마색은 늘 기본 이름, 다른 기본 칸은 고친 이름이 있으면 그것
    label: builtin && (FIXED_LABELS.has(builtin.key) || typeof f.label !== 'string') ? builtin.label : str(f.label),
    kind,
    value: str(f.value),
    ...(kind === 'link' ? { text: str(f.text) } : {}),
    ...(builtin ? { builtin: builtin.key } : {}),
  }
}

function resolveProfile(raw: unknown, title: string): CharacterProfile {
  const p = obj(raw)
  if (!Array.isArray(p.fields)) return defaultProfile(title === UNNAMED_CHARACTER ? '' : title)
  const fields: ProfileField[] = []
  const seen = new Set<string>()
  for (const f of p.fields) {
    const field = resolveField(f)
    if (field && !seen.has(field.id)) {
      seen.add(field.id)
      fields.push(field)
    }
  }
  // 지울 수 없는 기본 칸이 빠졌으면 채운다 (보기에서만)
  for (const key of LOCKED_FIELDS) {
    if (!fields.some((f) => f.builtin === key)) {
      const b = BUILTINS.find((x) => x.key === key)!
      fields.push({ id: key, label: b.label, kind: b.kind, value: key === 'color' ? DEFAULT_THEME : '', builtin: b.key })
    }
  }
  // 줄 배치: 있는 칸만, 줄마다 최대 3칸, 빠진 칸은 맨 아래 한 줄씩
  const placed = new Set<string>()
  const rows: string[][] = []
  for (const row of Array.isArray(p.rows) ? p.rows : []) {
    if (!Array.isArray(row)) continue
    const ids = row
      .filter((id): id is string => typeof id === 'string' && seen.has(id) && !placed.has(id) && !OUTSIDE_ROWS.has(id))
      .slice(0, MAX_COLUMNS)
    ids.forEach((id) => placed.add(id))
    // 한마디는 한 줄을 혼자 쓴다 — 같은 줄에 다른 칸이 있었으면 앞 · 뒤로 나눈다
    let cur: string[] = []
    for (const id of ids) {
      if (SOLO_FIELDS.has(id)) {
        if (cur.length) rows.push(cur)
        rows.push([id])
        cur = []
      } else cur.push(id)
    }
    if (cur.length) rows.push(cur)
  }
  for (const f of fields) if (!placed.has(f.id) && !OUTSIDE_ROWS.has(f.id)) rows.push([f.id])
  const hexes = (v: unknown) => [
    ...new Set(
      (Array.isArray(v) ? v : []).filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).map((c) => c.toLowerCase()),
    ),
  ]
  const palette = hexes(p.palette)
  return {
    fields,
    rows,
    journal: safeImage(str(p.journal)),
    thumb: safeImage(str(p.thumb)),
    palette: palette.slice(0, MAX_PALETTE),
    customColors: hexes(p.customColors).slice(0, MAX_CUSTOM_COLORS),
    faces: resolveFaces(p.faces),
  }
}

function resolveFaces(v: unknown): CharacterFace[] {
  const out: CharacterFace[] = []
  const seen = new Set<string>()
  for (const raw of Array.isArray(v) ? v : []) {
    const f = obj(raw)
    const id = str(f.id)
    const image = safeImage(str(f.image))
    if (!id || !image || seen.has(id)) continue
    seen.add(id)
    out.push({ id, name: str(f.name), image })
  }
  return out.slice(0, MAX_FACES)
}

function resolveGrowthItems(v: unknown): GrowthItem[] {
  return (Array.isArray(v) ? v : [])
    .map((x) => obj(x))
    .filter((x) => str(x.key) && typeof x.delta === 'number' && Number.isFinite(x.delta))
    .map((x) => ({ key: str(x.key), label: str(x.label) || str(x.key), delta: x.delta as number }))
}

function resolveScenario(raw: unknown): ScenarioRecord | null {
  const s = obj(raw)
  const id = str(s.id)
  if (!id) return null
  const g = obj(s.sheetGrowth)
  const applied = (Array.isArray(s.applied) ? s.applied : [])
    .map((x) => obj(x))
    .filter((x) => str(x.versionId))
    .map((x) => ({ sheetId: str(x.sheetId), versionId: str(x.versionId), name: str(x.name), items: resolveGrowthItems(x.items), at: str(x.at) }))
  return {
    // 모르는 키는 그대로 둔다 (저장할 때 함께 나간다)
    ...s,
    ...(str(g.sheetId) ? { sheetGrowth: { sheetId: str(g.sheetId), items: resolveGrowthItems(g.items) } } : {}),
    ...(applied.length ? { applied } : {}),
    id,
    title: str(s.title),
    rule: str(s.rule),
    start: isDate(str(s.start)) ? str(s.start) : '',
    end: isDate(str(s.end)) ? str(s.end) : '',
    growth: str(s.growth),
    link: str(s.link),
  }
}

function resolveSheet(raw: unknown): CharacterSheet | null {
  const s = obj(raw)
  const id = str(s.id)
  const ruleKey = str(s.ruleKey)
  if (!id || !ruleKey) return null
  const versions = (Array.isArray(s.versions) ? s.versions : [])
    .map((v) => {
      const o = obj(v)
      return str(o.id) ? { id: str(o.id), name: str(o.name) || BASE_VERSION_NAME, values: obj(o.values) } : null
    })
    .filter((v): v is SheetVersion => !!v)
  if (versions.length === 0) versions.push({ id: `${id}-v`, name: BASE_VERSION_NAME, values: {} })
  const current = versions.some((v) => v.id === str(s.current)) ? str(s.current) : versions[0].id
  return { id, ruleKey, rule: str(s.rule) || ruleKey, versions, current }
}

function ruleNames(rawSheets: unknown[]): string[] {
  return [...new Set(rawSheets.map((s) => str(obj(s).rule)).filter(Boolean))]
}

/** 시트 추가 (같은 룰이 이미 있으면 그대로) */
export function addSheet(sheets: CharacterSheet[], ruleKey: string, rule: string): CharacterSheet[] {
  if (sheets.some((s) => s.ruleKey === ruleKey)) return sheets
  const id = newId('sh')
  const vid = newId('v')
  return [...sheets, { id, ruleKey, rule, versions: [{ id: vid, name: BASE_VERSION_NAME, values: {} }], current: vid }]
}

/** 보고 있는 버전의 값 바꾸기 */
export function setSheetValues(sheets: CharacterSheet[], sheetId: string, values: Record<string, unknown>): CharacterSheet[] {
  return sheets.map((s) => (s.id === sheetId ? { ...s, versions: s.versions.map((v) => (v.id === s.current ? { ...v, values } : v)) } : s))
}

/** 버전 복사 (새 버전 = 복사, 이름 "버전 이름 (사본)") — 원본 바로 뒤에 넣고 그 버전을 연다 */
export function copyVersion(sheets: CharacterSheet[], sheetId: string, versionId: string, name?: string): CharacterSheet[] {
  return sheets.map((s) => {
    if (s.id !== sheetId) return s
    const i = s.versions.findIndex((v) => v.id === versionId)
    if (i < 0) return s
    const src = s.versions[i]
    const copy: SheetVersion = { id: newId('v'), name: name ?? `${src.name} (사본)`, values: structuredClone(src.values) }
    return { ...s, versions: [...s.versions.slice(0, i + 1), copy, ...s.versions.slice(i + 1)], current: copy.id }
  })
}

export function renameVersion(sheets: CharacterSheet[], sheetId: string, versionId: string, name: string): CharacterSheet[] {
  return sheets.map((s) => (s.id === sheetId ? { ...s, versions: s.versions.map((v) => (v.id === versionId ? { ...v, name } : v)) } : s))
}

/** 버전 지우기 (하나뿐이면 그대로). 보고 있던 버전이면 바로 앞(없으면 뒤) 버전을 연다 */
export function removeVersion(sheets: CharacterSheet[], sheetId: string, versionId: string): CharacterSheet[] {
  return sheets.map((s) => {
    if (s.id !== sheetId || s.versions.length <= 1) return s
    const i = s.versions.findIndex((v) => v.id === versionId)
    if (i < 0) return s
    const versions = s.versions.filter((v) => v.id !== versionId)
    const current = s.current === versionId ? versions[Math.max(0, i - 1)].id : s.current
    return { ...s, versions, current }
  })
}

export function setCurrentVersion(sheets: CharacterSheet[], sheetId: string, versionId: string): CharacterSheet[] {
  return sheets.map((s) => (s.id === sheetId && s.versions.some((v) => v.id === versionId) ? { ...s, current: versionId } : s))
}

/**
 * 성장 반영 (4-3): 지금 버전을 복사해 칸마다 증감을 더한 새 버전을 만들고 연다.
 * initial 은 사용자가 아직 고치지 않은 칸의 틀 시작값. 숫자가 아닌 값은 0 으로 보고 더한다.
 */
export function applyGrowth(
  sheets: CharacterSheet[],
  sheetId: string,
  name: string,
  changes: { key: string; delta: number; initial: string }[],
): { sheets: CharacterSheet[]; versionId: string } | null {
  const sheet = sheets.find((s) => s.id === sheetId)
  if (!sheet) return null
  const src = currentVersion(sheet)
  const values = structuredClone(src.values)
  for (const c of changes) {
    const raw = values[c.key]
    const base = Number(typeof raw === 'string' && raw.trim() !== '' ? raw : c.initial || 0)
    values[c.key] = String((Number.isFinite(base) ? base : 0) + c.delta)
  }
  const version: SheetVersion = { id: newId('v'), name, values }
  const i = sheet.versions.findIndex((v) => v.id === src.id)
  return {
    versionId: version.id,
    sheets: sheets.map((s) =>
      s.id === sheetId ? { ...s, versions: [...s.versions.slice(0, i + 1), version, ...s.versions.slice(i + 1)], current: version.id } : s,
    ),
  }
}

/** 시트(그 룰의 모든 버전) 지우기 — 확인 문구 */
export const DELETE_SHEET_TEXT = 'delete sheet'

export function removeSheet(sheets: CharacterSheet[], sheetId: string): CharacterSheet[] {
  return sheets.filter((s) => s.id !== sheetId)
}

export function currentVersion(sheet: CharacterSheet): SheetVersion {
  return sheet.versions.find((v) => v.id === sheet.current) ?? sheet.versions[0]
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** 저장 값 → 화면용 보기 (저장 값은 바꾸지 않는다) */
export function resolveCharacter(raw: unknown, title: string): CharacterView {
  const c = obj(raw)
  const legacy = !isCharacter(raw)
  const scenarios = (Array.isArray(c.scenarios) ? c.scenarios : []).map(resolveScenario).filter((s): s is ScenarioRecord => !!s)
  const rawSheets = Array.isArray(c.sheets) ? c.sheets : []
  return {
    profile: resolveProfile(c.profile, title),
    scenarios,
    sheets: rawSheets.map(resolveSheet).filter((s): s is CharacterSheet => !!s),
    rules: ruleNames(rawSheets),
    legacyText: legacy ? str(c.text) : '',
    legacy,
  }
}

export function fieldValue(profile: CharacterProfile, key: BuiltinKey): string {
  return profile.fields.find((f) => f.builtin === key)?.value ?? ''
}

export function themeColor(profile: CharacterProfile): string {
  const c = fieldValue(profile, 'color')
  return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : DEFAULT_THEME
}

/** 문서 제목 (= 캐릭터 이름, 비면 '이름 없는 캐릭터') */
export function characterTitle(profile: CharacterProfile): string {
  return fieldValue(profile, 'name').trim() || UNNAMED_CHARACTER
}

export function summarize(view: Pick<CharacterView, 'profile' | 'scenarios' | 'rules'>): CharacterSummary {
  return {
    name: fieldValue(view.profile, 'name').trim(),
    saying: fieldValue(view.profile, 'saying').trim(),
    thumb: view.profile.thumb,
    color: themeColor(view.profile),
    scenarios: view.scenarios.length,
    rules: view.rules,
    ruleColors: ruleChipColors(view),
  }
}

/** 룰 이름 맞추기 (띄어쓰기 · 대소문자 무시) */
export const ruleKeyOf = (name: string) => name.replace(/\s+/g, '').toLowerCase()

/**
 * 룰 칩 색 (2026-12-11): 그 캐릭터의 인적사항 팔레트(고른 색 1~5, 없으면 테마색)를 룰마다 돌아가며.
 * 순서는 시트의 룰 → 시나리오 기록의 룰(먼저 적은 기록부터), 같은 룰은 늘 같은 색 — 목록 · 시나리오 기록이 같다.
 */
export function ruleChipColors(view: Pick<CharacterView, 'profile' | 'scenarios' | 'rules'>): Record<string, string> {
  const colors = view.profile.palette.length ? view.profile.palette : [themeColor(view.profile)]
  const out: Record<string, string> = {}
  let i = 0
  // 기록은 새것이 앞에 붙으므로 뒤에서부터(먼저 적은 기록부터) — 기록을 더해도 이미 있던 룰의 색은 그대로
  for (const name of [...view.rules, ...[...view.scenarios].reverse().map((x) => x.rule)]) {
    const key = ruleKeyOf(name)
    if (!key || key in out) continue
    out[key] = colors[i % colors.length]
    i += 1
  }
  return out
}

/** 룰 칩 꾸밈: 옅은 바탕 · 테두리 · 잘 보이게 고친 글자 (라이트 · 다크) — CSS .rule-chip-color 가 쓴다 */
export function ruleChipVars(hex: string): Record<string, string> {
  const c = hexToRgb(/^#[0-9a-f]{6}$/i.test(hex) ? hex : DEFAULT_THEME)
  const bgL = rgbToHex(mix(c, [255, 255, 255], 0.86))
  const bgD = rgbToHex(mix(c, [35, 35, 35], 0.75))
  return {
    '--rc-bg-l': bgL,
    '--rc-line-l': rgbToHex(mix(c, [255, 255, 255], 0.6)),
    '--rc-text-l': readableOn(hex, bgL),
    '--rc-bg-d': bgD,
    '--rc-line-d': rgbToHex(mix(c, [35, 35, 35], 0.45)),
    '--rc-text-d': readableOn(hex, bgD),
  }
}

/**
 * 시트 저장 값: 예전 항목(ruleKey 없음)은 제자리에 그대로, 있는 시트는 저장 값의 모르는 키를 살려 덮고,
 * 새 시트는 뒤에 붙인다. 보기에서 빠진 시트는 지운다 (4-3 의 시트 지우기).
 */
function mergeSheets(rawSheets: unknown[], sheets: CharacterSheet[]): unknown[] {
  const byId = new Map(sheets.map((s) => [s.id, s]))
  const used = new Set<string>()
  const out: unknown[] = []
  for (const r of rawSheets) {
    const o = obj(r)
    const id = str(o.id)
    if (!id || !str(o.ruleKey)) {
      out.push(r)
      continue
    }
    const s = byId.get(id)
    if (!s) continue
    used.add(id)
    const rawVersions = new Map((Array.isArray(o.versions) ? o.versions : []).map((v) => [str(obj(v).id), obj(v)]))
    out.push({ ...o, ...s, versions: s.versions.map((v) => ({ ...(rawVersions.get(v.id) ?? {}), ...v })) })
  }
  for (const s of sheets) if (!used.has(s.id)) out.push(s)
  return out
}

/**
 * 보기를 저장 값으로. 예전 저장 값(raw)의 모르는 키(예전 text 등)는 그대로 둔다.
 * sheets 를 넘기면 시트도 저장한다 (안 넘기면 저장 값 그대로). summary 는 늘 다시 만든다.
 */
export function characterContent(
  raw: unknown,
  view: Pick<CharacterView, 'profile' | 'scenarios' | 'rules'> & { sheets?: CharacterSheet[] },
): DocumentContent {
  const base = obj(raw)
  const rawSheets = Array.isArray(base.sheets) ? base.sheets : []
  const sheets = view.sheets ? mergeSheets(rawSheets, view.sheets) : null
  const rules = sheets ? ruleNames(sheets) : view.rules
  return {
    ...base,
    format: CHARACTER_FORMAT,
    v: CHARACTER_VERSION,
    profile: view.profile,
    scenarios: view.scenarios,
    ...(sheets ? { sheets } : {}),
    summary: summarize({ ...view, rules }),
  } as unknown as DocumentContent
}

/** 빈 새 캐릭터 */
export function newCharacterContent(): DocumentContent {
  return characterContent({}, { profile: defaultProfile(''), scenarios: [], rules: [] })
}

/** 목록에 온 summary (content->summary) 읽기 */
export function readSummary(raw: unknown, title: string): CharacterSummary {
  const s = obj(raw)
  const rules = Array.isArray(s.rules) ? s.rules.filter((r): r is string => typeof r === 'string') : []
  const color = str(s.color)
  return {
    name: str(s.name) || (title === UNNAMED_CHARACTER ? '' : title),
    saying: str(s.saying),
    thumb: safeImage(str(s.thumb)),
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_THEME,
    scenarios: typeof s.scenarios === 'number' ? s.scenarios : 0,
    rules,
    ruleColors: Object.fromEntries(
      Object.entries(obj(s.ruleColors)).filter((e): e is [string, string] => typeof e[1] === 'string' && /^#[0-9a-f]{6}$/i.test(e[1])),
    ),
  }
}

/** 목록 행(DocumentSummary)의 캐릭터 요약 */
export function characterSummaryOf(doc: Pick<DocumentSummary, 'summary' | 'title'>): CharacterSummary {
  return readSummary(doc.summary, doc.title)
}

/** 그림 주소는 우리가 만든 data URL(이미지) 이나 https 주소만 */
export function safeImage(src: string): string {
  if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(src)) return src
  return isWebUrl(src) && src.startsWith('https://') ? src : ''
}

export function isWebUrl(v: string): boolean {
  try {
    const url = new URL(v)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

// ---------- 인적사항 편집 ----------

export function setFieldValue(profile: CharacterProfile, id: string, value: string): CharacterProfile {
  return { ...profile, fields: profile.fields.map((f) => (f.id === id ? { ...f, value } : f)) }
}

export function setFieldLabel(profile: CharacterProfile, id: string, label: string): CharacterProfile {
  return { ...profile, fields: profile.fields.map((f) => (f.id === id && labelEditable(f) ? { ...f, label } : f)) }
}

/** 추가 칸: 맨 아래 한 줄로 (외부 링크는 이름 '외부 링크' · 대체 텍스트 칸과 함께, 2026-12-11) */
export function addField(profile: CharacterProfile, kind: 'line' | 'text' | 'link'): { profile: CharacterProfile; id: string } {
  const id = newId('f')
  const field: ProfileField = kind === 'link' ? { id, label: '외부 링크', kind, value: '', text: '' } : { id, label: '새 칸', kind, value: '' }
  return { id, profile: { ...profile, fields: [...profile.fields, field], rows: [...profile.rows, [id]] } }
}

/** 외부 링크 칸의 대체 텍스트 */
export function setLinkText(profile: CharacterProfile, id: string, text: string): CharacterProfile {
  return { ...profile, fields: profile.fields.map((f) => (f.id === id && f.kind === 'link' ? { ...f, text } : f)) }
}

/** 외부 링크로 열 주소 (http · https, 내 컴퓨터 · 내부망 주소는 열지 않음). 쓸 수 없으면 '' */
export function linkHref(field: Pick<ProfileField, 'kind' | 'value'>): string {
  const v = field.value.trim()
  return field.kind === 'link' && isWebUrl(v) && !isPrivateUrl(v) ? v : ''
}

/** 표정 추가 (최대 10개) */
export function addFace(profile: CharacterProfile, image: string, name = ''): CharacterProfile {
  if (!image || profile.faces.length >= MAX_FACES) return profile
  return { ...profile, faces: [...profile.faces, { id: newId('face'), name, image }] }
}

export function updateFace(profile: CharacterProfile, id: string, patch: Partial<Pick<CharacterFace, 'name' | 'image'>>): CharacterProfile {
  return { ...profile, faces: profile.faces.map((f) => (f.id === id ? { ...f, ...patch } : f)) }
}

export function removeFace(profile: CharacterProfile, id: string): CharacterProfile {
  return { ...profile, faces: profile.faces.filter((f) => f.id !== id) }
}

export function removeField(profile: CharacterProfile, id: string): CharacterProfile {
  const field = profile.fields.find((f) => f.id === id)
  if (!field || (field.builtin && LOCKED_FIELDS.has(field.builtin))) return profile
  return {
    ...profile,
    fields: profile.fields.filter((f) => f.id !== id),
    rows: profile.rows.map((row) => row.filter((x) => x !== id)).filter((row) => row.length),
  }
}

export type DropTarget =
  /** 이 줄 위 · 아래에 새 줄로 */
  | { kind: 'row'; row: number; side: 'before' | 'after' }
  /** 이 칸 왼쪽 · 오른쪽에 (같은 줄) */
  | { kind: 'cell'; id: string; side: 'before' | 'after' }

/** 칸 옮기기. 다른 줄이 이미 3칸이면 옮기지 않는다 (그대로 돌려준다) */
export function moveField(profile: CharacterProfile, id: string, target: DropTarget): CharacterProfile {
  const from = profile.rows.findIndex((row) => row.includes(id))
  if (from < 0) return profile
  if (target.kind === 'cell') {
    if (target.id === id) return profile
    // 한마디 옆에는 놓지 못하고, 한마디는 다른 칸 옆에 가지 않는다
    if (SOLO_FIELDS.has(id) || SOLO_FIELDS.has(target.id)) return profile
    const to = profile.rows.findIndex((row) => row.includes(target.id))
    if (to < 0) return profile
    if (to !== from && profile.rows[to].length >= MAX_COLUMNS) return profile
  }
  const rows = profile.rows.map((row) => row.filter((x) => x !== id))
  if (target.kind === 'row') {
    // 빈 줄은 아직 지우지 않았으므로 줄 번호가 그대로 맞다
    rows.splice(target.side === 'before' ? target.row : target.row + 1, 0, [id])
    return { ...profile, rows: rows.filter((row) => row.length) }
  }
  const to = rows.findIndex((row) => row.includes(target.id))
  const pos = rows[to].indexOf(target.id) + (target.side === 'after' ? 1 : 0)
  rows[to].splice(pos, 0, id)
  return { ...profile, rows: rows.filter((row) => row.length) }
}

// ---------- 테마 팔레트 ----------

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex([r, g, b]: number[]): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)

/** 테마색에서 밝은색 → 어두운색 9단계 (가운데가 테마색) */
export function themeShades(color: string): string[] {
  const base = hexToRgb(/^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_THEME)
  const white = [255, 255, 255]
  const black = [0, 0, 0]
  return [0.8, 0.6, 0.4, 0.2]
    .map((t) => rgbToHex(mix(base, white, t)))
    .concat(
      rgbToHex(base),
      [0.2, 0.4, 0.6, 0.8].map((t) => rgbToHex(mix(base, black, t))),
    )
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** 바탕 위에서 잘 보이도록 (대비 4.5 이상이 될 때까지) 어둡게 · 밝게 고친 색. 저장된 테마색은 바꾸지 않는다 */
export function readableOn(color: string, bg: string, min = 4.5): string {
  if (contrastRatio(color, bg) >= min) return color
  const toward = luminance(bg) > 0.5 ? [0, 0, 0] : [255, 255, 255]
  const base = hexToRgb(color)
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = rgbToHex(mix(base, toward, t))
    if (contrastRatio(c, bg) >= min) return c
  }
  return rgbToHex(toward)
}

/** 밝은 색 위에는 진한 글자, 어두운 색 위에는 흰 글자 */
export function inkOn(hex: string): string {
  return contrastRatio('#1a1a1a', hex) >= contrastRatio('#ffffff', hex) ? '#1a1a1a' : '#ffffff'
}

/**
 * 인적사항의 테마색 꾸밈 (2026-11-29): 항목명 · 구분선 · 한마디 왼쪽 선(바탕에 맞춰 대비 보정),
 * 한마디 바탕(라이트는 9단계 중 가장 밝은 색, 다크는 가장 어두운 색).
 * 2026-12-11: 고른 색 1~5 를 차례로 항목명 · 구분선 / 큰 이름 / 한마디 선 / 한마디 바탕 / 저널 · 표정 테두리에 (PALETTE_ROLES).
 * 글자 색(항목명 · 큰 이름)은 바탕에 맞춰 대비 보정, 한마디 바탕을 고르면 한마디 글자는 잘 보이는 쪽.
 * 고르지 않은 자리는 예전 모양 그대로 (큰 이름 · 테두리는 사이트 기본 색 — null).
 */
export function profileAccent(profile: CharacterProfile) {
  const color = themeColor(profile)
  const shades = themeShades(color)
  const [label, name, line, quote, frame] = [0, 1, 2, 3, 4].map((i) => profile.palette[i] ?? null)
  const labelBase = label ?? color
  return {
    light: readableOn(labelBase, '#ffffff'),
    dark: readableOn(labelBase, '#232323'),
    quoteLight: quote ?? shades[0],
    quoteDark: quote ?? shades[8],
    /** 한마디 글자 (바탕을 골랐을 때만) */
    quoteInk: quote ? inkOn(quote) : null,
    /** 한마디 왼쪽 선 (골랐을 때만 — 아니면 항목명 색) */
    line: line,
    nameLight: name ? readableOn(name, '#fafafa') : null,
    nameDark: name ? readableOn(name, '#1a1a1a') : null,
    frame: frame,
  }
}

/** 색 직접 추가 (최대 6개, 같은 색은 한 번만) */
export function addCustomColor(profile: CharacterProfile, hex: string): CharacterProfile {
  const color = hex.toLowerCase()
  if (!/^#[0-9a-f]{6}$/.test(color) || profile.customColors.includes(color) || profile.customColors.length >= MAX_CUSTOM_COLORS) return profile
  return { ...profile, customColors: [...profile.customColors, color] }
}

/** 직접 추가한 색 지우기 (시트 색으로 골랐으면 거기서도 뺀다) */
export function removeCustomColor(profile: CharacterProfile, hex: string): CharacterProfile {
  return { ...profile, customColors: profile.customColors.filter((c) => c !== hex), palette: profile.palette.filter((c) => c !== hex) }
}

/** 팔레트에서 색 고르기 / 빼기 (최대 5개, 고른 순서) */
export function togglePalette(profile: CharacterProfile, color: string): CharacterProfile {
  const has = profile.palette.includes(color)
  if (!has && profile.palette.length >= MAX_PALETTE) return profile
  return { ...profile, palette: has ? profile.palette.filter((c) => c !== color) : [...profile.palette, color] }
}

// ---------- 룰 칩 색 ----------

/** 룰 칩 색 수 (tokens.css 의 --chip-r1~8) */
export const RULE_TONES = 8

/** 레퍼런스 룰은 서로 다른 색으로 고정 (이름이 이것으로 시작하면) */
const RULE_TONE_PRESETS: [string, number][] = [
  ['인세인', 1],
  ['스트라토샤우트', 2],
  ['시노비가미', 4],
  ['크툴루', 6],
  ['더블크로스', 7],
  ['마기카로기아', 8],
]

/**
 * 룰 이름 → 색 번호 1~8 (대소문자 · 띄어쓰기를 무시하고 같은 이름이면 늘 같은 색, 2026-11-29).
 * 레퍼런스 룰 6종은 고정 색, 그 밖은 이름으로 정한다
 */
export function ruleTone(rule: string): number {
  const key = rule.toLowerCase().replace(/\s+/g, '')
  const preset = RULE_TONE_PRESETS.find(([name]) => key.startsWith(name))
  if (preset) return preset[1]
  let h = 0
  for (const ch of key) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return (h % RULE_TONES) + 1
}

// ---------- 시나리오 기록 ----------

export function emptyScenario(): ScenarioRecord {
  return { id: newId('s'), title: '', rule: '', start: '', end: '', growth: '', link: '' }
}

/** 시작일 최신순 (시작일이 없는 기록은 맨 위) */
export function sortScenarios(list: ScenarioRecord[]): ScenarioRecord[] {
  return [...list].sort((a, b) => {
    if (!a.start !== !b.start) return a.start ? 1 : -1
    return b.start.localeCompare(a.start)
  })
}

// ---------- 시트 색 ----------

/**
 * 시트 색 1~5 (룰 CSS 의 var(--sheet-1) ~ var(--sheet-5)): 인적사항에서 고른 순서대로,
 * 고르지 않은 자리는 테마색 단계에서 (테마색 · 진한 색 · 옅은 색 · 더 진한 색 · 가장 옅은 색)
 */
export function sheetColors(profile: CharacterProfile): string[] {
  const shades = themeShades(themeColor(profile))
  const fallback = [shades[4], shades[6], shades[2], shades[7], shades[0]]
  return fallback.map((c, i) => profile.palette[i] ?? c)
}
