/**
 * 계정에 등록한 룰 파일 (rule_files 표, 마이그레이션 0003 — 4-2, 2026-11-29).
 * 목록은 가벼운 칸만 한 번 받아 두고 여러 화면이 함께 쓴다. 틀 · CSS 는 시트를 열 때 룰마다 받는다.
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useAuth } from '../../lib/auth/context'
import type { Json } from '../../lib/database.types'
import { RepositoryError } from '../../lib/documents'
import type { FolioClient } from '../../lib/supabase'
import { ruleTone } from '../character/model'
import type { RuleManifest, RulePackage } from './ruleFile'
import { QUOTA_MESSAGE, isQuotaError, notifyQuotaFull } from '../../lib/storageQuota'

export interface RuleFileMeta {
  id: string
  key: string
  name: string
  version: number
  color: number
  created_at: string
  updated_at: string
}

export interface RuleFileFull extends RuleFileMeta {
  manifest: RuleManifest
  template: string
  styles: string
}

const META = 'id, rule_key, name, file_version, color, created_at, updated_at'

type MetaRow = { id: string; rule_key: string; name: string; file_version: number; color: number; created_at: string; updated_at: string }
const toMeta = (r: MetaRow): RuleFileMeta => ({
  id: r.id,
  key: r.rule_key,
  name: r.name,
  version: r.file_version,
  color: r.color,
  created_at: r.created_at,
  updated_at: r.updated_at,
})

function fail(error: { message: string; code?: string }): never {
  if (isQuotaError(error)) {
    notifyQuotaFull()
    throw new RepositoryError(QUOTA_MESSAGE, error.code)
  }
  if (error.code === '54000') throw new RepositoryError('룰 파일은 50개까지 등록할 수 있어요.', error.code)
  // 시트 닫기 (0009): 관리자가 아니면 새로 등록 · 바꾸기를 서버가 막는다
  if (error.code === '42501') throw new RepositoryError('지금은 룰 파일을 등록할 수 없어요.', error.code)
  throw new RepositoryError(error.message, error.code)
}

export function createRuleRepository(client: FolioClient) {
  const table = () => client.from('rule_files')
  return {
    async list(): Promise<RuleFileMeta[]> {
      const { data, error } = await table().select(META).order('name', { ascending: true })
      if (error) fail(error)
      return ((data ?? []) as MetaRow[]).map(toMeta)
    },
    async get(key: string): Promise<RuleFileFull | null> {
      const { data, error } = await table().select('*').eq('rule_key', key).maybeSingle()
      if (error) fail(error)
      if (!data) return null
      return { ...toMeta(data), manifest: data.manifest as unknown as RuleManifest, template: data.template, styles: data.styles }
    },
    /** 같은 키가 있으면 그 행을 새 파일로 바꾸고, 없으면 새로 넣는다 */
    async save(pkg: RulePackage, color: number, existingId?: string): Promise<RuleFileMeta> {
      const body = {
        name: pkg.manifest.name,
        file_version: pkg.manifest.version,
        color,
        manifest: pkg.manifest as unknown as { [key: string]: Json | undefined },
        template: pkg.template,
        styles: pkg.styles,
      }
      const { data, error } = existingId
        ? await table().update(body).eq('id', existingId).select(META).single()
        : await table()
            .insert({ ...body, rule_key: pkg.manifest.key })
            .select(META)
            .single()
      if (error) fail(error)
      return toMeta(data as MetaRow)
    },
    async setColor(id: string, color: number): Promise<void> {
      const { error } = await table().update({ color }).eq('id', id)
      if (error) fail(error)
    },
    async remove(id: string): Promise<void> {
      const { error } = await table().delete().eq('id', id)
      if (error) fail(error)
    },
  }
}

export type RuleRepository = ReturnType<typeof createRuleRepository>

// ---------- 화면 사이에서 함께 쓰는 목록 ----------

type ListState = { status: 'loading' | 'ready' | 'error'; rules: RuleFileMeta[] }

interface Store {
  repo: RuleRepository
  state: ListState
  listeners: Set<() => void>
  loading: Promise<void> | null
  full: Map<string, Promise<RuleFileFull | null>>
}

/** 클라이언트 · 사용자마다 따로 (로그아웃 뒤 다른 계정의 목록이 남지 않게) */
const stores = new WeakMap<FolioClient, Map<string, Store>>()

function storeFor(client: FolioClient, userId: string): Store {
  let byUser = stores.get(client)
  if (!byUser) {
    byUser = new Map()
    stores.set(client, byUser)
  }
  let s = byUser.get(userId)
  if (!s) {
    s = { repo: createRuleRepository(client), state: { status: 'loading', rules: [] }, listeners: new Set(), loading: null, full: new Map() }
    byUser.set(userId, s)
  }
  return s
}

function setState(s: Store, state: ListState) {
  s.state = state
  s.listeners.forEach((l) => l())
}

function load(s: Store, force = false): Promise<void> {
  if (s.loading && !force) return s.loading
  const p = s.repo
    .list()
    .then((rules) => setState(s, { status: 'ready', rules }))
    .catch(() => setState(s, { status: 'error', rules: s.state.rules }))
  s.loading = p
  return p
}

const EMPTY: ListState = { status: 'ready', rules: [] }

/** 내 룰 파일 목록 (로그인 화면 아래에서) */
export function useRuleFiles() {
  const { client, user } = useAuth()
  const store = client && user ? storeFor(client, user.id) : null
  const subscribe = useCallback(
    (cb: () => void) => {
      if (!store) return () => undefined
      store.listeners.add(cb)
      return () => store.listeners.delete(cb)
    },
    [store],
  )
  const state = useSyncExternalStore(subscribe, () => store?.state ?? EMPTY)
  useEffect(() => {
    if (store) void load(store)
  }, [store])
  return useMemo(() => {
    const reload = () => (store ? load(store, true) : Promise.resolve())
    return {
      status: state.status,
      rules: state.rules,
      reload,
      /** 룰 파일 전체 (틀 · CSS) — 같은 키는 한 번만 받는다 */
      getFull(key: string): Promise<RuleFileFull | null> {
        if (!store) return Promise.resolve(null)
        let p = store.full.get(key)
        if (!p) {
          p = store.repo.get(key)
          p.catch(() => store.full.delete(key))
          store.full.set(key, p)
        }
        return p
      },
      async save(pkg: RulePackage, color: number, existingId?: string) {
        if (!store) throw new Error('로그인이 필요해요.')
        const meta = await store.repo.save(pkg, color, existingId)
        store.full.delete(meta.key)
        await reload()
        return meta
      },
      async setColor(id: string, color: number) {
        if (!store) return
        await store.repo.setColor(id, color)
        await reload()
      },
      async remove(rule: RuleFileMeta) {
        if (!store) return
        await store.repo.remove(rule.id)
        store.full.delete(rule.key)
        await reload()
      },
    }
  }, [state, store])
}

const norm = (name: string) => name.toLowerCase().replace(/\s+/g, '')

/** 룰 이름의 칩 색: 등록한 룰 파일이면 그 색, 아니면 이름으로 정한 색 */
export function toneFor(name: string, rules: RuleFileMeta[]): number {
  const n = norm(name)
  return rules.find((r) => norm(r.name) === n)?.color ?? ruleTone(name)
}

/** 새로 등록할 룰의 처음 색: 룰 파일이 정한 색, 없으면 이름으로 */
export function defaultTone(manifest: Pick<RuleManifest, 'name' | 'color'>): number {
  return manifest.color ?? ruleTone(manifest.name)
}
