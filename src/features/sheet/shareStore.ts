/**
 * 캐릭터 시트 공유 (4-4, 2026-11-30 · 마이그레이션 0004 shared_sheets).
 * 공유한 순간의 사본(인적사항 + 그 룰 · 그 버전의 시트 + 룰 틀)을 payload 로 저장한다.
 * "지금 내용으로 바꾸기"를 누를 때만 바뀌고, 비로그인은 get_shared_sheet(id) 로 한 건만 본다.
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth/context'
import type { Json } from '../../lib/database.types'
import { RepositoryError } from '../../lib/documents'
import type { FolioClient } from '../../lib/supabase'
import type { CharacterProfile } from '../character/model'
import type { CopyDef } from './ccfolia'
import type { RuleTable } from './formula'
import type { SheetValues } from './sheetSpec'
import { QUOTA_MESSAGE, isQuotaError, notifyQuotaFull } from '../../lib/storageQuota'

export const SHARE_FORMAT = 'orarchive-shared-sheet'

export interface SharePayload {
  format: typeof SHARE_FORMAT
  v: 1
  character: { name: string; profile: CharacterProfile }
  rule: {
    key: string
    name: string
    fileVersion: number
    template: string
    styles: string
    tables: Record<string, RuleTable>
    /** 코코포리아 복사 버튼 (룰 파일 copy) — 공유 페이지에서도 복사 (2026-11-30) */
    copy?: CopyDef[]
  }
  version: { name: string; values: SheetValues }
  /** 시트 색 1~5 */
  colors: string[]
}

export interface ShareRow {
  id: string
  document_id: string
  sheet_id: string
  version_id: string
  created_at: string
  updated_at: string
}

const META = 'id, document_id, sheet_id, version_id, created_at, updated_at'

function fail(error: { message: string; code?: string }): never {
  if (isQuotaError(error)) {
    notifyQuotaFull()
    throw new RepositoryError(QUOTA_MESSAGE, error.code)
  }
  if (error.code === '54000') throw new RepositoryError('공유는 100개까지 만들 수 있어요. 쓰지 않는 공유를 해제해 주세요.', error.code)
  if (error.code === '23514') throw new RepositoryError('시트가 너무 커서 공유할 수 없어요 (3MB 까지).', error.code)
  throw new RepositoryError(error.message, error.code)
}

const asJson = (p: SharePayload) => p as unknown as { [key: string]: Json | undefined }

export function createShareRepository(client: FolioClient) {
  const table = () => client.from('shared_sheets')
  return {
    async listForDocument(documentId: string): Promise<ShareRow[]> {
      const { data, error } = await table().select(META).eq('document_id', documentId)
      if (error) fail(error)
      return (data ?? []) as ShareRow[]
    },
    async create(documentId: string, sheetId: string, versionId: string, payload: SharePayload): Promise<ShareRow> {
      const { data, error } = await table()
        .insert({ document_id: documentId, sheet_id: sheetId, version_id: versionId, payload: asJson(payload) })
        .select(META)
        .single()
      if (error) fail(error)
      return data as ShareRow
    },
    async refresh(id: string, payload: SharePayload): Promise<ShareRow> {
      const { data, error } = await table()
        .update({ payload: asJson(payload) })
        .eq('id', id)
        .select(META)
        .single()
      if (error) fail(error)
      return data as ShareRow
    },
    async remove(id: string): Promise<void> {
      const { error } = await table().delete().eq('id', id)
      if (error) fail(error)
    },
  }
}

/** 공유 링크 주소 */
export function shareUrl(id: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  return `${window.location.origin}${base}/share/${id}`
}

/** 비로그인 포함: 링크 id 로 공유 사본 한 건 (없거나 해제됐으면 null) */
export async function fetchShared(client: FolioClient, id: string): Promise<{ payload: SharePayload; updatedAt: string } | null> {
  if (!/^[0-9a-f-]{8,64}$/i.test(id)) return null
  const { data, error } = await client.rpc('get_shared_sheet', { share_id: id })
  if (error) throw new RepositoryError(error.message, error.code)
  const row = data as { payload?: SharePayload; updated_at?: string } | null
  if (!row?.payload || row.payload.format !== SHARE_FORMAT) return null
  return { payload: row.payload, updatedAt: row.updated_at ?? '' }
}

/** 이 캐릭터의 공유 목록 (시트 탭) */
export function useShares(documentId: string | null) {
  const { client } = useAuth()
  const [state, setState] = useState<{ doc: string | null; rows: ShareRow[]; status: 'loading' | 'ready' | 'error' }>({
    doc: null,
    rows: [],
    status: 'loading',
  })
  useEffect(() => {
    if (!client || !documentId) return
    let alive = true
    createShareRepository(client)
      .listForDocument(documentId)
      .then(
        (rows) => alive && setState({ doc: documentId, rows, status: 'ready' }),
        () => alive && setState({ doc: documentId, rows: [], status: 'error' }),
      )
    return () => {
      alive = false
    }
  }, [client, documentId])
  const load = useCallback(async () => {
    if (!client || !documentId) return
    const rows = await createShareRepository(client).listForDocument(documentId)
    setState({ doc: documentId, rows, status: 'ready' })
  }, [client, documentId])
  const repo = client ? createShareRepository(client) : null
  return {
    rows: state.doc === documentId ? state.rows : [],
    status: state.doc === documentId ? state.status : ('loading' as const),
    reload: load,
    repo,
  }
}
