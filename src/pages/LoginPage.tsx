import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { AccessGateCard } from '../components/AccessGate'
import { Icon } from '../components/Icon'
import { checkAccessCode, passedCode, rememberPass } from '../lib/access'
import { useAuth } from '../lib/auth/context'
import { safeNextPath } from '../lib/auth/helpers'
import { LegalLinks } from './legal/LegalLayout'
import './LoginPage.css'

export function LoginPage() {
  const { configured, loading, user, callbackError, signInWithGoogle, client } = useAuth()
  // 비공개 운영 (2026-12-05): 로그인 화면 앞에서 이용 암호. 이 탭에서 이미 맞혔으면 바로 로그인 화면.
  // 서버에 암호가 없으면(0007 전) 묻지 않는다 — 처음에 빈 암호로 한 번 물어 본다
  const [gate, setGate] = useState<'probe' | 'ask' | 'open'>(() => (passedCode() || !client ? 'open' : 'probe'))
  useEffect(() => {
    if (gate !== 'probe' || !client) return
    let active = true
    checkAccessCode(client, '').then(
      (result) => active && setGate(result === 'unavailable' ? 'open' : 'ask'),
      () => active && setGate('ask'),
    )
    return () => {
      active = false
    }
  }, [gate, client])
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const [redirecting, setRedirecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user) return <Navigate to={next ?? '/'} replace />

  async function handleGoogle() {
    setRedirecting(true)
    setError(null)
    try {
      await signInWithGoogle(next ?? undefined)
      // 성공하면 브라우저가 Google 로 이동한다. 버튼은 계속 '이동 중' 상태로 둔다.
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setRedirecting(false)
    }
  }

  const shownError = error ?? callbackError
  // 암호가 있는지 확인하는 동안에는 로그인 버튼을 누를 수 없다
  const disabled = !configured || loading || redirecting || gate === 'probe'

  if (gate === 'ask') {
    return (
      <section className="login-wrap">
        <title>이용 암호 · ORarchive</title>
        <div className="login-card">
          <AccessGateCard
            lead="ORarchive는 아는 분들끼리 쓰는 비공개 공간이에요. 관리자에게 받은 이용 암호를 입력하면 로그인할 수 있어요."
            onCheck={async (code) => {
              const result = await checkAccessCode(client!, code)
              if (result === 'wrong') return 'wrong'
              rememberPass(code)
              setGate('open')
              return 'ok'
            }}
          >
            <LegalLinks className="login-legal" />
          </AccessGateCard>
        </div>
      </section>
    )
  }

  return (
    <section className="login-wrap">
      <title>로그인 · ORarchive</title>
      <div className="login-card">
        <div className="eyebrow">WELCOME TO ORARCHIVE</div>
        <h1>이야기를 이어갈 시간</h1>
        <p>Google 계정 하나로 모든 작품을 보관하고, PC와 모바일에서 같은 작업을 이어갈 수 있어요.</p>
        <button type="button" className="social-button google" disabled={disabled} onClick={handleGoogle}>
          <i aria-hidden="true">G</i>
          {redirecting ? 'Google로 이동하는 중…' : (loading || gate === 'probe') && configured ? '로그인 상태 확인 중…' : 'Google로 계속하기'}
        </button>
        {shownError && (
          <div className="callout danger login-alert" role="alert">
            <Icon name="alert" />
            <span>
              로그인하지 못했어요. 잠시 후 다시 시도해 주세요.
              <br />
              <span className="login-alert-detail">{shownError}</span>
            </span>
          </div>
        )}
        {!configured && (
          <div className="callout danger login-alert" role="alert">
            <Icon name="alert" />
            <span>서버 연결 설정이 없어 로그인할 수 없어요. 관리자에게 환경 변수 설정을 확인해 달라고 알려 주세요.</span>
          </div>
        )}
        <div className="auth-note">
          처음 로그인하면 계정과 프로필이 자동으로 만들어집니다.
          <br />
          <span className="muted">작성한 문서는 내 계정에만 비공개로 저장돼요.</span>
        </div>
        <p className="login-consent">
          로그인하면 <Link to="/terms">이용약관</Link>과 <Link to="/privacy">개인정보 처리방침</Link>에 동의하는 것으로 봅니다. 만 14세 미만은 가입할
          수 없어요.
        </p>
        <LegalLinks className="login-legal" />
      </div>
    </section>
  )
}
