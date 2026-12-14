import type { Json } from '../../../lib/database.types'
import type { DocumentContent } from '../../../lib/documents'
import { readEpubInfo, type EpubInfo } from '../epub/epubInfo'
import { isStyledEditable } from './styledText'
import { readFaces, type Face } from '../faces'

/**
 * Roll20 채팅 로그 (documents.type = 'log' 의 content).
 * 원본 파일은 서버에 저장하지 않는다 — 불러올 때 정리한 편집본만 이 형식으로 저장한다.
 *
 * - 수정할 수 있는 메시지(글자·줄바꿈·굵게·기울임만 있는 대사)는 `text` 로 저장한다 (*기울임* **굵게**, 줄바꿈 \n).
 * - 그 밖의 메시지(시트 판정·주사위·인라인 굴림·꾸민 글자·이미지)는 정리(DOMPurify)한 `html` 로 저장한다.
 *   꾸민 글자 · 판정 · 시트 판정 템플릿은 꾸밈을 둔 채 글자 · 숫자만 고칠 수 있다(`styledText.ts`, 판정은 2026-12-12 부터).
 */
export const ROLL20_LOG_FORMAT = 'roll20-log'
export const ROLL20_LOG_VERSION = 1

export type MessageKind = 'general' | 'desc' | 'emote' | 'whisper' | 'roll' | 'hidden'

export interface LogMessage {
  id: string
  kind: MessageKind
  /** 로그를 저장한 사람 본인의 메시지 (Roll20 의 파란 배경) */
  you?: boolean
  /** 화자. 서술(desc)·이름 없는 메시지는 비어 있다 */
  speaker?: string
  /** 귓속말 방향: "(From 이름)" / "(To 이름)" */
  whisper?: 'from' | 'to'
  /** GM 에게만 보이는 굴림(/gr): Roll20 이 private 로 표시한 판정 결과 */
  private?: boolean
  /** 저널 이미지 주소 (원본 그대로) */
  avatar?: string
  /** Roll20 시간 표시 원문 */
  ts?: string
  /** 수정 가능한 메시지의 글자 */
  text?: string
  /** 수정 불가 메시지의 정리된 HTML */
  html?: string
  /** 고른 표정 id (2026-12-07, 캐릭터 설정의 faces) */
  face?: string
}

export interface CharacterSetting {
  /** 표시 이름 (예전 버전에서 바꾼 이름 — 화면에서는 더 이상 바꾸지 않지만 저장된 값은 반영한다) */
  name?: string
  /** 이름 색 (#rrggbb) */
  color?: string
  /** 메시지 배경색 (#rrggbb) */
  bg?: string
  /** 대사 색 (#rrggbb) */
  text?: string
  /** 저널 (웹 주소, 또는 불러온 이미지를 줄인 data:image 주소) */
  avatar?: string
  /** 이 캐릭터의 메시지를 숨김 */
  hidden?: boolean
  /** desc 서술 전용: false 면 기울임을 끈다 (없거나 true 면 Roll20 기본 기울임) */
  italic?: boolean
  /** 표정 (2026-12-07): 메시지마다 골라 저널을 바꾼다 */
  faces?: Face[]
}

export type AvatarShape = 'square' | 'circle' | 'none'

export interface LogOptions {
  /** "This message has been hidden." 메시지를 빼고 보여 준다 */
  removeHidden: boolean
  /** 예전 '귓속말 숨기기' (지금은 캐릭터 목록의 귓속말 항목 › 메시지 숨기기. 켜 둔 예전 로그도 그대로 숨긴다) */
  hideWhispers: boolean
  /** /r 굴림과 시트 판정 메시지를 숨김 */
  hideRolls: boolean
  /** 같은 사람이 이어 말하면 이름·저널을 한 번만 */
  collapseNames: boolean
  showTime: boolean
  avatarShape: AvatarShape
  /** 내 메시지 배경: Roll20 기본(파랑) / 다른 사람과 같게 */
  myBg: 'roll20' | 'same'
  divider: boolean
}

export interface Roll20LogContent {
  format: typeof ROLL20_LOG_FORMAT
  v: typeof ROLL20_LOG_VERSION
  messages: LogMessage[]
  characters: Record<string, CharacterSetting>
  options: LogOptions
  /** 캠페인 시트의 롤템플릿 CSS (저장 파일에 들어 있을 때만) */
  sheetCss: string
  /** 확장 프로그램이 입힌 메시지·판정 표 꾸밈 (찾았을 때만) */
  extCss: string
  /**
   * 예전에 감지하거나 입력한 룰 이름. 룰 인식은 없앴다(2026-11-29) — 새로 저장하지 않고 화면에도 보이지 않지만,
   * 이미 저장된 값은 지우지 않고 그대로 둔다
   */
  rule?: string
  source?: { name?: string; importedAt: string }
  /** 전자책 저장 창에 적은 날짜 · 룰 (2026-12-14) */
  epub?: EpubInfo
}

