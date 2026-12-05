import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MAX_FAILS, passedCode } from '../lib/access'
import { createFakeSupabase } from '../test/fakeSupabase'
import { renderApp } from '../test/renderApp'

afterEach(() => {
  sessionStorage.clear()
  localStorage.removeItem('folio-access-lock')
})

const profileRow = (granted: boolean) => ({ id: 'user-1', nickname: '달빛 기록자', avatar_url: null, access_granted: granted, created_at: '', updated_at: '' })

describe('비공개 운영 — 이용 암호 (2026-12-05, 0007)', () => {
  it('로그아웃 상태: 암호 화면 → 맞히면 로그인 화면 (이 탭에 기억)', async () => {
    const fake = createFakeSupabase({ user: null })
    fake.control.accessCode = '달이 뜨는 밤 2026'
    renderApp('/login', { client: fake.client })
    const input = await screen.findByLabelText('이용 암호')
    expect(screen.queryByRole('button', { name: /Google로 계속하기/ })).toBeNull()
    // 약관 · 신고 링크는 그대로
    expect(screen.getByRole('link', { name: '이용약관' })).toHaveAttribute('href', '/terms')

    fireEvent.change(input, { target: { value: '틀린 암호' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(await screen.findByText('암호가 맞지 않아요.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('이용 암호'), { target: { value: '달이 뜨는 밤 2026' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(await screen.findByRole('button', { name: /Google로 계속하기/ })).toBeEnabled()
    expect(passedCode()).toBe('달이 뜨는 밤 2026')
  })

  it(`${MAX_FAILS}번 연속 틀리면 잠시 입력을 막는다`, async () => {
    const fake = createFakeSupabase({ user: null })
    fake.control.accessCode = 'right'
    renderApp('/login', { client: fake.client })
    await screen.findByLabelText('이용 암호')
    for (let i = 0; i < MAX_FAILS; i++) {
      fireEvent.change(screen.getByLabelText('이용 암호'), { target: { value: `x${i}` } })
      fireEvent.click(screen.getByRole('button', { name: /확인/ }))
      await waitFor(() => expect(screen.getByRole('button', { name: /확인/ })).toHaveTextContent('확인'))
    }
    expect(await screen.findByText(/번 틀려서 30초 동안 입력할 수 없어요/)).toBeInTheDocument()
    expect(screen.getByLabelText('이용 암호')).toBeDisabled()
  })

  it('서버에 0007 이 없으면 암호를 묻지 않는다', async () => {
    const fake = createFakeSupabase({ user: null })
    renderApp('/login', { client: fake.client })
    expect(await screen.findByRole('button', { name: /Google로 계속하기/ })).toBeEnabled()
    expect(screen.queryByLabelText('이용 암호')).toBeNull()
  })

  it('로그인 상태이고 통과한 계정이면 바로 홈 (암호를 묻지 않음)', async () => {
    const fake = createFakeSupabase()
    fake.control.accessCode = 'right'
    fake.control.tables.profiles.push(profileRow(true))
    renderApp('/', { client: fake.client })
    expect(await screen.findByRole('region', { name: '템플릿 아카이브' })).toBeInTheDocument()
    expect(screen.queryByLabelText('이용 암호')).toBeNull()
  })

  it('로그인 전에 맞힌 암호가 있으면 로그인 뒤 바로 계정을 통과시키고 암호는 지운다', async () => {
    const fake = createFakeSupabase()
    fake.control.accessCode = 'right'
    fake.control.tables.profiles.push(profileRow(false))
    sessionStorage.setItem('folio-access-pass', 'right')
    renderApp('/', { client: fake.client })
    expect(await screen.findByRole('region', { name: '템플릿 아카이브' })).toBeInTheDocument()
    expect(fake.control.tables.profiles[0].access_granted).toBe(true)
    expect(passedCode()).toBeNull()
  })

  it('암호 없이 로그인된 계정: 같은 암호 화면 · 맞히면 계속 · 다른 계정으로 로그인', async () => {
    const fake = createFakeSupabase()
    fake.control.accessCode = 'right'
    fake.control.tables.profiles.push(profileRow(false))
    renderApp('/', { client: fake.client })
    const input = await screen.findByLabelText('이용 암호')
    expect(screen.getByText(/아직 이용 암호를 확인하지 않았어요/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '템플릿 아카이브' })).toBeNull()
    fireEvent.change(input, { target: { value: 'right' } })
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(await screen.findByRole('region', { name: '템플릿 아카이브' })).toBeInTheDocument()
    expect(fake.control.tables.profiles[0].access_granted).toBe(true)
  })

  it('"다른 계정으로 로그인"은 로그아웃하고 암호 화면으로', async () => {
    const fake = createFakeSupabase()
    fake.control.accessCode = 'right'
    fake.control.tables.profiles.push(profileRow(false))
    renderApp('/', { client: fake.client })
    const card = (await screen.findByRole('heading', { name: '이용 암호' })).parentElement!
    fireEvent.click(within(card).getByRole('button', { name: '다른 계정으로 로그인' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/login'))
    expect(await screen.findByText(/비공개 공간이에요/)).toBeInTheDocument()
  })
})
