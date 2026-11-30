import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { TopBrand } from '../../../components/Brand'
import { LoadingState } from '../../../components/LoadingState'
import { useAuth } from '../../../lib/auth/context'
import { formatRelativeTime } from '../../../lib/format'
import { ProfileView } from '../../character/editor/ProfileView'
import { resolveCharacter, themeColor } from '../../character/model'
import { fetchShared, type SharePayload } from '../shareStore'
import { SheetFrame } from '../SheetFrame'
import '../../character/character.css'
import '../sheet.css'

type State = { id: string; value: { payload: SharePayload; updatedAt: string } | null | 'error' }

/**
 * 공유한 캐릭터 시트 (`/share/:id`, 4-4 · 2026-11-30): 로그인 없이 열린다.
 * 인적사항 + 공유한 그 룰 · 그 버전의 시트(보기 화면). 편집 · 복사 · 다른 탭 없음, 만든 사람 정보 없음.
 */
export default function SharedSheetPage() {
  const { id = '' } = useParams()
  const { client } = useAuth()
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    if (!client) return
    let alive = true
    fetchShared(client, id).then(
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
      </header>
      <main className="shared-main">
        {!client || current === 'error' ? (
          <p className="shared-gone">시트를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</p>
        ) : current === undefined ? (
          <LoadingState label="공유한 시트를 불러오는 중…" />
        ) : current === null ? (
          <p className="shared-gone">공유가 끝났거나 없는 링크예요.</p>
        ) : (
          <SharedView payload={current.payload} updatedAt={current.updatedAt} />
        )}
      </main>
    </div>
  )
}

function SharedView({ payload, updatedAt }: { payload: SharePayload; updatedAt: string }) {
  // 저장된 인적사항도 화면에 쓰기 전에 한 번 더 검사 · 정규화한다
  const profile = resolveCharacter({ profile: payload.character.profile }, payload.character.name).profile
  const name = payload.character.name || '이름 없는 캐릭터'
  return (
    <article className="shared-sheet">
      <div className="eyebrow">SHARED CHARACTER SHEET</div>
      <h1 className="shared-name">
        <span className="char-dot" style={{ background: themeColor(profile) }} aria-hidden="true" />
        {name}
      </h1>
      <section className="shared-section" aria-label="인적사항">
        <h2>인적사항</h2>
        <ProfileView profile={profile} />
      </section>
      <section className="shared-section" aria-label="캐릭터 시트">
        <h2>
          캐릭터 시트 <span className="shared-rule">{payload.rule.name}</span>
          <span className="shared-version">버전 {payload.version.name}</span>
        </h2>
        <div className="sheet-body">
          <SheetFrame
            template={payload.rule.template}
            styles={payload.rule.styles}
            tables={payload.rule.tables ?? {}}
            values={payload.version.values ?? {}}
            editing={false}
            colors={Array.isArray(payload.colors) ? payload.colors : []}
            label={`${payload.rule.name} 시트`}
          />
        </div>
      </section>
      <footer className="shared-foot">ORarchive에서 공유한 캐릭터 시트{updatedAt && ` · ${formatRelativeTime(updatedAt)} 공유`}</footer>
    </article>
  )
}
