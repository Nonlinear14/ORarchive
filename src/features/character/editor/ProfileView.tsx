import { CharacterAvatar } from '../CharacterCard'
import { fieldValue, themeColor, type CharacterProfile, type ProfileField } from '../model'

/** 보기 화면의 칸 하나 (내용이 없으면 그리지 않는다 — 2026-11-29) */
function hasContent(field: ProfileField, profile: CharacterProfile): boolean {
  if (field.kind === 'color') return true
  return field.value.trim() !== '' || (field.builtin === 'color' && profile.palette.length > 0)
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

/** 인적사항 보기 (편집 전): 저널 · 한마디 인용 · 칸 이름 + 내용 */
export function ProfileView({ profile }: { profile: CharacterProfile }) {
  const byId = new Map(profile.fields.map((f) => [f.id, f]))
  const rows = profile.rows
    .map((row) => row.map((id) => byId.get(id)).filter((f): f is ProfileField => !!f && hasContent(f, profile)))
    .filter((row) => row.length)
  return (
    <div className="cp-layout">
      <div className="cp-journal">
        <div className="cp-journal-pic">
          <CharacterAvatar summary={{ thumb: profile.journal, color: themeColor(profile), name: fieldValue(profile, 'name') }} />
        </div>
      </div>
      <div className="cp-panel cv-panel">
        {rows.length === 0 && <p className="char-muted">아직 적은 인적사항이 없어요. 편집을 눌러 채워 보세요.</p>}
        {rows.map((row) => (
          <div key={row.map((f) => f.id).join('|')} className="cp-row" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
            {row.map((field) =>
              field.builtin === 'saying' ? (
                <blockquote key={field.id} className="cp-saying">
                  {field.value}
                </blockquote>
              ) : (
                <div key={field.id} className="cv-field">
                  <div className="cv-label">{field.label}</div>
                  {field.kind === 'color' ? (
                    <ThemeView profile={profile} />
                  ) : (
                    <div className={field.kind === 'text' ? 'cv-value is-text' : 'cv-value'}>{field.value}</div>
                  )}
                </div>
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
