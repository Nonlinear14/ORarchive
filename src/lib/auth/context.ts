import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type { Json, Tables } from '../database.types'
import type { FolioClient } from '../supabase'

export type Profile = Tables<'profiles'>

export interface AuthContextValue {
  /** Supabase 환경 변수가 설정되어 있는지 */
  configured: boolean
  client: FolioClient | null
  /** 초기 세션 확인(PKCE 코드 교환 포함) 중 */
  loading: boolean
  session: Session | null
  user: User | null
  /** profiles 행. 불러오기 전이거나 실패하면 null (표시 이름은 displayName 으로 대체) */
  profile: Profile | null
  /** 이 사용자의 프로필을 한 번 읽어 봤는지 (실패해도 true — 그때 profile 은 null) */
  profileReady: boolean
  /** OAuth 리디렉션 URL 에 담겨 온 오류 */
  callbackError: string | null
  clearCallbackError(): void
  signInWithGoogle(next?: string): Promise<void>
  signOut(): Promise<void>
  updateNickname(nickname: string): Promise<void>
  /** 계정에 남기는 화면 설정 (profiles.prefs, 0006) — 주어진 키만 바꾸고 나머지는 그대로 */
  updatePrefs(patch: Record<string, Json | undefined>): Promise<void>
  deleteAccount(): Promise<void>
  /** 이용 암호로 이 계정을 통과시킨다 (0007). 맞으면 'ok' */
  redeemAccess(code: string): Promise<'ok' | 'wrong' | 'unavailable'>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth 는 <AuthProvider> 안에서만 사용할 수 있습니다.')
  return value
}
