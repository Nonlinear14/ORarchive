import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { TopBrand } from '../../../components/Brand'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { Toast } from '../../../components/Toast'
import { copyText } from '../../../lib/clipboard'
import { useToast } from '../../../lib/useToast'
import { buildCcfolia, readCopyDefs } from '../ccfolia'
import { analyzeTemplate, computeSheet } from '../sheetSpec'
import { useAuth } from '../../../lib/auth/context'
import { formatRelativeTime } from '../../../lib/format'
import { ProfileView } from '../../character/editor/ProfileView'
import { resolveCharacter, themeColor } from '../../character/model'
import { fetchShared, type SharePayload } from '../shareStore'
import { SheetFrame } from '../SheetFrame'
import { LegalLinks } from '../../../pages/legal/LegalLayout'
import { REPORT_FORM_URL } from '../../../pages/legal/legalInfo'
import '../../character/character.css'
import '../sheet.css'

type State = { id: string; value: { payload: SharePayload; updatedAt: string } | null | 'error' }

/**
 * 공유한 캐릭터 시트 (`/share/:id`, 4-4 · 2026-11-30): 로그인 없이 열린다.
 * 인적사항 + 공유한 그 룰 · 그 버전의 시트(보기 화면). 편집 · 다른 탭 없음, 만든 사람 정보 없음.
 * 룰 파일의 코코포리아 복사 버튼은 시트 제목 줄 오른쪽에 (공유받은 GM 이 바로 말을 만들 수 있게, 2026-11-30).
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
        {/* 신고 (5단계): 외부 구글 폼, 새 탭 */}
        <a className="btn small shared-report" href={REPORT_FORM_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="alert" /> 신고
        </a>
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
        <LegalLinks className="shared-legal" />
      </main>
    </div>
  )
}

function SharedView({ payload, updatedAt }: { payload: SharePayload; updatedAt: string }) {
  // 저장된 인적사항도 화면에 쓰기 전에 한 번 더 검사 · 정규화한다
  const profile = resolveCharacter({ profile: payload.character.profile }, payload.character.name).profile
  const name = payload.character.name || '이름 없는 캐릭터'
  const { toast, show } = useToast()
  const tables = payload.rule.tables ?? {}
  const values = payload.version.values ?? {}
  const copyDefs = readCopyDefs(payload.rule.copy, [])
  // 클릭 안에서 곧바로 복사 (clipboard.ts)
  const copyCcfolia = (index: number) => {
    try {
      const results = computeSheet(analyzeTemplate(payload.rule.template), values, tables)
      copyText(JSON.stringify(buildCcfolia(copyDefs[index], results, { name, color: themeColor(profile) }))).then(
        () => show('복사했어요. 코코포리아 방에서 Ctrl+V(⌘+V)로 붙여 넣으세요.'),
        () => show('클립보드에 복사하지 못했어요. 브라우저 권한을 확인해 주세요.', 'error'),
      )
    } catch {
      show('코코포리아 말을 만들지 못했어요.', 'error')
    }
  }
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
          <span className="shared-actions">
            {copyDefs.map((d, i) => (
              <button key={d.label} type="button" className="btn small" onClick={() => copyCcfolia(i)}>
                <Icon name="copy" /> {d.label}
              </button>
            ))}
          </span>
        </h2>
        <div className="sheet-body">
          <SheetFrame
            template={payload.rule.template}
            styles={payload.rule.styles}
            tables={tables}
            values={values}
            editing={false}
            colors={Array.isArray(payload.colors) ? payload.colors : []}
            label={`${payload.rule.name} 시트`}
          />
        </div>
      </section>
      <footer className="shared-foot">ORarchive에서 공유한 캐릭터 시트{updatedAt && ` · ${formatRelativeTime(updatedAt)} 공유`}</footer>
      <Toast toast={toast} />
    </article>
  )
}