export const defaultLogOptions: LogOptions = {
  removeHidden: true,
  hideWhispers: false,
  hideRolls: false,
  collapseNames: true,
  showTime: false,
  avatarShape: 'square',
  myBg: 'roll20',
  divider: true,
}

export const HEX = /^#[0-9a-f]{6}$/i

const KINDS = new Set<MessageKind>(['general', 'desc', 'emote', 'whisper', 'roll', 'hidden'])

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function isRoll20Log(content: DocumentContent | null | undefined): boolean {
  return isObject(content) && content.format === ROLL20_LOG_FORMAT && Array.isArray(content.messages)
}

const str = (value: unknown) => (typeof value === 'string' ? value : undefined)

function readMessage(raw: unknown, index: number): LogMessage | null {
  if (!isObject(raw)) return null
  const kind = KINDS.has(raw.kind as MessageKind) ? (raw.kind as MessageKind) : 'general'
  const message: LogMessage = { id: str(raw.id) ?? `m-${index}`, kind }
  if (raw.you === true) message.you = true
  const speaker = str(raw.speaker)
  if (speaker) message.speaker = speaker
  if (raw.whisper === 'from' || raw.whisper === 'to') message.whisper = raw.whisper
  if (raw.private === true) message.private = true
  const avatar = str(raw.avatar)
  if (avatar) message.avatar = avatar
  const ts = str(raw.ts)
  if (ts) message.ts = ts
  const face = str(raw.face)
  if (face) message.face = face
  const text = str(raw.text)
  const html = str(raw.html)
  if (text !== undefined) message.text = text
  else message.html = html ?? ''
  return message
}

function readCharacter(raw: unknown): CharacterSetting {
  if (!isObject(raw)) return {}
  const setting: CharacterSetting = {}
  const name = str(raw.name)
  if (name !== undefined) setting.name = name
  for (const key of ['color', 'bg', 'text'] as const) {
    const value = str(raw[key])
    if (value && HEX.test(value)) setting[key] = value
  }
  const avatar = str(raw.avatar)
  if (avatar !== undefined) setting.avatar = avatar
  if (raw.hidden === true) setting.hidden = true
  if (raw.italic === false) setting.italic = false
  const faces = readFaces(raw.faces)
  if (faces) setting.faces = faces
  return setting
}

function readOptions(raw: unknown): LogOptions {
  const o = isObject(raw) ? raw : {}
  const bool = (key: keyof LogOptions) => (typeof o[key] === 'boolean' ? (o[key] as boolean) : (defaultLogOptions[key] as boolean))
  return {
    removeHidden: bool('removeHidden'),
    hideWhispers: bool('hideWhispers'),
    hideRolls: bool('hideRolls'),
    collapseNames: bool('collapseNames'),
    showTime: bool('showTime'),
    divider: bool('divider'),
    avatarShape: o.avatarShape === 'circle' || o.avatarShape === 'none' ? o.avatarShape : 'square',
    myBg: o.myBg === 'same' ? 'same' : 'roll20',
  }
}

/** 저장된 값을 검사·정규화한 보기 (화면·출력용 — 저장하지 않는다) */
export function resolveLog(stored: DocumentContent): Roll20LogContent {
  const raw = isObject(stored) ? stored : {}
  const messages = (Array.isArray(raw.messages) ? raw.messages : [])
    .map((m, i) => readMessage(m, i))
    .filter((m): m is LogMessage => m !== null)
  const characters: Record<string, CharacterSetting> = {}
  if (isObject(raw.characters))
    for (const [key, value] of Object.entries(raw.characters)) characters[key] = readCharacter(value)
  const source = isObject(raw.source)
    ? { name: str(raw.source.name), importedAt: str(raw.source.importedAt) ?? '' }
    : undefined
  return {
    format: ROLL20_LOG_FORMAT,
    v: ROLL20_LOG_VERSION,
    messages,
    characters,
    options: readOptions(raw.options),
    sheetCss: str(raw.sheetCss) ?? '',
    extCss: str(raw.extCss) ?? '',
    ...(str(raw.rule) !== undefined ? { rule: str(raw.rule) } : {}),
    ...(source ? { source } : {}),
    ...(readEpubInfo(raw.epub) ? { epub: readEpubInfo(raw.epub) } : {}),
  }
}

