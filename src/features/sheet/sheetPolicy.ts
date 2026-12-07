import { useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth/context'
import type { FolioClient } from '../../lib/supabase'

/**
 * 캐릭터 시트 새로 만들기 잠금 (2026-12-07, 마이그레이션 0008).
 * 잠겨 있으면 관리자가 아닌 계정은 새 룰의 시트 만들기 · 버전 복사(사본) · 시나리오 기록의 "시트에 반영"(새 버전)을 못 한다.
 * 이미 있는 시트의 수정 · 버전 이름 · 버전 지우기 · 시트 지우기 · 공유 · 코코포 복사는 그대로.
 * 잠금 값은 서버(app_settings.sheet_creation_locked)가 정하고 관리자가 SQL Editor 에서 켜고 끈다.
 * 화면에서만 막는다 (시트는 캐릭터 문서 JSON 안에 있음).
 *
 * - 서버에 0008 이 없으면(함수 없음) 예전처럼 막지 않는다.
 * - 읽는 중이거나 읽지 못하면(오프라인 등) 막아 둔다 (확실할 때만 연다).
 */
export interface SheetPolicy {
  locked: boolean
  admin: boolean
}

export type PolicyState = 'loading' | 'ready' | 'error'

const isMissingFunction = (error: { code?: string } | null) => error?.code === 'PGRST202' || error?.code === '42883'

export function parseSheetPolicy(raw: unknown): SheetPolicy {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return { locked: o.locked === true, admin: o.admin === true }
}

export async function fetchSheetPolicy(client: FolioClient): Promise<SheetPolicy> {
  const { data, error } = await client.rpc('my_sheet_policy')
  if (isMissingFunction(error)) return { locked: false, admin: false }
  if (error) throw new Error(error.message)
  return parseSheetPolicy(data)
}

/** 같은 계정이면 한 번 읽은 값을 다시 쓴다 (탭을 오갈 때마다 묻지 않게) */
const cache = new WeakMap<FolioClient, { userId: string; promise: Promise<SheetPolicy> }>()
function load(client: FolioClient, userId: string): Promise<SheetPolicy> {
  const hit = cache.get(client)
  if (hit && hit.userId === userId) return hit.promise
  const promise = fetchSheetPolicy(client)
  // 실패하면 다음에 다시 묻는다
  promise.catch(() => cache.get(client)?.promise === promise && cache.delete(client))
  cache.set(client, { userId, promise })
  return promise
}

/** 새 시트 · 사본을 만들 수 있는지 (잠금이 없거나 관리자) */
export function useCanCreateSheet(): { canCreate: boolean; status: PolicyState } {
  const { client, user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState<{ key: string | null; status: PolicyState; policy: SheetPolicy | null }>({
    key: null,
    status: 'loading',
    policy: null,
  })
  useEffect(() => {
    if (!client || !userId) return
    let active = true
    load(client, userId).then(
      (policy) => active && setState({ key: userId, status: 'ready', policy }),
      () => active && setState({ key: userId, status: 'error', policy: null }),
    )
    return () => {
      active = false
    }
  }, [client, userId])
  // 로그인 없이(서버 설정 없음 등)는 막을 대상이 없다
  if (!client || !userId) return { canCreate: true, status: 'ready' }
  if (state.key !== userId || state.status !== 'ready' || !state.policy)
    return { canCreate: false, status: state.key === userId ? state.status : 'loading' }
  return { canCreate: !state.policy.locked || state.policy.admin, status: 'ready' }
}
