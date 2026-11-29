import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import '../../../components/DocumentList.css'
import { Icon } from '../../../components/Icon'
import { ListSearch } from '../../../components/ListSearch'
import { LoadingState } from '../../../components/LoadingState'
import { PageHeading } from '../../../components/PageHeading'
import { Pagination } from '../../../components/Pagination'
import { documentPath, type DocumentSummary } from '../../../lib/documents'
import { formatRelativeTime } from '../../../lib/format'
import { matchesTitle } from '../../../lib/listSearch'
import { scrollListTop } from '../../../lib/scrollListTop'
import { useMyDocuments } from '../../../lib/useMyDocuments'
import { usePage } from '../../../lib/usePage'
import { useRepository } from '../../../lib/useRepository'
import { CharacterAvatar, CharacterCard, RuleChips } from '../CharacterCard'
import { characterSummaryOf, NEW_CHARACTER_PATH } from '../model'
import '../character.css'

type ArchiveView = 'grid' | 'list'
const VIEW_STORAGE_KEY = 'folio-character-view'

function readView(): ArchiveView {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'grid'
  } catch {
    return 'grid'
  }
}

/** 삭제 확인 문구 (2026-11-29: 룰 전체 삭제처럼 입력해야 지워진다) */
export const DELETE_CHARACTER_TEXT = 'delete character'

function CharacterTable({ docs, onDelete }: { docs: DocumentSummary[]; onDelete(doc: DocumentSummary): void }) {
  const navigate = useNavigate()
  return (
    <div className="library-list chara-table" role="table" aria-label="캐릭터 목록">
      <div className="list-head" role="row">
        <div role="columnheader">이름</div>
        <div role="columnheader">기록</div>
        <div role="columnheader">룰</div>
        <div role="columnheader">수정 날짜</div>
        <div role="columnheader">
          <span className="sr-only">작업</span>
        </div>
      </div>
      {docs.map((doc) => {
        const s = characterSummaryOf(doc)
        const name = s.name || '이름 없는 캐릭터'
        return (
          <div className="list-row" role="row" key={doc.id}>
            <div role="cell">
              <Link to={documentPath('character', doc.id)} className="item-title">
                <CharacterAvatar summary={s} className="item-square" />
                <span className="item-name">{name}</span>
              </Link>
            </div>
            <div role="cell" className="cell-count">
              시나리오 {s.scenarios}
            </div>
            <div role="cell" className="cell-rules">
              <RuleChips rules={s.rules} />
            </div>
            <div role="cell" className="cell-date">
              <time dateTime={doc.updated_at} title={new Date(doc.updated_at).toLocaleString('ko-KR')}>
                {formatRelativeTime(doc.updated_at)}
              </time>
            </div>
            <div role="cell" className="list-actions">
              <button type="button" className="row-icon is-delete" aria-label={`${name} 삭제`} title="삭제" onClick={() => onDelete(doc)}>
                <Icon name="trash" />
              </button>
              <button
                type="button"
                className="row-icon"
                aria-label={`${name} 열기`}
                title="열기"
                onClick={() => navigate(documentPath('character', doc.id))}
              >
                <Icon name="chev" />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** /characters — 캐릭터 아카이브 (미리보기 · 목록, 검색, 12개씩) */
export default function CharacterArchivePage() {
  const repo = useRepository()
  const { status, docs, error, reload, removeLocal } = useMyDocuments()
  const characters = docs.filter((doc) => doc.type === 'character')
  const [view, setView] = useState<ArchiveView>(readView)
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState<DocumentSummary | null>(null)
  const shown = characters.filter((doc) => matchesTitle(characterSummaryOf(doc).name || doc.title, query))
  const { page, total, setPage, visible } = usePage(shown)
  const listTop = useRef<HTMLDivElement>(null)

  function changeView(next: ArchiveView) {
    setView(next)
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next)
    } catch {
      // 기억하지 못해도 이번 방문에는 적용된다
    }
  }

  return (
    <>
      <PageHeading
        title="캐릭터 아카이브"
        eyebrow="CHARACTER ARCHIVE / LIST"
        description="만든 캐릭터를 모아 보고, 룰마다 시트와 다녀온 시나리오를 기록하세요."
        action={
          <div className="archive-actions">
            <div className="segmented view-toggle" role="radiogroup" aria-label="보기 방식">
              {(
                [
                  ['grid', '미리보기'],
                  ['list', '목록'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={view === value}
                  className={view === value ? 'active' : ''}
                  onClick={() => changeView(value)}
                >
                  <Icon name={value === 'grid' ? 'home' : 'library'} />
                  {label}
                </button>
              ))}
            </div>
            <Link to={NEW_CHARACTER_PATH} className="btn primary">
              <Icon name="plus" /> 새 캐릭터
            </Link>
          </div>
        }
      />

      <section aria-labelledby="char-mine">
        <div className="section-top">
          <div>
            <h2 id="char-mine">내 캐릭터</h2>
            <p>
              {status === 'ready'
                ? `${query.trim() ? `캐릭터 ${characters.length}명 중 ${shown.length}명` : `캐릭터 ${characters.length}명`} · 고르면 캐릭터 화면이 열려요`
                : ' '}
            </p>
          </div>
        </div>
        {status === 'loading' && <LoadingState label="캐릭터를 불러오는 중…" />}
        {status === 'error' && (
          <div className="callout danger" role="alert">
            <Icon name="alert" />
            <span>
              캐릭터 목록을 불러오지 못했어요. ({error}){' '}
              <button type="button" className="text-link" onClick={reload}>
                다시 시도
              </button>
            </span>
          </div>
        )}
        {status === 'ready' &&
          (characters.length === 0 ? (
            <div className="library-list empty char-empty">
              <p>아직 캐릭터가 없어요. 새로 만들어주세요.</p>
              <Link to={NEW_CHARACTER_PATH} className="btn primary">
                <Icon name="plus" /> 새 캐릭터 만들기
              </Link>
            </div>
          ) : (
            <>
              <div className="list-tools" ref={listTop}>
                <ListSearch
                  label="캐릭터 목록 검색"
                  value={query}
                  onChange={(q) => {
                    setQuery(q)
                    setPage(1)
                  }}
                />
              </div>
              {shown.length === 0 ? (
                <div className="list-search-empty" role="status">
                  이름이 맞는 캐릭터가 없어요. 다른 검색어로 찾아보세요.
                </div>
              ) : view === 'grid' ? (
                <div className="char-grid">
                  {visible.map((doc) => (
                    <CharacterCard key={doc.id} doc={doc} onDelete={setDeleting} />
                  ))}
                </div>
              ) : (
                <CharacterTable docs={visible} onDelete={setDeleting} />
              )}
              <Pagination
                page={page}
                total={total}
                onChange={(n) => {
                  setPage(n)
                  scrollListTop(listTop.current)
                }}
              />
            </>
          ))}
      </section>

      {deleting && (
        <ConfirmDialog
          title="캐릭터를 삭제할까요?"
          message={
            <>
              <b>{characterSummaryOf(deleting).name || '이름 없는 캐릭터'}</b>의 인적사항 · 캐릭터 시트 · 시나리오 기록이 모두 지워져요. 모든 기기에서
              사라져요.
            </>
          }
          confirmLabel="삭제"
          requireText={DELETE_CHARACTER_TEXT}
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await repo.softDelete(deleting.id)
            removeLocal(deleting.id)
            setDeleting(null)
          }}
        />
      )}
    </>
  )
}