/** 보기 → 새 문서의 content JSON (undefined 값은 넣지 않는다) */
export function serializeLog(content: Roll20LogContent): DocumentContent {
  return JSON.parse(JSON.stringify(content)) as { [key: string]: Json | undefined }
}

/** 수정 가능한 메시지인가 (text 로 저장된 메시지, 또는 꾸밈은 두고 글자만 고치는 꾸민 글자 메시지) */
export const isEditable = (message: LogMessage) => message.text !== undefined || isStyledEditable(message)

/** 저널·이미지 주소가 다른 사람도 볼 수 있는 웹 주소인가 (PC 폴더 경로가 아닌가) */
export function isWebUrl(url: string | undefined): boolean {
  return !!url && /^(https?:)?\/\//i.test(url.trim())
}

/** PC 폴더 경로 같은 링크인가 (웹 주소 · 페이지 안 # · mailto 가 아님) — 사이트에서 열면 없는 페이지 (2026-12-07) */
export function isLocalLink(href: string): boolean {
  const h = href.trim()
  return !!h && !isWebUrl(h) && !/^(#|mailto:)/i.test(h)
}

/** 저널로 쓸 수 있는 주소인가: 웹 주소, 또는 불러온 이미지(data:image) */
export function isUsableAvatar(url: string | undefined): boolean {
  return isWebUrl(url) || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(url?.trim() ?? '')
}

/** 룰 이름 후보 (룰 칸의 자동 완성) */

/** 캐릭터 설정에서 desc 서술 메시지 전체를 가리키는 열쇠 (배경색·대사색만) */
export const DESC_KEY = '__desc__'

/** 캐릭터 설정에서 귓속말 전체(/w 귓속말 + /gr GM 굴림)를 가리키는 열쇠. 캐릭터 설정보다 우선한다 */
export const WHISPER_KEY = '__whisper__'

/** 귓속말 묶음에 드는 메시지: /w 귓속말, /gr GM 굴림(private 표시 또는 (To …)/(From …) 머리의 판정) */
export const isWhisperGroup = (m: LogMessage) => m.kind === 'whisper' || (m.kind === 'roll' && (m.private === true || !!m.whisper))

/** 귓속말을 숨기는가 (귓속말 항목의 메시지 숨기기, 또는 예전 '귓속말 숨기기' 설정) */
export const whispersHidden = (content: Roll20LogContent) => !!content.characters[WHISPER_KEY]?.hidden || content.options.hideWhispers

/** 캐릭터 설정 열쇠별로 실제 적용할 색: 귓속말 묶음이면 귓속말 설정이 캐릭터 설정보다 우선 (고르지 않은 색은 캐릭터 설정) */
export function effectiveSetting(content: Roll20LogContent, m: LogMessage): Pick<CharacterSetting, 'color' | 'bg' | 'text'> {
  const own = (m.kind === 'desc' || m.kind === 'emote' ? content.characters[DESC_KEY] : m.speaker ? content.characters[m.speaker] : undefined) ?? {}
  if (!isWhisperGroup(m)) return { color: own.color, bg: own.bg, text: own.text }
  const w = content.characters[WHISPER_KEY] ?? {}
  return { color: w.color ?? own.color, bg: w.bg ?? own.bg, text: w.text ?? own.text }
}

/** 화자 목록 (메시지 수 순) */
export function speakersOf(content: Roll20LogContent): { speaker: string; count: number; avatar?: string }[] {
  const map = new Map<string, { count: number; avatar?: string }>()
  for (const m of content.messages) {
    if (!m.speaker) continue
    const entry = map.get(m.speaker) ?? { count: 0 }
    entry.count += 1
    if (!entry.avatar && m.avatar) entry.avatar = m.avatar
    map.set(m.speaker, entry)
  }
  return [...map.entries()].map(([speaker, v]) => ({ speaker, ...v })).sort((a, b) => b.count - a.count)
}

/**
 * 직접 입력한 화자 이름 → 실제로 쓸 화자. 앞뒤 공백은 빼고, 기존 캐릭터와 대소문자만 다르면 그 캐릭터의 이름으로 맞춘다
 * (이름 · 바꾼 표시 이름 모두 비교). 없으면 입력한 이름 그대로 (새 캐릭터). 빈 이름이면 null.
 */
export function resolveTypedSpeaker(content: Roll20LogContent, typed: string): string | null {
  const name = typed.trim()
  if (!name) return null
  const lower = name.toLowerCase()
  for (const { speaker } of speakersOf(content)) {
    const shown = content.characters[speaker]?.name?.trim()
    if (speaker.toLowerCase() === lower || (shown && shown.toLowerCase() === lower)) return speaker
  }
  return name
}

