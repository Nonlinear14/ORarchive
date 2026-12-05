import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'

describe('이용약관 · 개인정보 처리방침 (5단계)', () => {
  it('로그인하지 않아도 사이드바 없이 열리고, 시행일 · 연락처 · 서로 가는 링크가 있다', async () => {
    const { client } = createFakeSupabase({ user: null })
    renderApp('/terms', { client })
    expect(await screen.findByRole('heading', { level: 1, name: '이용약관' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: '주 메뉴' })).not.toBeInTheDocument()
    expect(screen.getByText(/시행일 2026년 12월 1일/)).toBeInTheDocument()
    expect(screen.getByText('제7조 (이용 한도)')).toBeInTheDocument()
    const links = screen.getByRole('navigation', { name: '약관과 정책' })
    expect(within(links).getByRole('link', { name: '개인정보 처리방침' })).toHaveAttribute('href', '/privacy')
    expect(screen.getAllByRole('link', { name: /nonlinear14@gmail\.com/ })[0]).toHaveAttribute('href', 'mailto:nonlinear14@gmail.com')
    expect(screen.queryByText('베타')).not.toBeInTheDocument()
    const report = within(links).getByRole('link', { name: '신고 · 오류 접수' })
    expect(report).toHaveAttribute('href', 'https://forms.gle/mSqzyNNxQTj9pho47')
    expect(report).toHaveAttribute('target', '_blank')
  })

  it('개인정보 처리방침도 로그인 없이 열린다', async () => {
    const { client } = createFakeSupabase({ user: null })
    renderApp('/privacy', { client })
    expect(await screen.findByRole('heading', { level: 1, name: '개인정보 처리방침' })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText('9. 만 14세 미만')).toBeInTheDocument()
  })

  it('로그인 화면에 동의 안내와 두 링크가 있다', async () => {
    const { client } = createFakeSupabase({ user: null })
    renderApp('/login', { client })
    await screen.findByRole('button', { name: /Google로 계속하기/ })
    expect(screen.getByText(/동의하는 것으로 봅니다/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '이용약관' })[0]).toHaveAttribute('href', '/terms')
    expect(screen.getAllByRole('link', { name: '개인정보 처리방침' })[0]).toHaveAttribute('href', '/privacy')
  })

  it('설정 화면에서도 열 수 있다', async () => {
    const { client } = createFakeSupabase()
    renderApp('/settings', { client })
    const card = (await screen.findByRole('heading', { name: '약관 · 개인정보' })).closest('section')!
    expect(within(card).getAllByRole('link', { name: '보기' }).map((a) => a.getAttribute('href'))).toEqual(['/terms', '/privacy'])
    expect(within(card).getByRole('link', { name: '폼 열기' })).toHaveAttribute('href', 'https://forms.gle/mSqzyNNxQTj9pho47')
  })
})
