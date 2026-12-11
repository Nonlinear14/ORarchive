import { useEffect, useState, type CSSProperties } from 'react'
import { useParams } from 'react-router'
import { TopBrand } from '../../../components/Brand'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { useAuth } from '../../../lib/auth/context'
import { formatRelativeTime } from '../../../lib/format'
import { LegalLinks } from '../../../pages/legal/LegalLayout'
import { REPORT_FORM_URL } from '../../../pages/legal/legalInfo'
import { ProfileView } from '../editor/ProfileView'
import { nameStyle } from '../editor/profileLayout'
import { resolveCharacter, themeColor, UNNAMED_CHARACTER } from '../model'
import { fetchSharedProfile, type SharedProfile } from '../profileShare'
import '../character.css'
import '../../sheet/sheet.css'

type State = { id: string; value: SharedProfile | null | 'error' }

/**
 * 공유한 캐릭터 인적사항 (`/share/character/:id`, 2026-12-11 · 0010): 로그인 없이 열린다.
 * 이름 · 저널 · 표정 · 인적사항 칸 (보기 화면). 늘 지금 저장된 내용, 편집 · 시트 · 시나리오 기록 · 만든 사람 정보 없음.
 */
export default function SharedProfilePage() {
  const { id = '' } = useParams()
  const { client } = useAuth()
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    if (!client) return
    let alive = true
    fetchSharedProfile(client, id).then(
      (value) => alive && setState({ id, value }),
      () => alive && setState({ id, value: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [client, id])

  const current = state?.id === id ? state.value : undefined
  return (
    <div className="shared-page">
      <header className="shared-top">
        <TopBrand />
        {/* 신고: 외부 구글 폼, 새 탭 */}
        <a className="btn small shared-report" href={REPORT_FORM_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="alert" /> 신고
        </a>
      </header>
      <main className="shared-main">
        {!client || current === 'error' ? (
          <p className="shared-gone">캐릭터를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</p>
        ) : current === undefined ? (
          <LoadingState label="공유한 캐릭터를 불러오는 중…" />
        ) : current === null ? (
          <p className="shared-gone">공유가 끝났거나 없는 링크예요.</p>
        ) : (
          <SharedView shared={current} />
        )}
        <LegalLinks className="shared-legal" />
      </main>
    </div>
  )
}

function SharedView({ shared }: { shared: SharedProfile }) {
  // 저장된 인적사항도 화면에 쓰기 전에 한 번 더 검사 · 정규화한다 (이미지 · 링크 주소 포함)
  const profile = resolveCharacter({ profile: shared.profile }, shared.name).profile
  const name = profile.fields.find((f) => f.builtin === 'name')?.value.trim() || (shared.name !== UNNAMED_CHARACTER && shared.name) || '이름 없는 캐릭터'
  const ns = nameStyle(profile)
  return (
    <article className="shared-sheet">
      <div className="eyebrow">SHARED CHARACTER</div>
      <h1 className={`shared-name${ns ? ' char-name-colored' : ''}`} style={ns as CSSProperties | undefined}>
        <span className="char-dot" style={{ background: themeColor(profile) }} aria-hidden="true" />
        {name}
      </h1>
      <ProfileView profile={profile} />
      <footer className="shared-foot">ORarchive에서 공유한 캐릭터{shared.updatedAt && ` · ${formatRelativeTime(shared.updatedAt)} 저장`}</footer>
    </article>
  )
}
