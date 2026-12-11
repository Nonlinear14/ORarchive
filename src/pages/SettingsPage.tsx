import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Avatar } from '../components/Avatar'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Icon } from '../components/Icon'
import { PageHeading } from '../components/PageHeading'
import { useAuth } from '../lib/auth/context'
import { setTheme, useTheme, type Theme } from '../lib/theme'
import { QUOTA_WARN_RATIO, emptyTrash, formatBytes, usageRatio, useStorageUsage, type StorageDetail } from '../lib/storageQuota'
import {
  COLOR_KEYS,
  COLOR_LABELS,
  appliedColors,
  applyColors,
  colorWarnings,
  readColors,
  resolveMode,
  type ColorKey,
  type ThemeColors,
} from '../lib/themeColors'
import { NICKNAME_MAX, avatarUrl, displayName, validateNickname } from '../lib/auth/helpers'
import { CONTACT_EMAIL, REPORT_FORM_URL } from './legal/legalInfo'
import { RuleFilesCard } from '../features/sheet/RuleFilesCard'
import './SettingsPage.css'

function ProfileCard() {
  const { user, profile, updateNickname } = useAuth()
  const name = displayName(user, profile)
  const [value, setValue] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'good' | 'error'; text: string } | null>(null)
  const nickname = value ?? name

  async function submit(event: FormEvent) {
    event.preventDefault()
    const problem = validateNickname(nickname)
    if (problem) {
      setMessage({ tone: 'error', text: problem })
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      await updateNickname(nickname)
      setValue(null)
      setMessage({ tone: 'good', text: '닉네임을 저장했어요.' })
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
    }
  }

  const { user: account } = useAuth()
  return (
    <section className="settings-card">
      <h3>내 프로필</h3>
      {/* 프로필 사진 오른쪽에 닉네임 (2026-12-05) */}
      <form className="profile-row" onSubmit={submit} noValidate>
        <Avatar name={name} url={avatarUrl(user, profile)} className="avatar large" />
        <div className="profile-name">
          <div className="field-label">
            <label htmlFor="nickname">닉네임</label>
            <small>다른 사람에게 보이는 이름이에요</small>
          </div>
          <div className="inline-form">
            <input
              id="nickname"
              className="field-input"
              value={nickname}
              maxLength={NICKNAME_MAX + 10}
              aria-invalid={message?.tone === 'error'}
              aria-describedby="nickname-help"
              onChange={(event) => {
                setValue(event.target.value)
                setMessage(null)
              }}
            />
            <button type="submit" className="btn primary" disabled={busy || value === null}>
              {busy ? '저장 중…' : '저장'}
            </button>
          </div>
          <p id="nickname-help" className={message?.tone === 'error' ? 'field-error' : 'field-help'} role={message ? 'status' : undefined}>
            {message?.text ?? `1~${NICKNAME_MAX}자, 앞뒤 공백은 지워져요.`}
          </p>
        </div>
      </form>
      {/* 연결된 계정 (2026-12-05: 따로 있던 카드를 프로필 아래로) */}
      <h4 className="settings-sub">연결된 계정</h4>
      <div className="connected">
        <span>
          <b>Google</b>
          <small>{account?.email ?? '이메일 정보 없음'}</small>
        </span>
        <span className="tag good">연결됨</span>
      </div>
      <p>ORarchive는 Google 로그인만 지원합니다. 같은 Google 계정으로 로그인하면 어느 기기에서든 같은 문서를 불러와요.</p>
    </section>
  )
}

/** 내 클라우드 공간 (2026-12-05, 0006): 계정당 50MB 중 종류별로 쓰는 양 · 80% 넘으면 안내 · 휴지통 비우기 */
// 룰 파일은 보여 주지 않는다(2026-12-11, 모든 계정 — 전체 사용량에는 서버가 그대로 셈)
const PARTS: { key: Exclude<keyof StorageDetail, 'trashCount' | 'rules'>; label: string; tone: string }[] = [
  { key: 'character', label: '캐릭터', tone: 'r7' },
  { key: 'log', label: '로그', tone: 'r6' },
  { key: 'handout', label: '핸드아웃', tone: 'r5' },
  { key: 'roll20code', label: '롤꾸코드', tone: 'r4' },
  { key: 'shares', label: '공유', tone: 'r8' },
  { key: 'trash', label: '휴지통', tone: 'trash' },
]

