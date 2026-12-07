import { isUsableAvatar } from './roll20/model'

/**
 * 캐릭터 표정 (2026-12-07, Roll20 · 코코포리아 로그 공통).
 * 캐릭터 설정의 `faces` 에 표정마다 id · 이름 · 저널을 두고, 메시지에는 표정 id(`face`)만 적는다
 * — 표정 이름을 바꿔도 메시지와의 연결은 그대로. 표정이 지워졌거나 저널이 없으면 기본 저널로 보인다
 * (메시지에 적힌 표정 id 는 사용자가 다른 표정을 고를 때까지 지우지 않는다).
 */
export interface Face {
  id: string
  /** 표정 이름 (비어 있으면 화면에서 "표정 n") */
  name: string
  /** 저널 (웹 주소, 또는 불러온 이미지를 줄인 data:image 주소) */
  avatar?: string
}

/** 캐릭터 한 명의 표정 수 한도 */
export const FACE_MAX = 20

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** 저장된 faces 읽기 (id 가 없거나 겹치는 표정은 뺀다). 표정이 없으면 undefined */
export function readFaces(raw: unknown): Face[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const seen = new Set<string>()
  const faces: Face[] = []
  for (const item of raw) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue
    seen.add(item.id)
    const face: Face = { id: item.id, name: typeof item.name === 'string' ? item.name : '' }
    if (typeof item.avatar === 'string' && item.avatar) face.avatar = item.avatar
    faces.push(face)
  }
  return faces.length ? faces : undefined
}

let seq = 0
export const newFaceId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`

/** 드롭다운 · 패널에 보일 이름 */
export const faceLabel = (face: Face, index: number) => face.name.trim() || `표정 ${index + 1}`

interface WithFaces {
  avatar?: string
  faces?: Face[]
}

/** 메시지가 고른 표정 (지워진 표정이면 없음) */
export function activeFace(setting: WithFaces | undefined, faceId: string | undefined): Face | undefined {
  if (!faceId || !setting?.faces) return undefined
  return setting.faces.find((f) => f.id === faceId)
}

/** 이 메시지의 사용자 저널: 고른 표정의 저널, 없으면 캐릭터 기본 저널 */
export function faceAvatar(setting: WithFaces | undefined, faceId: string | undefined): string | undefined {
  const face = activeFace(setting, faceId)
  const own = face?.avatar?.trim()
  if (own && isUsableAvatar(own)) return own
  return setting?.avatar
}

/** 연속 이름 정리에서 비교할 표정 (지워진 표정은 기본과 같다) */
export const faceKey = (setting: WithFaces | undefined, faceId: string | undefined) => activeFace(setting, faceId)?.id ?? ''
