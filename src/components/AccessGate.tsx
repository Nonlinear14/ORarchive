import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { LOCK_MS, MAX_FAILS, clearFails, lockRemaining, recordFail } from '../lib/access'
import { Icon } from './Icon'

/**
 * 이용 암호 입력 (2026-12-05, 비공개 운영). 로그인 화면 앞 · 암호 없이 로그인한 계정 모두 이 카드.
 * 연속 5번 틀리면 이 기기에서 30초 동안 입력을 막는다 (서버 쪽 확인도 느린 해시라 하나씩 대입하기 어렵다).
 */
export function AccessGateCard({
  lead,
  onCheck,
  children,
}: {
  lead: ReactNode
  /** 맞으면 'ok' */
  onCheck(code: string): Promise<'ok' | 'wrong'>
  children?: ReactNode
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [locked, setLocked] = useState(() => lockRemaining())

  useEffect(() => {
    if (locked <= 0) return
    const timer = setInterval(() => setLocked(lockRemaining()), 1000)
    return () => clearInterval(timer)
  }, [locked])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || locked > 0) return
    if (!code.trim()) {
      setError('이용 암호를 입력해 주세요.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await onCheck(code)
      if (result === 'ok') {
        clearFails()
        return
      }
      const wait = recordFail()
      setLocked(wait)
      setError(wait > 0 ? null : '암호가 맞지 않아요.')
      setCode('')
    } catch (err) {
      setError(`확인하지 못했어요. 잠시 후 다시 시도해 주세요. (${err instanceof Error ? err.message : String(err)})`)
    } finally {
      setBusy(false)
    }
  }

  const seconds = Math.ceil(locked / 1000)
  return (
    <div className="access-gate">
      <div className="eyebrow">PRIVATE ARCHIVE</div>
      <h1>이용 암호</h1>
      <p>{lead}</p>
      <form onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="access-code">
          이용 암호
        </label>
        <div className="inline-form">
          <input
            id="access-code"
            className="field-input"
            type="password"
            autoComplete="off"
            value={code}
            disabled={locked > 0}
            aria-invalid={!!error}
            onChange={(event) => {
              setCode(event.target.value)
              setError(null)
            }}
          />
          <button type="submit" className="btn primary" disabled={busy || locked > 0}>
            {busy ? '확인 중…' : '확인'}
          </button>
        </div>
      </form>
      {locked > 0 && (
        <div className="callout warn login-alert" role="alert">
          <Icon name="alert" />
          <span>
            {MAX_FAILS}번 틀려서 {LOCK_MS / 1000}초 동안 입력할 수 없어요. {seconds}초 뒤에 다시 해 주세요.
          </span>
        </div>
      )}
      {error && (
        <div className="callout danger login-alert" role="alert">
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      )}
      {children}
    </div>
  )
}