function CloudCard() {
  const { client } = useAuth()
  const state = useStorageUsage(client, true)
  const [emptying, setEmptying] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const ref = useRef<HTMLElement>(null)
  const location = useLocation()
  useEffect(() => {
    if (location.hash === '#cloud') ref.current?.scrollIntoView({ block: 'start' })
  }, [location.hash])

  const body = () => {
    if (state.status !== 'ready') {
      return <p>{state.status === 'loading' ? '사용량을 확인하고 있어요…' : '사용량 표시는 준비 중이에요.'}</p>
    }
    const { usage } = state
    const ratio = usageRatio(usage)
    const pct = Math.min(100, Math.round(ratio * 100))
    const detail = usage.detail
    return (
      <>
        <div className="cloud-total">
          <b>{formatBytes(usage.used)}</b>
          <span>
            / {formatBytes(usage.limit)} · {pct}%
          </span>
        </div>
        <div className="cloud-bar" role="img" aria-label={`전체 ${formatBytes(usage.limit)} 중 ${formatBytes(usage.used)} 사용`}>
          {detail &&
            PARTS.map(({ key, tone }) =>
              detail[key] > 0 ? <span key={key} className={`seg tone-${tone}`} style={{ width: `${Math.min(100, (detail[key] / usage.limit) * 100)}%` }} /> : null,
            )}
        </div>
        {ratio >= QUOTA_WARN_RATIO && (
          <div className={ratio >= 1 ? 'cloud-alert is-full' : 'cloud-alert'} role="status">
            {ratio >= 1
              ? '공간이 가득 차서 더 저장할 수 없어요. 쓰지 않는 문서를 지우거나 휴지통을 비워 주세요.'
              : `공간의 ${pct}%를 쓰고 있어요. 50MB가 차면 새로 저장할 수 없으니 미리 정리해 주세요.`}
          </div>
        )}
        {detail && (
          <ul className="cloud-legend">
            {PARTS.map(({ key, label, tone }) => (
              <li key={key}>
                <i className={`dot tone-${tone}`} aria-hidden="true" />
                <span>
                  {label}
                  {key === 'trash' && detail.trashCount > 0 && <small> {detail.trashCount}개</small>}
                </span>
                <b>{formatBytes(detail[key])}</b>
                {key === 'trash' && (
                  <button type="button" className="btn small danger" disabled={detail.trashCount === 0} onClick={() => setEmptying(true)}>
                    휴지통 비우기
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {notice && (
          <p className="field-help" role="status">
            {notice}
          </p>
        )}
        {emptying && client && detail && (
          <ConfirmDialog
            title="휴지통을 비울까요?"
            message={`지운 문서 ${detail.trashCount}개(${formatBytes(detail.trash)})를 서버에서 영구히 지웁니다. 비운 뒤에는 되돌릴 수 없어요.`}
            confirmLabel="영구 삭제"
            danger
            onClose={() => setEmptying(false)}
            onConfirm={async () => {
              const n = await emptyTrash(client)
              setEmptying(false)
              setNotice(`지운 문서 ${n}개를 영구히 지웠어요.`)
              state.reload()
            }}
          />
        )}
      </>
    )
  }

  return (
    <section className="settings-card cloud-card" id="cloud" ref={ref}>
      <h3>내 클라우드 공간</h3>
      {body()}
      <p>계정마다 50MB까지 저장할 수 있어요. 문서 · 룰 파일 · 공유 사본과 휴지통의 지운 문서가 모두 포함돼요.</p>
    </section>
  )
}

/** 모바일에서는 사이드바가 없어서 여기서도 테마를 바꿀 수 있게 한다 · 화면 색 바꾸기 (2026-12-05, 계정에 저장) */
function ThemeCard() {
  const theme = useTheme()
  const { profile, updatePrefs } = useAuth()
  const saved = readColors(profile?.prefs)
  const [error, setError] = useState<string | null>(null)

  async function change(mode: Theme, key: ColorKey, value: string | undefined) {
    const before = appliedColors()
    const next: ThemeColors = { ...saved, [mode]: { ...saved[mode], [key]: value } }
    if (!value) delete next[mode]![key]
    if (next[mode] && Object.keys(next[mode]!).length === 0) delete next[mode]
    setError(null)
    applyColors(next) // 바로 보이게 칠하고, 저장에 실패하면 되돌린다
    try {
      await updatePrefs({ colors: next as never })
    } catch (err) {
      applyColors(before)
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const modes: [Theme, string][] = [
    ['light', '라이트모드'],
    ['dark', '다크모드'],
  ]
  return (
    <section className="settings-card">
      <h3>화면 모드</h3>
      <p>라이트 · 다크 선택은 이 기기에서만, 바꾼 색은 계정에 저장돼 모든 기기에서 같아요.</p>
      <div className="segmented" role="radiogroup" aria-label="화면 모드">
        {modes.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            className={theme === value ? 'active' : ''}
            onClick={() => setTheme(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="theme-colors">
        {modes.map(([mode, label]) => {
          const shown = resolveMode(mode, saved)
          const warnings = colorWarnings(shown)
          return (
            <div key={mode} className="theme-col" role="group" aria-label={`${label} 색`}>
              {COLOR_KEYS.map((key) => (
                <ThemeColorField
                  key={key}
                  label={`${label} ${COLOR_LABELS[key]}`}
                  name={COLOR_LABELS[key]}
                  value={shown[key]}
                  custom={!!saved[mode]?.[key]}
                  onChange={(v) => change(mode, key, v)}
                />
              ))}
              {warnings.map((w) => (
                <p key={w} className="theme-warn">
                  {w}
                </p>
              ))}
            </div>
          )
        })}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

/** 색 칸 하나: 동그라미 + 이름 + HEX. 누르면 색 고르기 · 기본 색으로 (로그 편집기와 같은 방식 — 고른 색이 정해질 때 한 번 저장) */
function ThemeColorField({
  label,
  name,
  value,
  custom,
  onChange,
}: {
  label: string
  name: string
  value: string
  custom: boolean
  onChange(value: string | undefined): void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    const handle = () => onChangeRef.current(el.value.toLowerCase())
    el.addEventListener('change', handle)
    return () => el.removeEventListener('change', handle)
  }, [open])

  return (
    <div className="theme-color" ref={wrapRef}>
      <button type="button" className="round" style={{ background: value }} aria-label={`${label} (${value.toUpperCase()})`} aria-expanded={open} onClick={() => setOpen((v) => !v)} />
      <span className="theme-color-name">{name}</span>
      <code>{value.toUpperCase()}</code>
      {open && (
        <div className="color-pop" role="dialog" aria-label={label}>
          <label className="color-pick">
            <input ref={inputRef} type="color" defaultValue={value} aria-label={`${label} 고르기`} />
            <span>색 고르기</span>
          </label>
          <button
            type="button"
            className="btn small"
            disabled={!custom}
            onClick={() => {
              onChange(undefined)
              setOpen(false)
            }}
          >
            기본 색으로
          </button>
        </div>
      )}
    </div>
  )
}

function SyncCard() {
  return (
    <section className="settings-card">
      <h3>기기 간 동기화</h3>
      <p>로그는 입력을 멈추면 잠시 뒤 서버에 자동 저장돼요. 핸드아웃과 롤꾸코드는 저장을 누를 때 서버에 저장돼요.</p>
      <div className="connected">
        <span>로그 서버 자동 저장</span>
        <span className="tag good">사용 중</span>
      </div>
      <div className="connected">
        <span>오프라인 임시 보관 (이 기기)</span>
        <span className="tag good">사용 중</span>
      </div>
      <div className="connected">
        <span>다른 기기와 동시 수정 시 충돌 확인</span>
        <span className="tag good">사용 중</span>
      </div>
    </section>
  )
}

/** 이용약관 · 개인정보 처리방침 (5단계) */
function LegalCard() {
  return (
    <section className="settings-card">
      <h3>약관 · 개인정보</h3>
      <div className="connected">
        <span>이용약관</span>
        <Link className="btn small" to="/terms">
          보기
        </Link>
      </div>
      <div className="connected">
        <span>개인정보 처리방침</span>
        <Link className="btn small" to="/privacy">
          보기
        </Link>
      </div>
      <div className="connected">
        <span>신고 · 오류 접수</span>
        <a className="btn small" href={REPORT_FORM_URL} target="_blank" rel="noopener noreferrer">
          폼 열기
        </a>
      </div>
      <p>
        문의 · 정보 삭제 요청: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </section>
  )
}

function DangerCard() {
  const { signOut, deleteAccount } = useAuth()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <section className="settings-card">
      <h3>계정 관리</h3>
      <div className="connected">
        <span>이 기기에서 로그아웃</span>
        <button type="button" className="btn small" onClick={handleSignOut} disabled={signingOut}>
          <Icon name="logout" /> {signingOut ? '로그아웃 중…' : '로그아웃'}
        </button>
      </div>
      <div className="connected">
        <span>
          계정 삭제
          <small>프로필과 모든 문서가 영구히 삭제되며 되돌릴 수 없어요.</small>
        </span>
        <button type="button" className="btn small danger" onClick={() => setConfirming(true)}>
          계정 삭제
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="계정을 삭제할까요?"
          message="프로필, 프로젝트, 모든 문서가 서버에서 즉시 영구 삭제됩니다. 삭제한 뒤에는 복구할 수 없어요."
          confirmLabel="영구 삭제"
          requireText="계정 삭제"
          danger
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await deleteAccount()
            navigate('/login', { replace: true })
          }}
        />
      )}
    </section>
  )
}

export function SettingsPage() {
  return (
    <>
      <PageHeading
        title="계정 설정"
        eyebrow="SETTING / ACCOUNT"
        description="프로필, 클라우드 공간, 화면 색, 기기 간 동기화 상태를 확인하세요."
      />
      <div className="settings-grid">
        <ProfileCard />
        <CloudCard />
        <ThemeCard />
        <SyncCard />
        <LegalCard />
        <DangerCard />
        <RuleFilesCard />
      </div>
    </>
  )
}
