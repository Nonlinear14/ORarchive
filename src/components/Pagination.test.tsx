import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../test/fakeSupabase'
import { renderApp } from '../test/renderApp'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

/** 로그 n 개 (로그 01 이 가장 최근) */
function withLogs(n: number, ccfoliaEvery = 0) {
  const fake = createFakeSupabase()
  for (let i = 1; i <= n; i++) {
    fake.control.insertDocument({
      type: 'log',
      title: `로그 ${String(i).padStart(2, '0')}`,
      content: ccfoliaEvery && i % ccfoliaEvery === 0 ? { format: 'ccfolia-log' } : {},
      updated_at: new Date(Date.UTC(2026, 10, 28, 0, 0, 0) - i * 60_000).toISOString(),
    })
  }
  return fake
}

const names = () =>
  within(screen.getByRole('table', { name: '문서 목록' }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => r.querySelector('.item-name')!.textContent)
const pager = () => screen.getByRole('navigation', { name: '페이지' })
const pagerText = () =>
  [...pager().children]
    .map((el) =>
      el.classList.contains('page-gap')
        ? '•••'
        : el.getAttribute('aria-label')?.includes('이전')
          ? '<'
          : el.getAttribute('aria-label')?.includes('다음')
            ? '>'
            : el.textContent,
    )
    .join(' ')

describe('목록 쪽 나누기 (12개씩)', () => {
  it('12개 이하면 < 1 > (앞 · 뒤는 누를 수 없음)', async () => {
    renderApp('/logs', { client: withLogs(12).client })
    await screen.findByRole('table', { name: '문서 목록' })
    expect(names()).toHaveLength(12)
    expect(pagerText()).toBe('< 1 >')
    expect(within(pager()).getByRole('button', { name: '이전 페이지' })).toBeDisabled()
    expect(within(pager()).getByRole('button', { name: '다음 페이지' })).toBeDisabled()
    expect(within(pager()).getByRole('button', { name: '1페이지' })).toHaveAttribute('aria-current', 'page')
  })

  it('13개면 2쪽 · 주소에 ?page= 로 남아 다시 들어와도 그 쪽', async () => {
    const fake = withLogs(13)
    const { unmount } = renderApp('/logs', { client: fake.client })
    await screen.findByRole('table', { name: '문서 목록' })
    expect(pagerText()).toBe('< 1 2 >')
    fireEvent.click(within(pager()).getByRole('button', { name: '다음 페이지' }))
    expect(names()).toEqual(['로그 13'])
    expect(screen.getByTestId('location').textContent).toBe('/logs?page=2')
    unmount()
    renderApp('/logs?page=2', { client: fake.client })
    await screen.findByRole('table', { name: '문서 목록' })
    expect(names()).toEqual(['로그 13'])
  })

  it('5쪽이 넘으면 1 2 ••• 현재 ••• 끝-1 끝', async () => {
    renderApp('/logs?page=5', { client: withLogs(12 * 9 + 1).client })
    await screen.findByRole('table', { name: '문서 목록' })
    expect(pagerText()).toBe('< 1 2 ••• 5 ••• 9 10 >')
    expect(names()[0]).toBe('로그 49')
    fireEvent.click(within(pager()).getByRole('button', { name: '9페이지' }))
    expect(pagerText()).toBe('< 1 2 ••• 9 10 >')
  })

  it('검색 · 플랫폼 선택을 바꾸면 1쪽으로, 걸러진 결과로 다시 나눈다', async () => {
    renderApp('/logs?page=3', { client: withLogs(30, 2).client })
    await screen.findByRole('table', { name: '문서 목록' })
    expect(names()[0]).toBe('로그 25')
    fireEvent.click(screen.getByRole('radio', { name: '코코포리아' }))
    expect(screen.getByTestId('location').textContent).toBe('/logs')
    expect(pagerText()).toBe('< 1 2 >')
    expect(names()[0]).toBe('로그 02')
    fireEvent.click(within(pager()).getByRole('button', { name: '2페이지' }))
    fireEvent.change(screen.getByRole('searchbox', { name: '로그 목록 검색' }), { target: { value: '로그 1' } })
    expect(pagerText()).toBe('< 1 >')
  })

  it('마지막 쪽의 마지막 항목을 지우면 앞 쪽으로', async () => {
    renderApp('/logs?page=2', { client: withLogs(13).client })
    await screen.findByRole('table', { name: '문서 목록' })
    fireEvent.click(screen.getByRole('button', { name: '로그 13 삭제' }))
    await act(async () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' })))
    await waitFor(() => expect(pagerText()).toBe('< 1 >'))
    expect(names()).toHaveLength(12)
  })

  it('템플릿 목록: 미리보기 보기도 12개씩', async () => {
    const fake = createFakeSupabase()
    for (let i = 1; i <= 14; i++) fake.control.insertDocument({ type: 'handout', title: `핸드아웃 ${i}` })
    renderApp('/templates', { client: fake.client })
    const mine = await screen.findByRole('region', { name: '내 템플릿' })
    await waitFor(() => expect(within(mine).getAllByRole('button', { name: / 열기$/ })).toHaveLength(12))
    fireEvent.click(within(pager()).getByRole('button', { name: '2페이지' }))
    expect(within(mine).getAllByRole('button', { name: / 열기$/ })).toHaveLength(2)
  })
})
