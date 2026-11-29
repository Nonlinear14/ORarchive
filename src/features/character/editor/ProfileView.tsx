import { useRef } from 'react'
import { CharacterAvatar } from '../CharacterCard'
import { fieldValue, themeColor, type CharacterProfile, type ProfileField } from '../model'
import { accentStyle, cellGroup, labelKey, useLabelWidth } from './profileLayout'

/** 보기 화면에서 그릴 칸 (내용이 없으면 그리지 않는다 — 2026-11-29) */
function hasContent(field: ProfileField): boolean {
  return field.kind === 'color' || field.value.trim() !== ''
}

function ThemeView({ profile }: { profile: CharacterProfile }) {
  const color = themeColor(profile)
  return (
    <div className="cv-theme">
      <span className="cv-swatch" style={{ background: color }} aria-hidden="true" />
      <span className="cv-hex">{color}</span>
      {profile.palette.length > 0 && (
        <span className="cv-sheet-colors" aria-label="시트 색">
          시트 색
          {profile.palette.map((c, i) => (
            <span key={c} className="cv-swatch small" style={{ background: c }} title={`시트 색 ${i + 1} · ${c}`} />
          ))}
        </span>
      )}
    </div>
  )
}

/** 인적사항 보기 (편집 전): 저널 · 한마디 인용 · `항목명 | 내용` (여러 줄은 내용 시작점에 맞춰 들여쓰기) */
export function ProfileView({ profile }: { profile: CharacterProfile }) {
  const byId = new Map(profile.fields.map((f) => [f.id, f]))
  const rows = profile.rows
    .map((row) => row.map((id) => byId.get(id)).filter((f): f is ProfileField => !!f && hasContent(f)))
    .filter((row) => row.length)
  const panelRef = useRef<HTMLDivElement>(null)
  useLabelWidth(panelRef, labelKey(profile) + rows.map((r) => r.map((f) => f.id).join(',')).join('/'))
  return (
    <div className="cp-layout">
      <div className="cp-journal">
        <div className="cp-journal-pic">
          <CharacterAvatar summary={{ thumb: profile.journal, color: themeColor(profile), name: fieldValue(profile, 'name') }} />
        </div>
      </div>
      <div className="cp-panel cp-profile cv-panel" ref={panelRef} style={accentStyle(profile)}>
        {rows.length === 0 && <p className="char-muted">아직 적은 인적사항이 없어요. 편집을 눌러 채워 보세요.</p>}
        {rows.map((row) => (
          <div key={row.map((f) => f.id).join('|')} className="cp-row" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
            {row.map((field, i) =>
              field.builtin === 'saying' ? (
                <blockquote key={field.id} className="cp-saying">
                  {field.value}
                </blockquote>
              ) : (
                <div key={field.id} className="cp-cell" data-group={cellGroup(row, i)}>
                  <div className="cp-lab">
                    <span className="cp-lab-measure" aria-hidden="true" data-label={field.label} />
                    <span className="cp-lab-text">{field.label}</span>
                  </div>
                  <span className="cp-sep" aria-hidden="true">
                    |
                  </span>
                  <div className="cp-val">
                    {field.kind === 'color' ? <ThemeView profile={profile} /> : <div className="cv-value">{field.value}</div>}
                  </div>
                </div>
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
