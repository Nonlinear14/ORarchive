import type { HandoutTemplate } from './types'

/**
 * 기본 모양 (2026-12-11). 예전 템플릿 4종(달빛의 초대 · 오래된 조사 기록 · 비밀 결사의 인장 · 숲의 기록)을 지우고 모든 핸드아웃이 이 틀 하나를 쓴다.
 * - 캔버스 450px, 바깥 여백 10px + 안쪽 여백 10px (상하좌우 같음) → 작업 영역 410px
 * - 색 · 글꼴은 "새 핸드아웃"과 같은 계열 (배경 #fafafa · 글자 #1a1a1a)
 * - 블록을 한 번도 고치지 않은 핸드아웃은 칸 글로 기본 배치(머리 문구 → 제목 → … → 본문 → 서명)를 만든다.
 *   예전 템플릿에만 있던 칸(인장 · 표어 · 날짜 · 사건 번호 · 담당)도 글이 있으면 보이고, 없으면 빠진다 — 저장된 글은 잃지 않는다.
 */
export const basic: HandoutTemplate = {
  id: 'basic',
  name: '기본',
  kind: '기본',
  categories: [],
  description: '',
  layoutNotes: [],
  width: 450,
  defaultFont: 'sans',
  fields: [
    { key: 'seal', label: '인장 문양', placeholder: '인장', optional: true, defaultText: '' },
    { key: 'cap', label: '머리 문구', placeholder: '머리 문구', optional: true, defaultText: '' },
    { key: 'title', label: '제목', placeholder: '제목을 입력하세요', defaultText: '제목' },
    { key: 'motto', label: '표어', placeholder: '표어', optional: true, defaultText: '' },
    { key: 'date', label: '날짜', placeholder: '날짜', optional: true, defaultText: '' },
    { key: 'caseNo', label: '번호', placeholder: '번호', optional: true, defaultText: '' },
    { key: 'agent', label: '담당', placeholder: '담당', optional: true, defaultText: '' },
    { key: 'body', label: '본문', placeholder: '본문을 입력하세요', multiline: true, defaultText: '' },
    { key: 'signature', label: '서명', placeholder: '서명', optional: true, defaultText: '' },
  ],
  themes: [
    {
      id: 'classic',
      label: '기본',
      colors: { paper: '#fafafa', border: '#1a1a1a', inner: '#e2e2e2', ink: '#1a1a1a', text: '#1a1a1a', muted: '#8a8a8a', accent: '#1a1a1a' },
    },
  ],
  blocks: [
    {
      kind: 'frame',
      padding: '10px',
      children: [
        {
          kind: 'frame',
          padding: '10px',
          align: 'center',
          children: [
            { kind: 'seal', field: 'seal', size: 70, ring: 'ink', style: { size: 30, lineHeight: 1, color: 'ink', marginBottom: 16 } },
            { kind: 'field', field: 'cap', style: { size: 12, lineHeight: 1.5, letterSpacing: 1, color: 'muted', marginBottom: 20 } },
            { kind: 'field', field: 'title', style: { size: 26, lineHeight: 1.4, color: 'ink', marginBottom: 8 } },
            { kind: 'field', field: 'motto', style: { size: 13, lineHeight: 1.6, color: 'muted', italic: true, marginBottom: 4 } },
            { kind: 'field', field: 'date', style: { size: 12, lineHeight: 1.6, color: 'muted', marginBottom: 4 } },
            { kind: 'field', field: 'caseNo', style: { size: 12, lineHeight: 1.6, color: 'muted', marginBottom: 4 } },
            { kind: 'field', field: 'agent', style: { size: 12, lineHeight: 1.6, color: 'muted', marginBottom: 4 } },
            { kind: 'rule', widthPercent: 70, color: 'ink', marginTop: 16, marginBottom: 20 },
            { kind: 'image', maxWidth: 410, marginBottom: 20 },
            { kind: 'field', field: 'body', style: { size: 14, lineHeight: 1.8, color: 'text' } },
            { kind: 'field', field: 'signature', style: { size: 13, lineHeight: 1.6, color: 'muted', italic: true, marginTop: 20 } },
          ],
        },
      ],
    },
  ],
}
