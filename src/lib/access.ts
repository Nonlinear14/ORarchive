import type { FolioClient } from './supabase'

/**
 * 비공개 운영 — 이용 암호 (2026-12-05, 마이그레이션 0007).
 * - 로그아웃 상태로 들어오면 로그인 화면 앞에서 암호를 묻는다. 맞힌 암호는 로그인을 마칠 때까지 이 탭(sessionStorage)에만 둔다
 *   (Google 로그인으로 다녀와도 남음). 로그인하면 서버가 계정을 "통과"로 표시하고 지운다. 로그아웃하면 다시 묻는다.
 * - 진짜 검사는 서버가 한다(정답은 bcrypt 해시로 DB 에만, RLS 가 통과하지 않은 계정의 데이터 접근을 막음). 이 화면은 입구일 뿐.
 * - 서버에 0007 이 아직 없으면(함수 없음) 암호를 묻지 않는다.
 */
const PASS_KEY = 'folio-access-pass'
const LOCK_KEY = 'folio-access-lock'
/** 이만큼 연속으로 틀리면 */
export const MAX_FAILS = 5
/** 이 기기에서 잠시 입력을 막는다 */
export const LOCK_MS = 30_000

export type CheckResult = 'ok' | 'wrong' | 'unavailable'

const isMissingFunction = (error: { code?: string } | null) => error?.code === 'PGRST202' || error?.code === '42883'

/** 맞는지 확인 (비로그인도). code 가 비면 "이 서버에 암호가 있는지"만 본다 — 없으면 unavailable */
export async function checkAccessCode(client: FolioClient, code: string): Promise<CheckResult> {
  const { data, error } = await client.rpc('check_access_code', { code })
  if (isMissingFunction(error)) return 'unavailable'
  if (error) throw new Error(error.message)
  return data === true ? 'ok' : 'wrong'
}

/** 로그인한 계정을 통과로 (맞으면 true) */
export async function redeemAccessCode(client: FolioClient, code: string): Promise<boolean | 'unavailable'> {
  const { data, error } = await client.rpc('redeem_access_code', { code })
  if (isMissingFunction(error)) return 'unavailable'
  if (error) throw new Error(error.message)
  return data === true
}

const session = (): Storage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}
const local = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export const passedCode = (): string | null => session()?.getItem(PASS_KEY) ?? null
export function rememberPass(code: string) {
  session()?.setItem(PASS_KEY, code)
}
export function clearPass() {
  session()?.removeItem(PASS_KEY)
}

// ---- 연속으로 틀리면 잠시 막기 (이 기기) ----
interface LockState {
  fails: number
  until: number
}
function readLock(): LockState {
  try {
    const raw = JSON.parse(local()?.getItem(LOCK_KEY) ?? 'null') as Partial<LockState> | null
    return { fails: Number(raw?.fails) || 0, until: Number(raw?.until) || 0 }
  } catch {
    return { fails: 0, until: 0 }
  }
}
/** 남은 잠김 시간(ms). 0 이면 입력할 수 있음 */
export function lockRemaining(now = Date.now()): number {
  return Math.max(0, readLock().until - now)
}
/** 틀림을 하나 세고, MAX_FAILS 번째면 잠근다. 잠긴 시간(ms) */
export function recordFail(now = Date.now()): number {
  const lock = readLock()
  const fails = lock.fails + 1
  const next = fails >= MAX_FAILS ? { fails: 0, until: now + LOCK_MS } : { fails, until: lock.until }
  local()?.setItem(LOCK_KEY, JSON.stringify(next))
  return Math.max(0, next.until - now)
}
export function clearFails() {
  local()?.removeItem(LOCK_KEY)
}
