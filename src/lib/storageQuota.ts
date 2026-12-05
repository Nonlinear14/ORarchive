import { useCallback, useEffect, useRef, useState } from 'react'
import type { FolioClient } from './supabase'

/**
 * 내 클라우드 공간 (2026-12-05, 마이그레이션 0006): 계정당 50MB — 문서 · 룰 파일 · 공유 사본 크기의 합(휴지통 포함).
 * 서버가 사용량(storage_usage)을 늘 맞춰 두고, 50MB 를 넘게 되는 저장은 오류 ORQ01 로 막는다
 * (크기가 같거나 줄어드는 수정 · 지우기는 언제나 됨). 막힌 저장은 이 기기(IndexedDB)에 그대로 남는다.
 */
export const QUOTA_CODE = 'ORQ01'
export const QUOTA_BYTES = 50 * 1024 * 1024
/** 이 비율을 넘으면 안내 (사이드바 · 계정 설정) */
export const QUOTA_WARN_RATIO = 0.8
export const QUOTA_MESSAGE = '클라우드 공간(50MB)이 가득 차서 저장하지 못했어요. 쓰지 않는 문서를 지우거나 휴지통을 비운 뒤 다시 저장해 주세요.'

export interface StorageDetail {
  character: number
  log: number
  handout: number
  roll20code: number
  trash: number
  trashCount: number
  rules: number
  shares: number
}

export interface StorageUsage {
  limit: number
  used: number
  detail: StorageDetail | null
}

export const isQuotaError = (error: { code?: string } | null | undefined): boolean => error?.code === QUOTA_CODE

// ---- 가득 참 알림 (저장이 막혔을 때 한 번 띄우는 안내 창) ----
const fullListeners = new Set<() => void>()
export function notifyQuotaFull() {
  fullListeners.forEach((listener) => listener())
  notifyStorageChanged()
}
export function onQuotaFull(listener: () => void): () => void {
  fullListeners.add(listener)
  return () => fullListeners.delete(listener)
}

// ---- 사용량이 바뀌었을 수 있음 (저장 · 지우기 뒤) → 보이는 사용량을 다시 읽는다 ----
const changeListeners = new Set<() => void>()
export function notifyStorageChanged() {
  changeListeners.forEach((listener) => listener())
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`
  const mb = bytes / (1024 * 1024)
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)}MB`
}

export const usageRatio = (usage: StorageUsage): number => (usage.limit > 0 ? usage.used / usage.limit : 0)

const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0

export function parseStorageUsage(raw: unknown): StorageUsage {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const d = o.detail && typeof o.detail === 'object' ? (o.detail as Record<string, unknown>) : null
  return {
    limit: num(o.limit) || QUOTA_BYTES,
    used: num(o.used),
    detail: d
      ? {
          character: num(d.character),
          log: num(d.log),
          handout: num(d.handout),
          roll20code: num(d.roll20code),
          trash: num(d.trash),
          trashCount: num(d.trashCount),
          rules: num(d.rules),
          shares: num(d.shares),
        }
      : null,
  }
}

export async function fetchStorageUsage(client: FolioClient, detail: boolean): Promise<StorageUsage> {
  const { data, error } = await client.rpc('my_storage_usage', { detail })
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return parseStorageUsage(data)
}

/** 휴지통(지운 문서)을 영구히 비운다. 지운 개수 */
export async function emptyTrash(client: FolioClient): Promise<number> {
  const { data, error } = await client.rpc('empty_my_trash')
  if (error) throw new Error(error.message)
  notifyStorageChanged()
  return typeof data === 'number' ? data : 0
}

export type UsageState =
  | { status: 'loading'; usage: null }
  | { status: 'ready'; usage: StorageUsage }
  /** 서버에 0006 마이그레이션이 없거나 읽지 못함 — "준비 중"으로 보여 준다 */
  | { status: 'unavailable'; usage: null }

/** 내 사용량. 저장 · 지우기 알림이 오면(잠깐 모아서) 다시 읽는다 */
export function useStorageUsage(client: FolioClient | null, detail: boolean): UsageState & { reload(): void } {
  const [state, setState] = useState<UsageState>(() => (client ? { status: 'loading', usage: null } : { status: 'unavailable', usage: null }))
  const seq = useRef(0)
  const reload = useCallback(() => {
    if (!client) return
    const mine = ++seq.current
    fetchStorageUsage(client, detail).then(
      (usage) => mine === seq.current && setState({ status: 'ready', usage }),
      () => mine === seq.current && setState({ status: 'unavailable', usage: null }),
    )
  }, [client, detail])

  useEffect(() => {
    reload()
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(reload, 1500)
    }
    changeListeners.add(later)
    window.addEventListener('focus', later)
    return () => {
      clearTimeout(timer)
      changeListeners.delete(later)
      window.removeEventListener('focus', later)
    }
  }, [reload])

  return { ...state, reload }
}
