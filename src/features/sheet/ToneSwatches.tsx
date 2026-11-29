/** 룰 칩 색 8가지 (--chip-r1~8) */
const TONE_NAMES = ['빨강', '주황', '노랑', '녹색', '청록', '파랑', '보라', '분홍']

export function ToneSwatches({ value, onChange, label = '칩 색' }: { value: number; onChange(tone: number): void; label?: string }) {
  return (
    <div className="tone-swatches" role="radiogroup" aria-label={label}>
      {TONE_NAMES.map((name, i) => (
        <button
          key={name}
          type="button"
          role="radio"
          aria-checked={value === i + 1}
          aria-label={name}
          title={name}
          className={`tone-swatch rule-tone-${i + 1}${value === i + 1 ? ' is-on' : ''}`}
          onClick={() => onChange(i + 1)}
        />
      ))}
    </div>
  )
}
