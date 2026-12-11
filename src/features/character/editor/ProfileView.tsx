import { useRef } from 'react'
import { Icon } from '../../../components/Icon'
import { CharacterAvatar } from '../CharacterCard'
import { fieldValue, linkHref, PALETTE_ROLES, themeColor, type CharacterProfile, type ProfileField } from '../model'
import { accentStyle, cellGroup, labelKey, useLabelWidth } from './profileLayout'

/** 보기 화면에서 그릴 칸 (내용이 없으면 그리지 않는다 — 2026-11-29) */
function hasContent(field: ProfileField): boolean {
  if (field.kind === 'color') return true
  if (field.kind === 'link') return field.value.trim() !== '' || (field.text ?? '').trim() !== ''
  return field.value.trim() !== ''
}

function ThemeView({ profile }: { profile: CharacterProfile }) {
  const color = themeColor(profile)
  return (
    <div className="cv-theme">
      <span className="cv-swatch" style={{ background: color }} aria-hidden="true" />
      <span className="cv-hex">{color}</span>
      {profile.palette.length > 0 && (
        <span className="cv-sheet-colors" aria-label="고른 색">
          고른 색
          {profile.palette.map((c, i) => (
            <span key={c} className="cv-swatch small" style={{ background: c }} title={`${i + 1} ${PALETTE_ROLES[i]} · ${c}`} />
          ))}
        </span>
      )}
    </div>
  )
}

/** 외부 링크 (2026-12-11): 대체 텍스트(비면 주소) + 새 탭 아이콘. 쓸 수 없는 주소면 글자만 */
function LinkView({ field }: { field: ProfileField }) {
  const href = linkHref(field)
  const label = (field.text ?? '').trim() || field.value.trim()
  if (!href) return <div className="cv-value">{label}</div>
  return (
    <a className="cv-link" href={href} target="_blank" rel="noopener noreferrer nofollow" title={href}>
      <span>{label}</span>
      <Icon name="external" />
    </a>
  )
}

/** 표정 (2026-12-11): 저널 아래 2열, 이름이 있으면 그림 아래 */
export function FacesView({ profile }: { profile: CharacterProfile }) {
  if (!profile.faces.length) return null
  return (
    <ul className="cp-faces" aria-label="표정">
      {profile.faces.map((f) => (
        <li key={f.id} className="cp-face">
          <img className="cp-face-pic" src={f.image} alt={f.name || '표정'} loading="lazy" />
          {f.name.trim() && <span className="cp-face-name">{f.name}</span>}
        </li>
      ))}
    </ul>
  )
}

/** 인적사항 보기 (편집 전): 저널 · 표정 · 한마디 인용 · `항목명 | 내용` (여러 줄은 내용 시작점에 맞춰 들여쓰기) */
export function ProfileView({ profile }: { profile: CharacterProfile }) {
  const byId = new Map(profile.fields.map((f) => [f.id, f]))
  const rows = profile.rows
    .map((row) => row.map((id) => byId.get(id)).filter((f): f is ProfileField => !!f && hasContent(f)))
    .filter((row) => row.length)
  const panelRef = useRef<HTMLDivElement>(null)
  useLabelWidth(panelRef, labelKey(profile) + rows.map((r) => r.map((f) => f.id).join(',')).join('/'))
  return (
    <div className="cp-layout" style={accentStyle(profile)}>
      <div className="cp-journal">
        <div className="cp-journal-pic">
          <CharacterAvatar summary={{ thumb: profile.journal, color: themeColor(profile), name: fieldValue(profile, 'name') }} />
        </div>
        <FacesView profile={profile} />
      </div>
      <div className="cp-panel cp-profile cv-panel" ref={panelRef}>
        {rows.length === 0 && <p className="char-muted">아직 적은 인적사항이 없어요. 편집을 눌러 채워 보세요.</p>}
        {rows.map((row) => (
          <div key={row.map((f) => f.id).join('|')} className="cp-row" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
            {row.map((field) =>
              field.builtin === 'saying' ? (
                <blockquote key={field.id} className="cp-saying">
                  {field.value}
                </blockquote>
              ) : (
                <div key={field.id} className="cp-cell" data-group={cellGroup(row)}>
                  <div className="cp-lab">
                    <span className="cp-lab-measure" aria-hidden="true" data-label={field.label} />
                    <span className="cp-lab-text">{field.label}</span>
                  </div>
                  <span className="cp-sep" aria-hidden="true">
                    |
                  </span>
                  <div className="cp-val">
                    {field.kind === 'color' ? (
                      <ThemeView profile={profile} />
                    ) : field.kind === 'link' ? (
                      <LinkView field={field} />
                    ) : (
                      <div className="cv-value">{field.value}</div>
                    )}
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
