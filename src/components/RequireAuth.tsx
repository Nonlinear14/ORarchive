import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { clearPass, passedCode } from '../lib/access'
import { useAuth } from '../lib/auth/context'
import { stripCallbackParams } from '../lib/auth/helpers'
import { ConfigMissing } from './ConfigMissing'
import { AccessGateCard } from './AccessGate'
import { LoadingState } from './LoadingState'
import '../pages/LoginPage.css'

/** 로그인이 필요한 라우트 묶음. 비로그인 사용자는 /login?next=… 으로 보낸다. */
export function RequireAuth() {
  const { configured, loading, user, profile, profileReady } = useAuth()
  const location = useLocation()
  // 통과한 계정으로 로그인했으면 이 탭에 남긴 이용 암호는 지운다
  const granted = profileReady && profile?.access_granted !== false
  useEffect(() => {
    if (granted && passedCode()) clearPass()
  }, [granted])

  if (!configured) return <ConfigMissing />
  if (loading) return <LoadingState label="로그인 상태를 확인하는 중…" />
  if (!user) {
    // OAuth 콜백 잔여 파라미터(?error= 등)는 next 에 싣지 않는다.
    const next = location.pathname + (stripCallbackParams(location.search) ?? location.search)
    const to = next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`
    return <Navigate to={to} replace />
  }
  // 비공개 운영 (2026-12-05, 0007): 프로필을 읽기 전에는 기다린다 (통과하지 않은 계정에 빈 화면이 잠깐 보이지 않게)
  if (!profileReady) return <LoadingState label="계정을 확인하는 중…" />
  // 통과하지 않은 계정 (예: 암호 화면을 거치지 않고 로그인) — 같은 암호 화면. 0007 전(값 없음)이면 그대로 통과
  if (profile?.access_granted === false) return <AccessRequired />
  return <Outlet />
}

/** 로그인했지만 이용 암호를 확인하지 않은 계정. 이 탭에서 로그인 전에 맞힌 암호가 있으면 그것으로 바로 통과 */
function AccessRequired() {
  const { redeemAccess, signOut } = useAuth()
  const navigate = useNavigate()
  const [auto, setAuto] = useState(() => !!passedCode())

  useEffect(() => {
    if (!auto) return
    const code = passedCode()
    if (!code) return
    let active = true
    redeemAccess(code)
      .then((result) => {
        if (result !== 'ok') clearPass()
        if (active && result !== 'ok') setAuto(false)
      })
      .catch(() => active && setAuto(false))
    return () => {
      active = false
    }
  }, [auto, redeemAccess])

  if (auto) return <LoadingState label="이용 암호를 확인하는 중…" />
  return (
    <section className="login-wrap">
      <title>이용 암호 · ORarchive</title>
      <div className="login-card">
        <AccessGateCard
          lead="이 계정은 아직 이용 암호를 확인하지 않았어요. 관리자에게 받은 이용 암호를 입력하면 계속 쓸 수 있어요."
          onCheck={async (code) => {
            const result = await redeemAccess(code)
            return result === 'wrong' ? 'wrong' : 'ok'
          }}
        >
          <div className="access-actions">
            <button
              type="button"
              className="btn small"
              onClick={async () => {
                await signOut()
                navigate('/login', { replace: true })
              }}
            >
              다른 계정으로 로그인
            </button>
          </div>
        </AccessGateCard>
      </div>
    </section>
  )
}
