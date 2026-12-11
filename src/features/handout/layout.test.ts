import { describe, expect, it } from 'vitest'
import type { DocumentContent } from '../../lib/documents'
import { deepFreeze } from '../../test/json'
import { blockRoll20Html, blockRoll20Text } from './blockRoll20'
import { layoutOf, lineSegments, resolveLayout, type ImageBlock, type LayoutRow } from './layout'
import { addBlock, moveBlock, removeBlock, setBlockImageLayout, setBlockRule, setBlockValign, setBlockStyle, setBlockText, setRowSplit, upgradeLegacy } from './layoutEdits'
import { serializeHandout } from './model'
import { applyToRange, normalizeRuns, rangeAllOn, rangeValue } from './richText'
import { setBlockContent } from './layoutEdits'
import { createHandoutContent } from './templates'

/** 공백 줄을 뺀 내용 줄 */
const body = (rows: LayoutRow[]) => rows.filter((r) => r.blocks[0].type !== 'space')
const ids = (rows: LayoutRow[]) => body(rows).map((r) => r.blocks.map((b) => b.id).join('+'))
/** 머리 문구 · 제목 · 본문 · 서명을 채운 기본 모양 핸드아웃 (2026-12-11 — 틀은 하나) */
const filled = (extra: Record<string, string> = {}) => {
  const content = createHandoutContent()
  return { ...content, fields: { cap: '머리 문구', title: '제목', body: '본문', signature: '— 서명', ...extra } }
}
const start = () => deepFreeze(serializeHandout(filled())) as DocumentContent

