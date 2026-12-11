import { createHandoutContent } from '../features/handout/templates'
import type { HandoutContent, TemplateId } from '../features/handout/model'

/**
 * 예전 템플릿(2026-12-11 에 지움)으로 만들어 저장된 핸드아웃을 흉내 낸다: 저장된 templateId · 칸 글은 그대로이고
 * 그릴 때는 기본 모양 하나로 그린다. 칸 글은 예전 템플릿의 기본 문구.
 */
const OLD_FIELDS: Record<string, Record<string, string>> = {
  moonlit: {
    cap: 'A PRIVATE INVITATION',
    title: '달빛 아래의 초대장',
    body: '친애하는 방문객께,\n\n달이 세 번째 탑 꼭대기에 걸리는 밤, 당신을 오래된 저택으로 초대합니다.',
    signature: '— 블랙우드 저택의 주인',
  },
  forest: { cap: 'THE FOREST CHRONICLE', title: '잃어버린 연대기', date: '세 번째 달, 이슬비 내리던 밤', body: '숲의 기록 본문', signature: '— 떡갈나무 아래에서, 이른' },
  order: { seal: '✠', cap: 'THE SECRET ORDER', title: '봉인된 서약', motto: '침묵은 빛보다 오래 남는다', body: '서약 본문', signature: '— 제7 서기관' },
}

export function oldTemplateContent(id: Exclude<TemplateId, 'basic' | 'casefile'>): HandoutContent {
  return { ...createHandoutContent(), templateId: id, theme: '', fields: { ...OLD_FIELDS[id] } }
}
