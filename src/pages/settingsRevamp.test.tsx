import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentRepository } from '../lib/documents'
import { QUOTA_MESSAGE, formatBytes, notifyQuotaFull, parseStorageUsage } from '../lib/storageQuota'
import { DEFAULT_COLORS, applyColors, colorWarnings, contrast, derivePalette, readColors, resolveMode } from '../lib/themeColors'
import { createFakeSupabase } from '../test/fakeSupabase'
import { renderApp } from '../test/renderApp'

afterEach(() => applyColors({}))

describe('화면 색 (2026-12-05)', () => {
  it('기본 색이면 토큰을 그대로 두고, 바꾸면 중간 색까지 배경 · 글자 사이에서 다시 만든다', () => {
    expect(derivePalette('light', DEFAULT_COLORS.light)).toEqual({})
    expect(derivePalette('dark', DEFAULT_COLORS.dark)).toEqual({})
    const p = derivePalette('light', { bg: '#f5efe0', text: '#2a2118', point: '#8a2be2' })
    expect(p['--bg']).toBe('#f5efe0')
    expect(p['--point-ink']).toBe('#ffffff')
    // 기본 비율 그대로 — 선은 배경보다 조금 짙고 옅은 글자는 그 사이
    expect(p['--line']).not.toBe('#e2e2e2')
    expect(contrast(p['--bg'], p['--text-muted'])).toBeGreaterThan(3)
  })

  it('계정 값에서 잘못된 색은 버리고, 대비가 낮으면 안내한다', () => {
    expect(readColors({ colors: { light: { bg: '#FFEEDD', text: 'red', point: 3 }, other: {} } })).toEqual({ light: { bg: '#ffeedd' } })
    expect(resolveMode('dark', {})).toEqual(DEFAULT_COLORS.dark)
    expect(colorWarnings({ bg: '#fafafa', text: '#eeeeee', point: '#0000ff' })).toHaveLength(1)
    expect(colorWarnings(DEFAULT_COLORS.light)).toEqual([])
  })

  it('계정 설정에서 색을 바꾸면 바로 칠하고 profiles.prefs.colors 에 저장한다 · 기본 색으로', async () => {
    const fake = createFakeSupabase()
    renderApp('/settings', { client: fake.client })
    const light = await screen.findByRole('group', { name: '라이트모드 색' })
    expect(within(light).getByText('#FAFAFA')).toBeInTheDocument()
    fireEvent.click(within(light).getByRole('button', { name: /라이트모드 포인트색/ }))
    const input = within(light).getByLabelText('라이트모드 포인트색 고르기')
    fireEvent.change(input, { target: { value: '#8a2be2' } })
    await waitFor(() => expect(fake.control.tables.profiles[0].prefs).toEqual({ colors: { light: { point: '#8a2be2' } } }))
    expect(document.getElementById('folio-colors')?.textContent).toContain('--point:#8a2be2')
    expect(within(light).getByText('#8A2BE2')).toBeInTheDocument()

    // 창이 열린 채로 — 기본 색으로
    fireEvent.click(within(light).getByRole('button', { name: '기본 색으로' }))
    await waitFor(() => expect(fake.control.tables.profiles[0].prefs).toEqual({ colors: {} }))
    expect(document.getElementById('folio-colors')).toBeNull()
  })
})

describe('내 클라우드 공간 (2026-12-05)', () => {
  it('사용량 읽기 · 크기 표시', () => {
    expect(parseStorageUsage({ limit: 52428800, used: '1048576', detail: null })).toEqual({ limit: 52428800, used: 1048576, detail: null })
    expect(formatBytes(512)).toBe('512B')
    expect(formatBytes(12.34 * 1024 * 1024)).toBe('12MB')
    expect(formatBytes(1.25 * 1024 * 1024)).toBe('1.3MB')
  })

  it('계정 설정 카드: 종류별 사용량 · 80% 넘으면 안내 · 휴지통 비우기', async () => {
    const fake = createFakeSupabase()
    fake.control.insertDocument({ type: 'log', title: '로그', content: { text: '가'.repeat(100) } })
    fake.control.insertDocument({ type: 'handout', title: '지운 것', content: { text: 'x' }, deleted_at: '2026-12-01T00:00:00Z' })
    fake.control.storageUsed = 45 * 1024 * 1024
    renderApp('/settings', { client: fake.client })
    const card = (await screen.findByRole('heading', { name: '내 클라우드 공간' })).closest('section')!
    expect(await within(card).findByText('45MB')).toBeInTheDocument()
    expect(within(card).getByRole('status')).toHaveTextContent('공간의 90%를 쓰고 있어요')
    // 종류별 목록에 룰 파일은 없음 (2026-12-11)
    expect(within(card).getByText('롤꾸코드')).toBeInTheDocument()
    expect(within(card).queryByText('룰 파일')).not.toBeInTheDocument()
    // 사이드바도 같은 사용량
    const side = screen.getByRole('link', { name: /내 클라우드 공간 45MB \/ 50MB/ })
    expect(side).toHaveClass('is-warn')

    fireEvent.click(within(card).getByRole('button', { name: '휴지통 비우기' }))
    const dialog = screen.getByRole('dialog', { name: '휴지통을 비울까요?' })
    fireEvent.click(within(dialog).getByRole('button', { name: '영구 삭제' }))
    expect(await within(card).findByText('지운 문서 1개를 영구히 지웠어요.')).toBeInTheDocument()
    expect(fake.control.tables.documents.map((d) => d.title)).toEqual(['로그'])
    // 핸드아웃을 만든 적이 있으면 표시해 둔다 (샘플이 다시 생기지 않게)
    expect(fake.control.tables.profiles[0].prefs).toEqual({ sampleSeeded: true })
  })

  it('서버 준비 전(0006 전)이면 "준비 중"', async () => {
    const fake = createFakeSupabase()
    fake.control.storageMissing = true
    renderApp('/settings', { client: fake.client })
    const card = (await screen.findByRole('heading', { name: '내 클라우드 공간' })).closest('section')!
    expect(await within(card).findByText('사용량 표시는 준비 중이에요.')).toBeInTheDocument()
  })

  it('가득 차서 저장이 막히면: 저장소 오류 문구 + 용량 정리 안내 창 (닫으면 잠시 다시 안 뜸)', async () => {
    const fake = createFakeSupabase()
    renderApp('/', { client: fake.client })
    await screen.findByRole('navigation', { name: '주 메뉴' })
    fake.control.failNext = { message: 'storage quota exceeded', code: 'ORQ01', details: '', hint: '' }
    await act(async () => {
      await expect(createDocumentRepository(fake.client).create({ type: 'log', title: 'x', content: {} })).rejects.toThrow(QUOTA_MESSAGE)
    })
    const dialog = await screen.findByRole('dialog', { name: '클라우드 공간이 가득 찼어요' })
    expect(dialog).toHaveTextContent('이 기기에 그대로 남아 있어요')
    fireEvent.click(within(dialog).getAllByRole('button', { name: '닫기' }).at(-1)!)
    act(() => notifyQuotaFull())
    expect(screen.queryByRole('dialog', { name: '클라우드 공간이 가득 찼어요' })).toBeNull()
  })
})