describe('기본 모양 → 블록 (2026-12-11, 틀 하나)', () => {
  it('캔버스 450 · 바깥 10 + 안쪽 10 (상하좌우) · 작업 영역 410 · 머리 문구 · 제목 · 구분선 · 본문 · 서명', () => {
    const layout = layoutOf(filled())
    expect(ids(layout.rows)).toEqual(['f-cap', 'f-title', 'r-0', 'f-body', 'f-signature'])
    expect(layout.width).toBe(450)
    expect(layout.frames).toEqual([{ padding: '10px' }, { padding: '10px' }])
    expect(layout.contentWidth).toBe(410)
    expect(layout.background).toBe('#fafafa')
    expect(body(layout.rows)[2].blocks[0]).toMatchObject({ type: 'image', rule: { widthPercent: 70, color: '#1a1a1a' } })
    expect(blockRoll20Html(layout)).toMatch(/^<div style="[^"]*padding:10px;[^"]*width:450px;[^"]*"><div style="[^"]*padding:10px;/)
  })

  it('예전 템플릿 id 로 저장된 핸드아웃도 같은 틀 · 저장된 행이 있어도 여백은 10 + 10', () => {
    for (const templateId of ['moonlit', 'casefile', 'order', 'forest', 'nope'] as const) {
      const stored = { ...serializeHandout(filled()), templateId } as DocumentContent
      const layout = resolveLayout(stored)
      expect(layout.frames).toEqual([{ padding: '10px' }, { padding: '10px' }])
      expect(ids(layout.rows)).toEqual(['f-cap', 'f-title', 'r-0', 'f-body', 'f-signature'])
    }
    const edited = setBlockText('f-title', '고친 제목')({ ...start(), templateId: 'order' } as DocumentContent)
    expect(resolveLayout(edited).frames).toEqual([{ padding: '10px' }, { padding: '10px' }])
  })

  it('예전 템플릿에만 있던 칸(인장 · 표어 · 날짜 · 번호 · 담당)은 글이 있으면 보이고 없으면 빠진다', () => {
    expect(ids(layoutOf(filled({ seal: '✠', motto: '표어', date: '1927', caseNo: '№ 1', agent: '담당' })).rows)).toEqual([
      'f-seal',
      'f-cap',
      'f-title',
      'f-motto',
      'f-date',
      'f-caseNo',
      'f-agent',
      'r-0',
      'f-body',
      'f-signature',
    ])
    const seal = layoutOf(filled({ seal: '✠' })).rows.flatMap((r) => r.blocks).find((b) => b.id === 'f-seal')!
    expect(seal).toMatchObject({ style: { seal: { size: 70, ring: '#1a1a1a' } } })
  })

  it('블록 사이 간격은 공백 블록 (맞닿은 여백은 큰 쪽), 블록 자체 여백은 0', () => {
    const rows = layoutOf(filled()).rows
    const seq = rows.map((r) => (r.blocks[0].type === 'space' ? `[${r.blocks[0].height}]` : r.blocks[0].id))
    expect(seq).toEqual(['f-cap', '[20]', 'f-title', '[16]', 'r-0', '[20]', 'f-body', '[20]', 'f-signature'])
    for (const r of rows) for (const b of r.blocks) if (b.type === 'text') expect([b.style.marginTop ?? 0, b.style.marginBottom ?? 0]).toEqual([0, 0])
    // 공백은 표 없이 높이만 가진 div (Roll20 표 칸 테두리 · 여백이 생기지 않게)
    expect(blockRoll20Html(layoutOf(filled()))).toContain('<div style="border:0 none;margin:0;padding:0;height:20px;')
  })

  it('공백은 2열에 놓을 수 없다', () => {
    const stored = start()
    expect(moveBlock('sp-0', { kind: 'beside', blockId: 'f-title', side: 'right' })(stored)).toBe(stored)
    expect(moveBlock('f-title', { kind: 'beside', blockId: 'sp-0', side: 'left' })(stored)).toBe(stored)
  })
})

describe('블록 편집 연산', () => {
  it('처음 편집은 보이던 블록을 적고, 다음 편집은 그 블록만', () => {
    const stored = start()
    const once = setBlockText('f-title', '새 제목')(stored)
    expect(resolveLayout(once).rows.map((r) => r.blocks[0].id)).toEqual(resolveLayout(stored).rows.map((r) => r.blocks[0].id))
    const twice = setBlockStyle('f-body', { bold: true, size: 15 })(once)
    const rows = (twice.layout as unknown as { rows: LayoutRow[] }).rows
    const before = (once.layout as unknown as { rows: LayoutRow[] }).rows
    expect(rows[0]).toEqual(before[0]) // 고치지 않은 행은 그대로
    expect(body(resolveLayout(twice).rows)[3].blocks[0]).toMatchObject({ style: { bold: true, size: 15 } })
  })

  it('옮기기: 다른 블록의 오른쪽에 놓으면 2열, 3열은 안 되고, 빈 행은 지운다', () => {
    let stored = start()
    stored = moveBlock('f-signature', { kind: 'beside', blockId: 'f-body', side: 'right' })(stored)
    expect(ids(resolveLayout(stored).rows)).toEqual(['f-cap', 'f-title', 'r-0', 'f-body+f-signature'])
    // 이미 2열인 행 옆에는 놓을 수 없다 (그대로)
    expect(moveBlock('f-cap', { kind: 'beside', blockId: 'f-body', side: 'left' })(stored)).toBe(stored)
    // 왼쪽에 놓기
    stored = moveBlock('f-cap', { kind: 'beside', blockId: 'f-title', side: 'left' })(stored)
    expect(ids(resolveLayout(stored).rows)[0]).toBe('f-cap+f-title')
    // 2열에서 빼서 위 행으로
    const rowId = body(resolveLayout(stored).rows)[0].id
    stored = moveBlock('f-signature', { kind: 'before', rowId })(stored)
    expect(ids(resolveLayout(stored).rows)).toEqual(['f-signature', 'f-cap+f-title', 'r-0', 'f-body'])
  })

  it('2열 너비(split): 20–80 정수로 맞추고, 롤꾸 복사 칸 너비 · 세로 정렬에 쓴다', () => {
    let stored = moveBlock('f-signature', { kind: 'beside', blockId: 'f-body', side: 'right' })(start())
    const rowId = body(resolveLayout(stored).rows)[3].id
    expect(body(resolveLayout(stored).rows)[3].split).toBeUndefined()
    stored = setRowSplit(rowId, 91.6)(stored)
    expect(body(resolveLayout(stored).rows)[3].split).toBe(80)
    stored = setRowSplit(rowId, 63.4)(stored)
    expect(setRowSplit(rowId, 63)(stored)).toBe(stored)
    const html = blockRoll20Html(resolveLayout(stored))
    expect(html).toMatch(/<td width="63%" valign="middle"[^>]*>.*<\/td><td width="37%" valign="middle"[^>]*>.*서명/)
    const top = blockRoll20Html(resolveLayout(setBlockValign('f-signature', 'top')(stored)))
    expect(top).toMatch(/<td width="37%" valign="top"[^>]*vertical-align:top;/)
  })

  it('구분선은 2열에 놓을 수 없다 (구분선을 옆에 · 구분선 옆에)', () => {
    const stored = start()
    expect(moveBlock('r-0', { kind: 'beside', blockId: 'f-title', side: 'right' })(stored)).toBe(stored)
    expect(moveBlock('f-title', { kind: 'beside', blockId: 'r-0', side: 'left' })(stored)).toBe(stored)
    // 위아래로는 옮길 수 있다
    const moved = moveBlock('r-0', { kind: 'before', rowId: 'row-f-title' })(stored)
    expect(ids(resolveLayout(moved).rows).slice(0, 3)).toEqual(['f-cap', 'r-0', 'f-title'])
  })

  it('추가는 고른 블록이 있는 행 아래(없으면 맨 아래), 삭제는 그 블록만', () => {
    let stored = start()
    stored = addBlock({ id: 'n1', type: 'text', text: '', style: { size: 14, color: '#000000' } }, 'f-title')(stored)
    stored = addBlock({ id: 'n2', type: 'image', maxWidth: 300 }, null)(stored)
    expect(ids(resolveLayout(stored).rows)).toEqual(['f-cap', 'f-title', 'n1', 'r-0', 'f-body', 'f-signature', 'n2'])
    stored = removeBlock('r-0')(stored)
    expect(ids(resolveLayout(stored).rows)).not.toContain('r-0')
  })
})

describe('구분선 모양', () => {
  it('lineSegments: 길이를 채우고 마지막 조각은 자른다 · 굵기에 맞춘 선분 · 점 · 간격', () => {
    expect(lineSegments(100, 'solid', 3)).toEqual([{ on: true, w: 100 }])
    expect(lineSegments(10, 'dotted', 1)).toEqual([
      { on: true, w: 1 }, { on: false, w: 3 }, { on: true, w: 1 }, { on: false, w: 3 }, { on: true, w: 1 }, { on: false, w: 1 },
    ])
    const dd = lineSegments(60, 'dashdotdot', 2) // 선분 8 · 간격 4 · 점 2
    expect(dd.slice(0, 6).map((s) => s.w)).toEqual([8, 4, 2, 4, 2, 4])
    expect(dd.reduce((n, s) => n + s.w, 0)).toBe(60)
  })

  it('롤꾸 복사: 구분선 조각은 표 칸 (선분 · 점은 bgcolor, 간격은 빈 칸), 길이 · 굵기 그대로', () => {
    const stored = setBlockRule('r-0', { length: 40, thickness: 2, style: 'dotted' })(start())
    const html = blockRoll20Html(resolveLayout(stored))
    const table = html.match(/<table width="40"[^>]*>.*?<\/table>/)![0]
    expect(table.match(/<td /g)).toHaveLength(14) // (점 2 + 간격 4) × 6 + 점 2 + 간격 2
    expect(table).toContain('<td width="2" height="2" bgcolor="#1a1a1a"')
    expect(table).toContain('<td width="4" height="2" style=')
  })
})

describe('롤꾸 복사 (블록)', () => {
  const html = blockRoll20Html(layoutOf(filled({ seal: '✠' })))

  it('틀은 div · 표는 2열 · 구분선 등만(테두리 · 여백은 !important 로 지움) · 인라인 스타일만 · Pretendard', () => {
    expect(html.startsWith('<div ')).toBe(true)
    expect(html).not.toMatch(/<table[^>]*bgcolor/)
    expect(html).not.toMatch(/\sclass=|<style|<script/)
    expect(html).toContain('font-family:Pretendard')
  })

  it('2열 행은 칸 두 개짜리 표, 구분선은 1px 표, 인장은 원형 표 칸', () => {
    const two = blockRoll20Html(resolveLayout(moveBlock('f-signature', { kind: 'beside', blockId: 'f-body', side: 'right' })(start())))
    expect(two).toMatch(/<td width="50%"[^>]*>.*본문.*<\/td><td width="50%"[^>]*>.*서명/)
    expect(html).toContain('height="1" bgcolor="#1a1a1a"')
    expect(html).toContain('border:3px double #1a1a1a')
  })

  it('사용자 글자는 이스케이프하고 공백 · 줄바꿈을 지킨다 · 평문도 같은 블록', () => {
    const stored = setBlockText('f-title', '  <제목>\n둘째 줄')(start())
    const layout = resolveLayout(stored)
    expect(blockRoll20Html(layout)).toContain('&nbsp;&nbsp;&lt;제목&gt;<br>둘째 줄')
    expect(blockRoll20Text(layout)).toContain('  <제목>\n둘째 줄')
  })
})

describe('이미지 너비 · 가로 정렬 (2026-12-11)', () => {
  const withImage = () => addBlock({ id: 'im', type: 'image', maxWidth: 380, url: 'https://cdn.example.com/a.png' }, null)(start())
  const img = (stored: DocumentContent) => resolveLayout(stored).rows.flatMap((r) => r.blocks).find((b) => b.id === 'im') as ImageBlock

  it('없으면 100% · 가운데 (지금과 같은 모양), 롤꾸 복사는 width % 와 정렬', () => {
    const stored = withImage()
    expect(img(stored)).not.toHaveProperty('widthPercent')
    expect(blockRoll20Html(resolveLayout(stored))).toMatch(/text-align:center;line-height:0;"><img src="https:\/\/cdn\.example\.com\/a\.png" alt="" width="100%" style="[^"]*width:100%;max-width:100%;height:auto;margin:0 auto;/)
    const set = setBlockImageLayout('im', { widthPercent: 60, align: 'left' })(stored)
    expect(img(set)).toMatchObject({ widthPercent: 60, align: 'left' })
    expect(blockRoll20Html(resolveLayout(set))).toMatch(/text-align:left;line-height:0;"><img [^>]*width="60%" style="[^"]*width:60%;[^"]*margin:0 auto 0 0;/)
    expect(blockRoll20Html(resolveLayout(setBlockImageLayout('im', { align: 'right' })(set)))).toContain('margin:0 0 0 auto;')
  })

  it('1–100 정수로 맞추고, 100 · 가운데는 키를 뺀다 · 저장된 엉뚱한 값은 보기에서만 맞춘다', () => {
    let stored = setBlockImageLayout('im', { widthPercent: 33.6 })(withImage())
    expect(img(stored).widthPercent).toBe(34)
    expect(img(setBlockImageLayout('im', { widthPercent: 0 })(stored)).widthPercent).toBe(1)
    stored = setBlockImageLayout('im', { widthPercent: 250, align: 'center' })(stored)
    const raw = (stored.layout as unknown as { rows: { blocks: Record<string, unknown>[] }[] }).rows.flatMap((r) => r.blocks).find((b) => b.id === 'im')!
    expect(raw).not.toHaveProperty('widthPercent')
    expect(raw).not.toHaveProperty('align')
    const odd = { ...stored, layout: { rows: [{ id: 'r', blocks: [{ id: 'im', type: 'image', url: 'https://cdn.example.com/a.png', maxWidth: 300, widthPercent: 500, align: 'middle' }] }] } } as unknown as DocumentContent
    expect(img(odd)).toMatchObject({ widthPercent: 100 })
    expect(img(odd)).not.toHaveProperty('align')
  })
})

describe('일부 글자 꾸밈 (runs)', () => {
  const style = { size: 14, color: '#333333', bold: true }
  it('범위에만 적용 · 블록과 같은 값은 빼고 · 이웃 조각은 합친다 · 꾸밈이 없으면 runs 없음', () => {
    const runs = normalizeRuns(applyToRange('가나다라마', undefined, 1, 3, { color: '#ff0000', italic: true }), style)
    expect(runs).toEqual([{ t: '가' }, { t: '나다', s: { color: '#ff0000', italic: true } }, { t: '라마' }])
    expect(rangeValue('가나다라마', runs, style, 1, 3, 'color')).toBe('#ff0000')
    expect(rangeAllOn('가나다라마', runs, style, 0, 5, 'italic')).toBe(false)
    expect(rangeAllOn('가나다라마', runs, style, 0, 5, 'bold')).toBe(true)
    // 다시 블록 색으로 되돌리면 꾸밈이 사라진다
    expect(normalizeRuns(applyToRange('가나다라마', runs, 0, 5, { color: '#333333', italic: false }), style)).toBeUndefined()
  })

  it('블록 전체 꾸밈은 조각의 같은 꾸밈을 지우고, 롤꾸 복사는 조각마다 span (밑줄 · 취소선 포함)', () => {
    let stored = setBlockContent('f-title', 'AB', [{ t: 'A', s: { color: '#ff0000', underline: true } }, { t: 'B' }])(start())
    let html = blockRoll20Html(resolveLayout(stored))
    expect(html).toContain('<span style="color:#ff0000;text-decoration:underline;">A</span>B')
    stored = setBlockStyle('f-title', { color: '#00ff00', strike: true })(stored)
    const title = resolveLayout(stored).rows.flatMap((r) => r.blocks).find((b) => b.id === 'f-title')!
    expect(title).toMatchObject({ runs: [{ t: 'A', s: { underline: true } }, { t: 'B' }] })
    html = blockRoll20Html(resolveLayout(stored))
    expect(html).toContain('<span style="text-decoration:underline line-through;">A</span><span style="text-decoration:line-through;">B</span>')
    stored = setBlockStyle('f-title', { underline: true })(stored)
    expect(resolveLayout(stored).rows.flatMap((r) => r.blocks).find((b) => b.id === 'f-title')).not.toHaveProperty('runs')
  })
})

describe('예전 형식 업데이트 (upgradeLegacy, 2026-11-28)', () => {
  it('{ text } 를 지금 형식으로: 보이던 템플릿 · 블록을 적고 예전 본문과 다른 키는 지우지 않는다 (원본은 그대로)', () => {
    const stored = deepFreeze({ text: '예전 본문', other: '남는 값' }) as unknown as DocumentContent
    const next = upgradeLegacy(stored) as Record<string, unknown>
    expect(next.text).toBe('예전 본문')
    expect(next.other).toBe('남는 값')
    expect(next.templateId).toBe('basic')
    // 보이던 모양 그대로 (롤꾸 복사 출력 · 글이 같다)
    expect(blockRoll20Html(resolveLayout(next as DocumentContent))).toBe(blockRoll20Html(resolveLayout(stored)))
    expect(blockRoll20Text(resolveLayout(next as DocumentContent))).toBe(blockRoll20Text(resolveLayout(stored)))
  })

  it('이미 지금 형식(저장된 행이 있음)이면 그대로 돌려준다', () => {
    const once = upgradeLegacy({ text: '본문' } as unknown as DocumentContent)
    expect(upgradeLegacy(once)).toBe(once)
  })
})
