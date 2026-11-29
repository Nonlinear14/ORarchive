import { useRef, useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { DocumentList } from '../../../components/DocumentList'
import { ListFilter } from '../../../components/ListFilter'
import { Pagination } from '../../../components/Pagination'
import { usePage } from '../../../lib/usePage'
import { scrollListTop } from '../../../lib/scrollListTop'
import { ListSearch } from '../../../components/ListSearch'
import { matchesTitle } from '../../../lib/listSearch'
import { Icon } from '../../../components/Icon'
import { LoadingState } from '../../../components/LoadingState'
import { PageHeading } from '../../../components/PageHeading'
import type { DocumentSummary } from '../../../lib/documents'
import { useMyDocuments } from '../../../lib/useMyDocuments'
import { useRepository } from '../../../lib/useRepository'
import { logPlatformChip } from '../../../lib/kindChips'
import '../roll20/roll20Log.css'
import { NewLogDialog } from './NewLogDialog'

/** /logs — 로그 아카이브 › 로그 목록: 내 로그 목록 + 새 로그 불러오기 (Roll20 / 코코포리아 탭) */
type Platform = 'all' | 'Roll20' | '코코포리아'

export default function LogListPage() {
  const repo = useRepository()
  const { status, docs, error, reload, removeLocal } = useMyDocuments()
  const [importing, setImporting] = useState(false)
  const [deleting, setDeleting] = useState<DocumentSummary | null>(null)
  const logs = docs.filter((doc) => doc.type === 'log')
  const [query, setQuery] = useState('')
  const [platform, setPlatform] = useState<Platform>('all')
  const shown = logs.filter((doc) => (platform === 'all' || logPlatformChip(doc).label === platform) && matchesTitle(doc.title, query))
  const filtering = query.trim() !== '' || platform !== 'all'
  // 12개씩 쪽 나누기 (2026-11-29) — 검색 · 선택을 바꾸면 1쪽으로
  const { page, total, setPage, visible } = usePage(shown)
  const listTop = useRef<HTMLDivElement>(null)

  return (
    <>
      <PageHeading
        title="로그 목록"
        eyebrow="LOG ARCHIVE / LIST"
        description="불러온 세션 로그를 모아 보고, 열어서 이어서 편집하세요."
        action={
          <button type="button" className="btn primary" onClick={() => setImporting(true)}>
            <Icon name="plus" /> 새 로그 불러오기
          </button>
        }
      />
      <section aria-labelledby="logs-mine">
        <div className="section-top">
          <div>
            <h2 id="logs-mine">내 로그</h2>
            <p>
              {status === 'ready'
                ? `로그 ${filtering ? `${logs.length}개 중 ${shown.length}개` : `${logs.length}개`} · 열면 로그 편집기에서 이어서 편집해요`
                : ' '}
            </p>
          </div>
        </div>
        {status === 'loading' && <LoadingState label="내 로그를 불러오는 중…" />}
        {status === 'error' && (
          <div className="callout danger" role="alert">
            <Icon name="alert" />
            <span>
              로그 목록을 불러오지 못했어요. ({error}){' '}
              <button type="button" className="text-link" onClick={reload}>
                다시 시도
              </button>
            </span>
          </div>
        )}
        {status === 'ready' &&
          (logs.length === 0 ? (
            <div className="library-list empty">
              아직 불러온 로그가 없어요.
              <br />
              <button type="button" className="text-link" onClick={() => setImporting(true)}>
                Roll20 채팅 로그 불러오기 <Icon name="arrow" />
              </button>
            </div>
          ) : (
            <>
              <div className="list-tools" ref={listTop}>
                <ListSearch
                  label="로그 목록 검색"
                  value={query}
                  onChange={(q) => {
                    setQuery(q)
                    setPage(1)
                  }}
                />
                <ListFilter<Platform>
                  label="플랫폼"
                  value={platform}
                  onChange={(v) => {
                    setPlatform(v)
                    setPage(1)
                  }}
                  options={[
                    ['all', '전체'],
                    ['Roll20', 'Roll20'],
                    ['코코포리아', '코코포리아'],
                  ]}
                />
              </div>
              {shown.length === 0 ? (
                <div className="list-search-empty" role="status">
                  {query.trim() ? '이름이 맞는 로그가 없어요. 다른 검색어로 찾아보세요.' : '이 플랫폼의 로그가 아직 없어요.'}
                </div>
              ) : (
                <DocumentList docs={visible} onDelete={setDeleting} showVisibility={false} kindColumn={{ label: '플랫폼', chip: logPlatformChip }} />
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
      {importing && <NewLogDialog onClose={() => setImporting(false)} />}
      {deleting && (
        <ConfirmDialog
          title="로그를 삭제할까요?"
          message={
            <>
              <b>{deleting.title || '제목 없음'}</b> 로그를 삭제합니다. 모든 기기에서 사라져요.
            </>
          }
          confirmLabel="삭제"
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
