import { useMemo } from 'react'
import type { DocumentContent } from '../../lib/documents'
import { BlockCanvas } from './canvas/BlockCanvas'
import { resolveLayout } from './layout'
import './pages/TemplateGalleryPage.css'

/** 저장된 핸드아웃을 줄여 그린 읽기 전용 미리보기 (홈 화면 카드용). 저장 값은 건드리지 않는다 */
export default function HandoutThumbnail({ content }: { content: DocumentContent }) {
  const layout = useMemo(() => resolveLayout(content), [content])
  return (
    <div className="template-preview" aria-hidden="true">
      <div className="template-preview-scale">
        <BlockCanvas layout={layout} />
      </div>
    </div>
  )
}
