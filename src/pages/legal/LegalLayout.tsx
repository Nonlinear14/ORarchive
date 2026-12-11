import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { TopBrand } from '../../components/Brand'
import { CONTACT_EMAIL, EFFECTIVE_DATE, REPORT_FORM_URL, REVISED_DATE } from './legalInfo'
import './legal.css'

/**
 * 이용약관 · 개인정보 처리방침 (`/terms` · `/privacy`, 5단계): 로그인 없이, 사이드바 없이 로고만.
 * 공유 페이지와 같은 틀.
 */
export function LegalLayout({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  return (
    <div className="legal-page">
      <title>{`${title} · ORarchive`}</title>
      <header className="legal-top">
        <TopBrand />
      </header>
      <main className="legal-main">
        <article className="legal-doc">
          <div className="eyebrow">{eyebrow}</div>
          <h1>{title}</h1>
          <p className="legal-meta">
            시행일 {EFFECTIVE_DATE} · 개정 {REVISED_DATE}
          </p>
          {children}
        </article>
        <LegalLinks className="legal-foot" />
      </main>
    </div>
  )
}

/** 약관 · 처리방침 링크 한 줄 (로그인 화면 · 설정 · 공유 페이지 · 약관 페이지 아래) */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav className={`legal-links${className ? ` ${className}` : ''}`} aria-label="약관과 정책">
      <Link to="/terms">이용약관</Link>
      <span aria-hidden="true">·</span>
      <Link to="/privacy">개인정보 처리방침</Link>
      <span aria-hidden="true">·</span>
      <a href={REPORT_FORM_URL} target="_blank" rel="noopener noreferrer">
        신고 · 오류 접수
      </a>
      <span aria-hidden="true">·</span>
      <a href={`mailto:${CONTACT_EMAIL}`}>문의 {CONTACT_EMAIL}</a>
    </nav>
  )
}

/** 신고 · 오류 접수 폼 링크 (새 탭) */
export function ReportLink({ children = '신고 · 오류 접수 폼' }: { children?: ReactNode }) {
  return (
    <a href={REPORT_FORM_URL} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export function Mail() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
}
