import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../../test/fakeSupabase'
import { renderApp } from '../../test/renderApp'

describe('주사위 계산기 화면 (/dice)', () => {
  beforeEach(() => localStorage.clear())

  it('빠른 굴림 · 직접 입력(비교) · CoC 표 · 최근 기록', async () => {
    renderApp('/dice', { client: createFakeSupabase().client })
    expect(await screen.findByRole('heading', { level: 1, name: '주사위 계산기' })).toBeInTheDocument()
    for (const m of [4, 6, 8, 10, 12, 20, 100]) expect(screen.getByRole('button', { name: `1D${m}` })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '1D20' }))
    const history = screen.getByRole('region', { name: '최근 기록' })
    expect(within(history).getAllByRole('listitem')).toHaveLength(1)
    expect(within(history).getByText('1D20')).toBeInTheDocument()

    // 직접 입력: 3D6 ≥ 3 은 늘 성공
    fireEvent.change(screen.getByLabelText('주사위 수'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('면 수'), { target: { value: '6' } })
    fireEvent.change(screen.getByLabelText('비교'), { target: { value: '≥' } })
    fireEvent.change(screen.getByLabelText('비교할 숫자'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: '굴리기' }))
    expect(screen.getAllByText('3D6≥3').length).toBeGreaterThan(0)
    expect(screen.getAllByText('성공').length).toBeGreaterThan(0)

    // 곱하기 · 더하기: 1D6 × 10 + 5 ≥ 15 는 늘 성공
    fireEvent.change(screen.getByLabelText('주사위 수'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('곱하기'), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText('더하기'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('비교할 숫자'), { target: { value: '15' } })
    fireEvent.click(screen.getByRole('button', { name: '굴리기' }))
    expect(screen.getAllByText('1D6×10+5≥15').length).toBe(2)
    expect(screen.getAllByText(/^\d × 10 \+ 5$/).length).toBe(2)
    fireEvent.change(screen.getByLabelText('곱하기'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: '굴리기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('×는 1~100 사이로 적어 주세요.')
    fireEvent.change(screen.getByLabelText('곱하기'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('더하기'), { target: { value: '' } })

    // 잘못된 입력
    fireEvent.change(screen.getByLabelText('면 수'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: '굴리기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('면 수는 2~1000')

    // CoC: 시행 2회, 백스토리 포함
    const cocCard = screen.getByRole('region', { name: 'CoC 탐사자 특성치 뽑기' })
    fireEvent.change(within(cocCard).getByLabelText('시행 횟수'), { target: { value: '2' } })
    fireEvent.click(within(cocCard).getByRole('button', { name: '백스토리 포함하기' }))
    const table = within(cocCard).getByRole('table', { name: '탐사자 만들기 (2회 굴림)' })
    expect(within(table).getByText('백스토리 (수호자 룰북 43~45p)')).toBeInTheDocument()
    expect(within(table).getAllByRole('row')).toHaveLength(9 + 1 + 5)
    expect(within(history).getByText('탐사자 만들기 2회 · 백스토리 포함')).toBeInTheDocument()

    // 랜덤 선택하기: 중복 없이 / 독립시행 / 오류
    const pickCard = screen.getByRole('region', { name: '랜덤 선택하기' })
    fireEvent.change(within(pickCard).getByLabelText('선택지'), { target: { value: '사과, 배' } })
    fireEvent.change(within(pickCard).getByLabelText('선택 수'), { target: { value: '3' } })
    fireEvent.click(within(pickCard).getByRole('button', { name: '고르기' }))
    expect(within(pickCard).getByRole('alert')).toHaveTextContent('선택지(2개)보다 많이 고를 수 없어요.')
    fireEvent.click(within(pickCard).getByLabelText('독립시행'))
    fireEvent.click(within(pickCard).getByRole('button', { name: '고르기' }))
    expect(within(pickCard).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(pickCard).getByText('랜덤 선택 3개 (독립시행)')).toBeInTheDocument()
    expect(within(pickCard).getAllByRole('listitem')).toHaveLength(3)
    expect(within(history).getByText('랜덤 선택 3개 (독립시행)')).toBeInTheDocument()

    // 이 기기에 남고, 지우기
    expect(JSON.parse(localStorage.getItem('folio-dice-history') ?? '[]')).toHaveLength(5)
    fireEvent.click(within(history).getByRole('button', { name: '기록 지우기' }))
    expect(within(history).queryAllByRole('listitem')).toHaveLength(0)
    expect(localStorage.getItem('folio-dice-history')).toBeNull()
  })
})
