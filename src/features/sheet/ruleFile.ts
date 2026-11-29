/**
 * 룰 파일 (4-2, 2026-11-29): 운영자가 만든 (암호) ZIP.
 *
 *   rule.json   { "format": "orarchive-rule", "v": 1, "key": "coc7", "name": "…", "version": 1, "color": 6,
 *                 "tables": { "이름": { "match": "exact"|"range", "columns": [...], "rows": [[...]] } },
 *                 "copy": [코코포리아 복사 버튼 — ccfolia.ts] }
 *   sheet.html  시트 틀 (sheetSpec.ts 의 data- 약속)
 *   sheet.css   (선택) 시트 꾸밈 — Shadow DOM 안에서만 쓰인다
 *   images/…    (선택) png · jpg · webp · gif
 *
 * 브라우저에서 풀고 검사 · 정리한 결과만 서버에 저장한다 (암호 · ZIP 원본은 저장하지 않음).
 * ZIP 이 한 폴더 안에 들어 있어도 읽는다.
 */
import type { FileEntry } from '@zip.js/zip.js'
import { readCopyDefs, validateCopyDefs, type CopyDef } from './ccfolia'
import type { RuleTable, Scalar } from './formula'
import { sanitizeCss, sanitizeTemplate, type ImageMap } from './sanitize'
import { analyzeTemplate, KEY_RE, specScope, validateSpec } from './sheetSpec'

export const RULE_FORMAT = 'orarchive-rule'
export const MAX_ZIP_BYTES = 1024 * 1024
const MAX_ENTRIES = 80
const MAX_TEXT_BYTES = 1024 * 1024
const MAX_IMAGE_BYTES = 512 * 1024
const MAX_TABLE_ROWS = 2000
const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }

export interface RuleManifest {
  format: typeof RULE_FORMAT
  v: 1
  key: string
  name: string
  version: number
  /** 기본 칩 색 1~8 (없으면 이름으로) */
  color?: number
  tables: Record<string, RuleTable>
  /** 코코포리아 복사 버튼 (4-3, ccfolia.ts) */
  copy: CopyDef[]
  /** 그 밖의 키는 그대로 보관 */
  [extra: string]: unknown
}

export interface RulePackage {
  manifest: RuleManifest
  template: string
  styles: string
  stats: { fields: number; calcs: number; lists: number }
}

export class RuleFileError extends Error {
  readonly problems: string[]
  constructor(message: string, problems: string[] = []) {
    super(message)
    this.name = 'RuleFileError'
    this.problems = problems
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

function readTables(raw: unknown, problems: string[]): Record<string, RuleTable> {
  const out: Record<string, RuleTable> = {}
  for (const [name, t] of Object.entries(obj(raw))) {
    const table = obj(t)
    if (!KEY_RE.test(name)) {
      problems.push(`표 이름이 올바르지 않아요: "${name}"`)
      continue
    }
    const columns = Array.isArray(table.columns) ? table.columns.filter((c): c is string => typeof c === 'string') : []
    const rows = Array.isArray(table.rows) ? table.rows : []
    if (columns.length === 0) problems.push(`표 ${name}: columns 가 없어요`)
    if (rows.length > MAX_TABLE_ROWS) problems.push(`표 ${name}: 줄이 너무 많아요`)
    const cells: Scalar[][] = rows
      .slice(0, MAX_TABLE_ROWS)
      .map((r) =>
        (Array.isArray(r) ? r : []).map((c) =>
          typeof c === 'number' || typeof c === 'string' || typeof c === 'boolean' ? c : c === null ? '' : String(c),
        ),
      )
    const match = table.match === 'range' ? 'range' : 'exact'
    if (match === 'range' && columns.length < 2) problems.push(`표 ${name}: 구간 표는 최소 두 열(최소 · 최대)이 필요해요`)
    out[name] = { match, columns, rows: cells }
  }
  return out
}

/** rule.json 읽기 (문제가 있으면 RuleFileError) */
export function readManifest(text: string): RuleManifest {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new RuleFileError('rule.json 을 읽지 못했어요 (JSON 형식이 아니에요).')
  }
  const m = obj(raw)
  const problems: string[] = []
  if (m.format !== RULE_FORMAT) problems.push(`format 이 "${RULE_FORMAT}" 가 아니에요`)
  const key = typeof m.key === 'string' ? m.key : ''
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(key)) problems.push('key 는 영어 소문자 · 숫자 · - · _ 로 64자까지예요')
  const name = typeof m.name === 'string' ? m.name.trim() : ''
  if (!name || name.length > 60) problems.push('name 은 1~60자여야 해요')
  const version = typeof m.version === 'number' && Number.isInteger(m.version) && m.version >= 1 && m.version <= 100000 ? m.version : 0
  if (!version) problems.push('version 은 1 이상의 정수여야 해요')
  const color = typeof m.color === 'number' && Number.isInteger(m.color) && m.color >= 1 && m.color <= 8 ? m.color : undefined
  const tables = readTables(m.tables, problems)
  const copy = readCopyDefs(m.copy, problems)
  if (problems.length) throw new RuleFileError('rule.json 에 문제가 있어요.', problems)
  return { ...m, format: RULE_FORMAT, v: 1, key, name, version, ...(color ? { color } : {}), tables, copy }
}

