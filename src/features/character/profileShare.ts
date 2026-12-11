/**
 * 캐릭터 인적사항 공유 (2026-12-11 · 마이그레이션 0010 shared_profiles).
 * 캐릭터마다 링크 하나, 사본 없음 — 링크는 늘 지금 저장된 인적사항(이름 · 저널 · 표정 · 칸)을 보여 준다.
 * 캐릭터 시트 · 시나리오 기록은 보이지 않는다. 비로그인은 get_shared_profile(id) 로 한 건만 본다.
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth/context'
import { RepositoryError } from '../../lib/documents'
import type { FolioClient } from '../../lib/supabase'

export interface ProfileShareRow {
  id: string
  document_id: string
  created_at: string
}

const META = 'id, document_id, created_at'

function fail(error: { message: string; code?: string }): never {
  if (error.code === '42501') throw new RepositoryError('이 캐릭터를 공유할 수 없어요. 저장한 뒤에 다시 해 주세요.', error.code)
  throw new RepositoryError(error.message, error.code)
}

export function createProfileShareRepository(client: FolioClient) {
  const table = () => client.from('shared_profiles')
  return {
    async get(documentId: string): Promise<ProfileShareRow | null> {
      const { data, error } = await table().select(META).eq('document_id', documentId)
      if (error) fail(error)
      return ((data ?? []) as ProfileShareRow[])[0] ?? null
    },
    async create(documentId: string): Promise<ProfileShareRow> {
      const { data, error } = await table().insert({ document_id: documentId }).select(META).single()
      if (error) fail(error)
      return data as ProfileShareRow
    },
    async remove(id: string): Promise<void> {
      const { error } = await table().delete().eq('id', id)
      if (error) fail(error)
    },
  }
}

export function profileShareUrl(id: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  return `${window.location.origin}${base}/share/character/${id}`
}

export interface SharedProfile {
  name: string
  profile: unknown
  updatedAt: string
}

/** 비로그인 포함: 링크 id 로 인적사항 (없거나 해제 · 휴지통이면 null) */
export async function fetchSharedProfile(client: FolioClient, id: string): Promise<SharedProfile | null> {
  if (!/^[0-9a-f-]{8,64}$/i.test(id)) return null
  const { data, error } = await client.rpc('get_shared_profile', { share_id: id })
  if (error) throw new RepositoryError(error.message, error.code)
  const row = data as { name?: string; profile?: unknown; updated_at?: string } | null
  if (!row || !row.profile || typeof row.profile !== 'object') return null
  return { name: row.name ?? '', profile: row.profile, updatedAt: row.updated_at ?? '' }
}

/** 이 캐릭터의 공유 링크 (인적사항 탭) */
export function useProfileShare(documentId: string | null) {
  const { client } = useAuth()
  const [state, setState] = useState<{ doc: string | null; row: ProfileShareRow | null; status: 'loading' | 'ready' | 'error' }>({
    doc: null,
    row: null,
    status: 'loading',
  })
  useEffect(() => {
    if (!client || !documentId) return
    let alive = true
    createProfileShareRepository(client)
      .get(documentId)
      .then(
        (row) => alive && setState({ doc: documentId, row, status: 'ready' }),
        () => alive && setState({ doc: documentId, row: null, status: 'error' }),
      )
    return () => {
      alive = false
    }
  }, [client, documentId])
  const set = useCallback((row: ProfileShareRow | null) => setState({ doc: documentId, row, status: 'ready' }), [documentId])
  const repo = client ? createProfileShareRepository(client) : null
  return {
    row: state.doc === documentId ? state.row : null,
    status: state.doc === documentId ? state.status : ('loading' as const),
    repo,
    set,
  }
}
