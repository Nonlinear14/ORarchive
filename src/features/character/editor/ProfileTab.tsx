import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Icon } from '../../../components/Icon'
import { ColorField } from '../../handout/studio/DesignPanel'
import '../../handout/studio/HandoutStudio.css'
import { imageFileToSquares } from '../../log/roll20/editor/avatarImage'
import { CharacterAvatar } from '../CharacterCard'
import { accentStyle, cellGroup, labelKey, useLabelWidth } from './profileLayout'
import {
  addCustomColor,
  addFace,
  addField,
  inkOn,
  MAX_FACES,
  PALETTE_ROLES,
  removeFace,
  setLinkText,
  updateFace,
  fieldValue,
  isWebUrl,
  labelEditable,
  LOCKED_FIELDS,
  MAX_COLUMNS,
  MAX_CUSTOM_COLORS,
  MAX_PALETTE,
  moveField,
  removeCustomColor,
  removeField,
  setFieldLabel,
  setFieldValue,
  SOLO_FIELDS,
  themeColor,
  themeShades,
  togglePalette,
  type CharacterProfile,
  type DropTarget,
  type ProfileField,
} from '../model'
import { isPrivateUrl, PRIVATE_URL_MESSAGE } from '../../../lib/publicUrl'

/** 저널: 256px 정사각형 + 목록 카드용 200px (목록이 모든 캐릭터의 요약을 한 번에 받으므로 60KB 이하, 넘으면 JPG) */
const JOURNAL = { size: 256, maxLength: 260_000 }
const THUMB = { size: 200, maxLength: 60_000 }
/** 표정 (2026-12-11): 200px 정사각형, 한 장 120KB 이하 (최대 10장) */
const FACE = { size: 200, maxLength: 120_000 }

/** https 이미지 주소 검사 — 문제가 있으면 안내 글 */
function imageUrlError(v: string): string | null {
  if (!v.startsWith('https://') || !isWebUrl(v)) return 'https:// 로 시작하는 이미지 주소를 넣어 주세요.'
  if (isPrivateUrl(v)) return PRIVATE_URL_MESSAGE
  return null
}

/** 붙여넣기 · 끌어 놓기에서 이미지 파일 하나 */
function imageFrom(list: FileList | File[]): File | undefined {
  return [...list].find((f) => f.type.startsWith('image/'))
}