/** 이미 풀린 파일들(경로 → 글자 · data URI)을 검사 · 정리 */
export function buildRulePackage(files: { manifest: string; html: string; css: string; images: ImageMap }): RulePackage {
  const manifest = readManifest(files.manifest)
  if (!files.html.trim()) throw new RuleFileError('sheet.html 이 비어 있어요.')
  const template = sanitizeTemplate(files.html, files.images)
  const styles = sanitizeCss(files.css, files.images)
  const spec = analyzeTemplate(template)
  const problems = [...validateSpec(spec, manifest.tables), ...validateCopyDefs(manifest.copy, specScope(spec, manifest.tables))]
  if (problems.length) throw new RuleFileError('시트 틀에 문제가 있어요.', problems)
  const calcs = spec.calcs.filter((c) => !c.show).length + spec.repeats.reduce((n, r) => n + r.calcs.filter((c) => !c.show).length, 0)
  return {
    manifest,
    template,
    styles,
    stats: { fields: spec.fields.length + spec.repeats.reduce((n, r) => n + r.fields.length, 0), calcs, lists: spec.repeats.length },
  }
}

/** 파일 → 바이트 (FileReader 로도 — 일부 환경의 Blob 에는 arrayBuffer 가 없다) */
function blobBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer().then((b) => new Uint8Array(b))
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer))
    fr.onerror = () => reject(new RuleFileError('파일을 읽지 못했어요.'))
    fr.readAsArrayBuffer(file)
  })
}

function isPasswordError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e)
  return /password|encrypted/i.test(msg)
}

/** ZIP(암호 선택)을 풀어 검사 · 정리한다 */
export async function readRulePackage(file: Blob, password: string): Promise<RulePackage> {
  if (file.size > MAX_ZIP_BYTES) throw new RuleFileError('1MB 를 넘는 룰 파일은 등록할 수 없어요.')
  const zip = await import('@zip.js/zip.js')
  zip.configure({ useWebWorkers: false })
  const reader = new zip.ZipReader(new zip.Uint8ArrayReader(await blobBytes(file)))
  try {
    let entries: Awaited<ReturnType<typeof reader.getEntries>>
    try {
      entries = await reader.getEntries()
    } catch {
      throw new RuleFileError('ZIP 파일이 아니에요. 운영자에게 받은 룰 파일(.zip)을 골라 주세요.')
    }
    const files = entries.filter((e): e is FileEntry => !e.directory && !/(^|\/)(__MACOSX|\.)/.test(e.filename))
    if (files.length > MAX_ENTRIES) throw new RuleFileError('룰 파일 안의 파일이 너무 많아요.')
    const manifestEntry = files.find((e) => /(^|\/)rule\.json$/.test(e.filename) && e.filename.split('/').length <= 2)
    if (!manifestEntry) throw new RuleFileError('룰 파일이 아니에요 (rule.json 이 없어요).')
    const base = manifestEntry.filename.slice(0, manifestEntry.filename.length - 'rule.json'.length)
    const inside = (path: string) => files.find((e) => e.filename === base + path)
    const opts = { password: password || undefined }
    const text = async (path: string, required: boolean): Promise<string> => {
      const entry = inside(path)
      if (!entry) {
        if (required) throw new RuleFileError(`룰 파일에 ${path} 가 없어요.`)
        return ''
      }
      if (entry.uncompressedSize > MAX_TEXT_BYTES) throw new RuleFileError(`${path} 가 너무 커요.`)
      if (entry.encrypted && !password) throw new RuleFileError('암호를 넣어 주세요.')
      try {
        return await entry.getData(new zip.TextWriter(), opts)
      } catch (e) {
        if (isPasswordError(e)) throw new RuleFileError('암호가 맞지 않아요.')
        throw new RuleFileError(`${path} 를 읽지 못했어요.`)
      }
    }
    const manifestText = await text('rule.json', true)
    const html = await text('sheet.html', true)
    const css = await text('sheet.css', false)
    const images: ImageMap = {}
    for (const entry of files) {
      if (!entry.filename.startsWith(`${base}images/`)) continue
      const rel = entry.filename.slice(base.length)
      const ext = rel.split('.').pop()?.toLowerCase() ?? ''
      const mime = IMAGE_TYPES[ext]
      if (!mime) continue
      if (entry.uncompressedSize > MAX_IMAGE_BYTES) throw new RuleFileError(`그림 ${rel} 가 512KB 를 넘어요.`)
      try {
        images[rel] = await entry.getData(new zip.Data64URIWriter(mime), opts)
      } catch (e) {
        if (isPasswordError(e)) throw new RuleFileError('암호가 맞지 않아요.')
        throw new RuleFileError(`그림 ${rel} 를 읽지 못했어요.`)
      }
    }
    return buildRulePackage({ manifest: manifestText, html, css, images })
  } finally {
    await reader.close().catch(() => undefined)
  }
}
