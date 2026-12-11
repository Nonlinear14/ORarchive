import { useEffect } from 'react'
import { closeMobileSidebar, useSidebarCollapsed } from '../lib/sidebar'
import { Link, NavLink, useLocation } from 'react-router'
import { useAuth } from '../lib/auth/context'
import { QUOTA_WARN_RATIO, formatBytes, usageRatio, useStorageUsage } from '../lib/storageQuota'
import { toggleTheme, useTheme } from '../lib/theme'
import { navSections, type NavSection } from '../routes'
import { useCanCreateSheet } from '../features/sheet/sheetPolicy'
import { Icon } from './Icon'
import './Sidebar.css'

/** 설정 > 계정 설정 아래의 라이트/다크 전환 스위치 */
function ThemeToggle() {
  const theme = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" role="switch" aria-checked={dark} className="nav-sub theme-toggle" onClick={toggleTheme} title="화면 전환 (라이트모드/다크모드)">
      <span>화면 전환</span>
      <span className="switch" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="sr-only">{dark ? '지금은 다크모드' : '지금은 라이트모드'}</span>
    </button>
  )
}

function SubLinks({ section }: { section: NavSection }) {
  // 내 룰 관리는 캐릭터 시트가 열려 있을 때만 (닫혀 있으면 관리자만, 0009)
  const { canCreate } = useCanCreateSheet()
  return (
    <>
      {section.children?.filter((route) => !route.sheetsOnly || canCreate).map((route) => (
        <NavLink key={route.path} to={route.path} end className="nav-sub" title={route.label}>
          <span>{route.label}</span>
        </NavLink>
      ))}
      {section.themeToggle && <ThemeToggle />}
    </>
  )
}

function SectionNav({ section }: { section: NavSection }) {
  // 하위 메뉴가 없으면 제목 자체가 링크
  if (section.route)
    return (
      <div className="nav-section">
        <NavLink to={section.route.path} className="nav-title nav-title-link" title={section.label}>
          <Icon name={section.icon} />
          <span className="nav-title-text">{section.label}</span>
        </NavLink>
      </div>
    )

  const headingId = `nav-${section.label.replace(/\s+/g, '-')}`
  return (
    <div className="nav-section" role="group" aria-labelledby={headingId}>
      <div className="nav-title" id={headingId}>
        <Icon name={section.icon} />
        <span className="nav-title-text">{section.label}</span>
      </div>
      <div className="nav-subs">
        <SubLinks section={section} />
      </div>
    </div>
  )
}

/** 휴대폰 서랍: 화면을 옮기거나 Esc 를 누르면 닫는다 */
function useCloseDrawerOnNavigate() {
  const { pathname } = useLocation()
  useEffect(() => closeMobileSidebar(), [pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeMobileSidebar()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}

export function Sidebar() {
  const collapsed = useSidebarCollapsed()
  useCloseDrawerOnNavigate()
  return (
    <>
      {/* 서랍 뒤 어두운 배경 (좁은 화면만 보임). 접힌 동안에도 남겨 두어 서서히 사라지게 한다 */}
      <button
        type="button"
        className={collapsed ? 'side-backdrop' : 'side-backdrop is-open'}
        aria-label="메뉴 닫기"
        aria-hidden={collapsed || undefined}
        tabIndex={-1}
        onClick={closeMobileSidebar}
      />
      {/* 접혀도 그려 둔 채 움직임으로 숨긴다 (inert · aria-hidden 으로 키보드 · 화면 낭독기에서는 바로 빠진다) */}
      <aside className={collapsed ? 'sidebar is-collapsed' : 'sidebar'} id="main-sidebar" inert={collapsed} aria-hidden={collapsed || undefined}>
        <nav className="side-content" aria-label="주 메뉴">
          {navSections.map((section) => (
            <SectionNav key={section.label} section={section} />
          ))}
        </nav>
        <div className="side-footer">
          <QuotaCard />
        </div>
      </aside>
    </>
  )
}

/** 내 클라우드 공간 (2026-12-05): 계정당 50MB 중 쓰는 양. 80% 넘으면 안내색, 가득 차면 경고색. 누르면 계정 설정의 공간 카드로 */
function QuotaCard() {
  const { client, user } = useAuth()
  // 로그아웃 상태에서는 읽지 않는다 (2026-12-05)
  const state = useStorageUsage(user ? client : null, false)
  if (!user) {
    return (
      <div className="quota">
        <div className="quota-title">
          <span>내 클라우드 공간</span>
        </div>
        <div className="quota-foot">로그인하면 사용량이 보여요</div>
      </div>
    )
  }
  if (state.status !== 'ready') {
    return (
      <div className="quota">
        <div className="quota-title">
          <span>내 클라우드 공간</span>
          <small>{state.status === 'loading' ? '불러오는 중' : '준비 중'}</small>
        </div>
        <div className="progress" aria-hidden="true">
          <div />
        </div>
        <div className="quota-foot">{state.status === 'loading' ? '사용량을 확인하고 있어요' : '사용량 표시는 준비 중입니다'}</div>
      </div>
    )
  }
  const ratio = usageRatio(state.usage)
  const tone = ratio >= 1 ? 'is-full' : ratio >= QUOTA_WARN_RATIO ? 'is-warn' : ''
  const pct = Math.min(100, Math.round(ratio * 100))
  return (
    <Link to="/settings#cloud" className={`quota quota-link ${tone}`} aria-label={`내 클라우드 공간 ${formatBytes(state.usage.used)} / ${formatBytes(state.usage.limit)} 사용 (${pct}%)`}>
      <div className="quota-title">
        <span>내 클라우드 공간</span>
        <small>
          {formatBytes(state.usage.used)} / {formatBytes(state.usage.limit)}
        </small>
      </div>
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${Math.max(ratio > 0 ? 2 : 0, pct)}%` }} />
      </div>
      <div className="quota-foot">{ratio >= 1 ? '가득 찼어요 · 용량을 정리해 주세요' : ratio >= QUOTA_WARN_RATIO ? `${pct}% 사용 · 용량이 거의 찼어요` : `${pct}% 사용 중`}</div>
    </Link>
  )
}
