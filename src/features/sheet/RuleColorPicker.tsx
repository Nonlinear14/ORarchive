import { useEffect, useRef } from 'react'
import { Icon } from '../../components/Icon'
import { ToneSwatches } from './ToneSwatches'

/**
 * 룰 칩 색 고르기 (내 룰 관리, 2026-12-11): 8색 프리셋 + "+" 로 직접 고른 색.
 * 값은 `r1`~`r8` 또는 `#rrggbb`. 직접 고른 색은 프리셋 오른쪽에 동그라미로 보이고 고른 상태가 된다.
 */
export function RuleColorPicker({ value, onChange, label = '칩 색' }: { value: string; onChange(color: string): void; label?: string }) {
  const pickRef = useRef<HTMLInputElement>(null)
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })
  // 색 고르기 창에서 고른 색이 정해질 때(change) 한 번만 — 끄는 동안(input)은 바꾸지 않는다
  useEffect(() => {
    const el = pickRef.current
    if (!el) return
    const onPick = () => latest.current(el.value.toLowerCase())
    el.addEventListener('change', onPick)
    return () => el.removeEventListener('change', onPick)
  }, [])
  const custom = /^#[0-9a-f]{6}$/i.test(value) ? value : null
  return (
    <div className="rule-color-picker">
      <ToneSwatches value={custom ? 0 : Number(value.slice(1)) || 0} onChange={(t) => onChange(`r${t}`)} label={label} />
      {custom && (
        <span className="tone-swatch is-on is-custom" style={{ background: custom }} role="img" aria-label={`직접 고른 색 ${custom}`} title={custom} />
      )}
      <button type="button" className="rule-color-add" aria-label="색 직접 고르기" title="색 직접 고르기" onClick={() => pickRef.current?.click()}>
        <Icon name="plus" />
      </button>
      <input ref={pickRef} type="color" className="cp-chip-picker" defaultValue={custom ?? '#4a5a8c'} tabIndex={-1} aria-hidden="true" />
    </div>
  )
}