/** 표정 칸 (2026-12-11): 저널 아래 2열 — 그림(누르면 바꾸기 · 붙여넣기 · 끌어 놓기) · 이름 · ×, 끝에 + 표정 추가 */
function FacesEditor({ profile, onChange }: { profile: CharacterProfile; onChange(next: CharacterProfile): void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  // 바꿀 표정 id (없으면 새로 추가)
  const target = useRef<string | null>(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(profile)
  useEffect(() => {
    latest.current = profile
  })

  async function applyFile(file: File | undefined, id: string | null) {
    if (!file) return
    setError(null)
    try {
      const [image] = await imageFileToSquares(file, [FACE])
      const cur = latest.current
      onChange(id ? updateFace(cur, id, { image }) : addFace(cur, image))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const pick = (id: string | null) => {
    target.current = id
    fileRef.current?.click()
  }
  const full = profile.faces.length >= MAX_FACES

  return (
    <div className="cp-faces-edit">
      <div className="field-label">
        표정 {profile.faces.length}/{MAX_FACES}
      </div>
      <ul className="cp-faces" aria-label="표정 편집">
        {profile.faces.map((f, i) => (
          <li key={f.id} className="cp-face">
            <button
              type="button"
              className="cp-face-pic"
              title="누르면 그림 바꾸기 (붙여넣기 · 끌어 놓기도 돼요)"
              aria-label={`표정 ${i + 1} 그림 바꾸기`}
              onClick={() => pick(f.id)}
              onPaste={(e) => {
                const file = imageFrom(e.clipboardData.files)
                if (file) {
                  e.preventDefault()
                  void applyFile(file, f.id)
                }
              }}
              onDragOver={(e) => [...e.dataTransfer.types].includes('Files') && e.preventDefault()}
              onDrop={(e) => {
                const file = imageFrom(e.dataTransfer.files)
                if (!file) return
                e.preventDefault()
                void applyFile(file, f.id)
              }}
            >
              <img src={f.image} alt="" />
            </button>
            <div className="cp-face-row">
              <input
                className="field-input"
                value={f.name}
                placeholder="이름 (예: 웃음)"
                aria-label={`표정 ${i + 1} 이름`}
                maxLength={20}
                onChange={(e) => onChange(updateFace(profile, f.id, { name: e.target.value }))}
              />
              <button type="button" className="cp-face-remove" aria-label={`표정 ${i + 1} 지우기`} title="표정 지우기" onClick={() => onChange(removeFace(profile, f.id))}>
                ×
              </button>
            </div>
          </li>
        ))}
        {!full && (
          <li className="cp-face">
            <button
              type="button"
              className="cp-face-add"
              aria-label="표정 추가"
              title="이미지 고르기 (붙여넣기 · 끌어 놓기도 돼요)"
              onClick={() => pick(null)}
              onPaste={(e) => {
                const file = imageFrom(e.clipboardData.files)
                if (file) {
                  e.preventDefault()
                  void applyFile(file, null)
                }
              }}
              onDragOver={(e) => [...e.dataTransfer.types].includes('Files') && e.preventDefault()}
              onDrop={(e) => {
                const file = imageFrom(e.dataTransfer.files)
                if (!file) return
                e.preventDefault()
                void applyFile(file, null)
              }}
            >
              <Icon name="plus" />
              <span>표정 추가</span>
            </button>
          </li>
        )}
      </ul>
      {!full && (
        <div className="cp-journal-url">
          <input
            className="field-input"
            placeholder="또는 표정 이미지 주소 (https://…)"
            aria-label="표정 이미지 주소"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addUrl()}
          />
          <button type="button" className="btn small" disabled={!url.trim()} onClick={addUrl}>
            추가
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        aria-label="표정 이미지 파일"
        onChange={(e) => {
          void applyFile(e.target.files?.[0], target.current)
          e.target.value = ''
        }}
      />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )

  function addUrl() {
    const v = url.trim()
    const problem = imageUrlError(v)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    onChange(addFace(profile, v))
    setUrl('')
  }
}

function JournalBox({ profile, onChange }: { profile: CharacterProfile; onChange(next: CharacterProfile): void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const name = fieldValue(profile, 'name')

  async function applyFile(file: File | undefined | null) {
    if (!file) return
    setError(null)
    try {
      const [journal, thumb] = await imageFileToSquares(file, [JOURNAL, THUMB])
      onChange({ ...profile, journal, thumb })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  function applyUrl() {
    const v = url.trim()
    const problem = imageUrlError(v)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    onChange({ ...profile, journal: v, thumb: v })
    setUrl('')
  }

  return (
    <div className="cp-journal">
      <div
        className={`cp-journal-pic${over ? ' is-over' : ''}`}
        tabIndex={0}
        role="img"
        aria-label={profile.journal ? '저널 이미지 (붙여넣기로 바꿀 수 있어요)' : '저널 이미지 없음 (이미지를 붙여 넣거나 끌어 놓으세요)'}
        onPaste={(e) => {
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
          if (file) {
            e.preventDefault()
            void applyFile(file)
          }
        }}
        onDragOver={(e) => {
          if ([...e.dataTransfer.types].includes('Files')) {
            e.preventDefault()
            setOver(true)
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          setOver(false)
          void applyFile(e.dataTransfer.files[0])
        }}
      >
        <CharacterAvatar summary={{ thumb: profile.journal, color: themeColor(profile), name }} />
      </div>
      <div className="cp-journal-actions">
        <button type="button" className="btn small" onClick={() => fileRef.current?.click()}>
          <Icon name="image" /> 이미지 고르기
        </button>
        {profile.journal && (
          <button type="button" className="btn small" onClick={() => onChange({ ...profile, journal: '', thumb: '' })}>
            지우기
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        aria-label="저널 이미지 파일"
        onChange={(e) => {
          void applyFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <div className="cp-journal-url">
        <input
          className="field-input"
          placeholder="또는 이미지 주소 (https://…)"
          aria-label="저널 이미지 주소"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && applyUrl()}
        />
        <button type="button" className="btn small" disabled={!url.trim()} onClick={applyUrl}>
          적용
        </button>
      </div>
      <small className="field-help">파일 · 붙여넣기 · 끌어 놓기는 정사각형(높이 맞춤)으로 줄여 저장해요.</small>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <FacesEditor profile={profile} onChange={onChange} />
    </div>
  )
}

function ThemeField({ profile, onChange }: { profile: CharacterProfile; onChange(next: CharacterProfile): void }) {
  const color = themeColor(profile)
  const shades = themeShades(color)
  const pickRef = useRef<HTMLInputElement>(null)
  const latest = useRef(profile)
  useEffect(() => {
    latest.current = profile
  })
  // 색 고르기 창에서 고른 색이 정해질 때(change) 한 번만 더한다 — 끄는 동안(input)은 더하지 않는다
  useEffect(() => {
    const el = pickRef.current
    if (!el) return
    const onPick = () => onChange(addCustomColor(latest.current, el.value))
    el.addEventListener('change', onPick)
    return () => el.removeEventListener('change', onPick)
  }, [onChange])
  const chip = (c: string, custom: boolean) => {
    const at = profile.palette.indexOf(c)
    return (
      <span key={`${custom ? 'c' : 's'}${c}`} className={custom ? 'cp-chip is-custom' : 'cp-chip'}>
        <button
          type="button"
          style={{ background: c, color: inkOn(c) }}
          aria-pressed={at >= 0}
          aria-label={`${custom ? '직접 추가한 색 ' : ''}${c}${at >= 0 ? ` (${at + 1} ${PALETTE_ROLES[at]})` : ''}`}
          title={c}
          disabled={at < 0 && profile.palette.length >= MAX_PALETTE}
          onClick={() => onChange(togglePalette(profile, c))}
        >
          {at >= 0 ? at + 1 : ''}
        </button>
        {custom && (
          <button
            type="button"
            className="cp-chip-remove"
            aria-label={`직접 추가한 색 ${c} 지우기`}
            title="이 색 지우기"
            onClick={() => onChange(removeCustomColor(profile, c))}
          >
            ×
          </button>
        )}
      </span>
    )
  }
  return (
    <div className="cp-theme">
      <ColorField label="테마색" value={color} onChange={(hex) => onChange(setFieldValue(profile, 'color', hex.toLowerCase()))} />
      <div>
        <div className="field-label">
          인적사항 색 (테마색 9단계 · 직접 추가 {profile.customColors.length}/{MAX_CUSTOM_COLORS}에서 최대 {MAX_PALETTE}개)
        </div>
        <div className="cp-palette" role="group" aria-label="인적사항 색 고르기">
          {shades.map((c) => chip(c, false))}
          {profile.customColors.map((c) => chip(c, true))}
          {profile.customColors.length < MAX_CUSTOM_COLORS && (
            <button type="button" className="cp-chip-add" aria-label="색 직접 추가" title="색 직접 추가" onClick={() => pickRef.current?.click()}>
              <Icon name="plus" />
            </button>
          )}
          <input ref={pickRef} type="color" className="cp-chip-picker" defaultValue={color} tabIndex={-1} aria-hidden="true" />
        </div>
        <div className="cp-palette-picked">
          {profile.palette.length ? (
            <>
              고른 색
              {profile.palette.map((c, i) => (
                <span key={c} className="sw" style={{ background: c }} title={`${i + 1} ${PALETTE_ROLES[i]} · ${c}`} />
              ))}
              <button type="button" className="text-link" onClick={() => onChange({ ...profile, palette: [] })}>
                모두 빼기
              </button>
            </>
          ) : (
            '아직 고른 색이 없어요.'
          )}
        </div>
        <ol className="cp-palette-roles">
          {PALETTE_ROLES.map((role, i) => (
            <li key={role}>
              <span className="sw" style={profile.palette[i] ? { background: profile.palette[i] } : undefined} aria-hidden="true" />
              {i + 1} {role}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

type Hint = { id: string; target: DropTarget } | null

/** 끌어 놓을 자리: 칸 위쪽 · 아래쪽 1/4 은 새 줄, 나머지는 같은 줄 왼쪽 · 오른쪽 (줄이 3칸이면 새 줄) */
function dropTargetAt(e: DragEvent<HTMLElement>, profile: CharacterProfile, overId: string, dragId: string): DropTarget | null {
  const rect = e.currentTarget.getBoundingClientRect()
  const y = (e.clientY - rect.top) / Math.max(rect.height, 1)
  const x = (e.clientX - rect.left) / Math.max(rect.width, 1)
  const row = profile.rows.findIndex((r) => r.includes(overId))
  if (row < 0) return null
  const sameRow = profile.rows[row].includes(dragId)
  if (y < 0.25) return { kind: 'row', row, side: 'before' }
  if (y > 0.75) return { kind: 'row', row, side: 'after' }
  if (overId === dragId) return null
  // 한마디는 한 줄을 혼자 쓴다 (옆에 놓거나 옆으로 가지 않음)
  const solo = SOLO_FIELDS.has(dragId) || profile.rows[row].some((id) => SOLO_FIELDS.has(id))
  if (solo || (!sameRow && profile.rows[row].length >= MAX_COLUMNS)) return { kind: 'row', row, side: y < 0.5 ? 'before' : 'after' }
  return { kind: 'cell', id: overId, side: x < 0.5 ? 'before' : 'after' }
}

/** 외부 링크 칸 (2026-12-11): 대체 텍스트 + 주소 (http · https) */
function LinkInput({ field, onValue, onText }: { field: ProfileField; onValue(v: string): void; onText(v: string): void }) {
  const v = field.value.trim()
  const problem = !v ? null : !isWebUrl(v) ? 'http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.' : isPrivateUrl(v) ? PRIVATE_URL_MESSAGE : null
  return (
    <div className="cp-link-edit">
      <input
        id={`pf-${field.id}`}
        className="field-input"
        value={field.text ?? ''}
        placeholder="대체 텍스트 (예: 캐릭터 설정 노트)"
        aria-label={`${field.label || '외부 링크'} 대체 텍스트`}
        onChange={(e) => onText(e.target.value)}
      />
      <input
        className="field-input"
        value={field.value}
        placeholder="https://…"
        aria-label={`${field.label || '외부 링크'} 주소`}
        inputMode="url"
        onChange={(e) => onValue(e.target.value)}
      />
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}

function FieldInput({ field, onValue }: { field: ProfileField; onValue(v: string): void }) {
  const id = `pf-${field.id}`
  if (field.kind === 'text')
    return (
      <textarea
        id={id}
        className="field-input"
        value={field.value}
        onChange={(e) => onValue(e.target.value)}
        aria-label={field.label || '이름 없는 칸'}
      />
    )
  return (
    <input id={id} className="field-input" value={field.value} onChange={(e) => onValue(e.target.value)} aria-label={field.label || '이름 없는 칸'} />
  )
}

/** 인적사항 탭: 왼쪽 저널, 오른쪽 칸 (한 줄 최대 3칸, 머리의 ⠿ 를 끌어 옮김) */
export function ProfileTab({ profile, onChange }: { profile: CharacterProfile; onChange(next: CharacterProfile): void }) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [hint, setHint] = useState<Hint>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const byId = new Map(profile.fields.map((f) => [f.id, f]))
  const panelRef = useRef<HTMLDivElement>(null)
  // 칸 이름 입력란의 안쪽 여백 · 테두리만큼 더한다
  useLabelWidth(panelRef, labelKey(profile), 16)

  function drop() {
    if (dragId && hint) onChange(moveField(profile, dragId, hint.target))
    setDragId(null)
    setHint(null)
  }

  return (
    <div className="cp-layout" style={accentStyle(profile)}>
      <JournalBox profile={profile} onChange={onChange} />
      <div className="cp-panel cp-profile" ref={panelRef}>
        <div
          className="cp-rows"
          onDragEnd={() => {
            setDragId(null)
            setHint(null)
          }}
        >
          {profile.rows.map((row, r) => {
            const rowHint = hint && hint.target.kind === 'row' && hint.target.row === r ? hint.target.side : null
            return (
              <div
                key={row.join('|')}
                className={`cp-row${rowHint === 'before' ? ' drop-before' : rowHint === 'after' ? ' drop-after' : ''}`}
                style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}
              >
                {row.map((fid) => {
                  const field = byId.get(fid)
                  if (!field) return null
                  const cellHint = hint && hint.target.kind === 'cell' && hint.target.id === fid ? hint.target.side : null
                  const locked = !!field.builtin && LOCKED_FIELDS.has(field.builtin)
                  return (
                    <div
                      key={fid}
                      className={`cp-field${dragId === fid ? ' is-dragging' : ''}${cellHint === 'before' ? ' drop-left' : cellHint === 'after' ? ' drop-right' : ''}`}
                      data-field-id={fid}
                      onDragOver={(e) => {
                        if (!dragId) return
                        e.preventDefault()
                        const target = dropTargetAt(e, profile, fid, dragId)
                        setHint(target ? { id: fid, target } : null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        drop()
                      }}
                    >
                      {field.builtin === 'saying' ? (
                        <div className="cp-saying-edit">
                          <span
                            className="cp-grip"
                            draggable
                            role="button"
                            tabIndex={-1}
                            aria-label="한마디 옮기기 (끌기)"
                            title="끌어서 옮기기"
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move'
                              e.dataTransfer.setData('text/plain', fid)
                              setDragId(fid)
                            }}
                          >
                            ⠿
                          </span>
                          <input
                            id={`pf-${fid}`}
                            className="cp-saying-input"
                            value={field.value}
                            placeholder="한마디를 입력하세요"
                            aria-label="한마디"
                            onChange={(e) => onChange(setFieldValue(profile, fid, e.target.value))}
                          />
                        </div>
                      ) : (
                        <div className="cp-cell is-edit" data-group={cellGroup(row)}>
                          <span
                            className="cp-grip"
                            draggable
                            role="button"
                            tabIndex={-1}
                            aria-label={`${field.label || '칸'} 옮기기 (끌기)`}
                            title="끌어서 옮기기 (한 줄에 3칸까지)"
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move'
                              e.dataTransfer.setData('text/plain', fid)
                              setDragId(fid)
                            }}
                          >
                            ⠿
                          </span>
                          <div className="cp-lab">
                            <span className="cp-lab-measure" aria-hidden="true" data-label={field.label || '칸 이름'} />
                            {!labelEditable(field) ? (
                              <label className="cp-lab-text" htmlFor={`pf-${fid}`}>
                                {field.label}
                              </label>
                            ) : (
                              <input
                                className="cp-name-input"
                                value={field.label}
                                autoFocus={focusId === fid}
                                onFocus={(e) => {
                                  if (focusId !== fid) return
                                  e.target.select()
                                  setFocusId(null)
                                }}
                                placeholder="칸 이름"
                                aria-label="칸 이름"
                                onChange={(e) => onChange(setFieldLabel(profile, fid, e.target.value))}
                              />
                            )}
                          </div>
                          <span className="cp-sep" aria-hidden="true">
                            |
                          </span>
                          <div className="cp-val">
                            {field.kind === 'color' ? (
                              <ThemeField profile={profile} onChange={onChange} />
                            ) : field.kind === 'link' ? (
                              <LinkInput
                                field={field}
                                onValue={(v) => onChange(setFieldValue(profile, fid, v))}
                                onText={(v) => onChange(setLinkText(profile, fid, v))}
                              />
                            ) : (
                              <FieldInput field={field} onValue={(v) => onChange(setFieldValue(profile, fid, v))} />
                            )}
                          </div>
                          {locked ? (
                            <span className="cp-remove-gap" aria-hidden="true" />
                          ) : (
                            <button
                              type="button"
                              className="cp-remove"
                              aria-label={`${field.label || '칸'} 지우기`}
                              title="칸 지우기"
                              onClick={() => onChange(removeField(profile, fid))}
                            >
                              <Icon name="trash" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
        <div className="cp-add">
          <button
            type="button"
            className="btn small"
            onClick={() => {
              const added = addField(profile, 'line')
              setFocusId(added.id)
              onChange(added.profile)
            }}
          >
            <Icon name="plus" /> 한 줄 칸 추가
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              const added = addField(profile, 'text')
              setFocusId(added.id)
              onChange(added.profile)
            }}
          >
            <Icon name="plus" /> 여러 줄 칸 추가
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              const added = addField(profile, 'link')
              setFocusId(added.id)
              onChange(added.profile)
            }}
          >
            <Icon name="external" /> 외부 링크 추가
          </button>
        </div>
        <p className="cp-help">
          칸 이름 왼쪽의 ⠿ 를 끌어 옮겨요. 다른 칸의 왼쪽 · 오른쪽에 놓으면 한 줄에 3칸까지 나란히, 위 · 아래 끝에 놓으면 새 줄이 돼요.
        </p>
      </div>
    </div>
  )
}
