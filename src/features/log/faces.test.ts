import { describe, expect, it } from 'vitest'
import { faceAvatar, faceLabel, readFaces } from './faces'
import { addFace, removeFace, setFace, setMessageFace, setMessageSpeaker } from './roll20/edits'
import { setCcfMessageSpeaker } from './ccfolia/edits'
import { resolveCcfLog } from './ccfolia/model'
import { renderCcfMessagesHtml } from './ccfolia/render'

describe('표정 (2026-12-07)', () => {
  it('읽기: id 없거나 겹치는 표정은 빼고, 이름이 비면 순번', () => {
    const faces = readFaces([{ id: 'a', name: '웃음', avatar: 'https://x/a.png' }, { id: 'a', name: '겹침' }, { name: 'id 없음' }, { id: 'b' }])!
    expect(faces).toEqual([{ id: 'a', name: '웃음', avatar: 'https://x/a.png' }, { id: 'b', name: '' }])
    expect(faces.map(faceLabel)).toEqual(['웃음', '표정 2'])
    expect(readFaces([])).toBeUndefined()
  })

  it('저널: 고른 표정의 저널 → 없거나 지워졌으면 기본 저널', () => {
    const setting = { avatar: 'https://x/base.png', faces: [{ id: 'a', name: '', avatar: 'https://x/a.png' }, { id: 'b', name: '' }] }
    expect(faceAvatar(setting, 'a')).toBe('https://x/a.png')
    expect(faceAvatar(setting, 'b')).toBe('https://x/base.png')
    expect(faceAvatar(setting, 'gone')).toBe('https://x/base.png')
    expect(faceAvatar(setting, undefined)).toBe('https://x/base.png')
  })

  it('편집: 더하기 · 이름 · 저널 · 지우기, 메시지 표정, 화자를 바꾸면 표정은 빠진다', () => {
    let doc = { messages: [{ id: 'm1', speaker: '하늘', text: '안녕' }], characters: { 하늘: { color: '#ff0000' } } } as never
    doc = addFace('하늘', 'f1')(doc) as never
    doc = setFace('하늘', 'f1', 'name', '웃음')(doc) as never
    doc = setFace('하늘', 'f1', 'avatar', 'https://x/a.png')(doc) as never
    doc = setMessageFace('m1', 'f1')(doc) as never
    const d = doc as { messages: { face?: string }[]; characters: { 하늘: { color: string; faces?: unknown[] } } }
    expect(d.characters.하늘).toEqual({ color: '#ff0000', faces: [{ id: 'f1', name: '웃음', avatar: 'https://x/a.png' }] })
    expect(d.messages[0].face).toBe('f1')
    expect((setFace('하늘', 'f1', 'avatar', undefined)(doc) as typeof d).characters.하늘.faces).toEqual([{ id: 'f1', name: '웃음' }])
    expect((removeFace('하늘', 'f1')(doc) as typeof d).characters.하늘).toEqual({ color: '#ff0000' })
    expect((setMessageFace('m1', null)(doc) as typeof d).messages[0].face).toBeUndefined()
    expect((setMessageSpeaker('m1', '유진')(doc) as typeof d).messages[0].face).toBeUndefined()
    expect((setCcfMessageSpeaker('m1', '유진')(doc) as typeof d).messages[0].face).toBeUndefined()
  })

  it('코코포리아 내보내기: 표정 저널이 들어가고, 표정이 바뀐 이어진 메시지는 이름이 다시 보인다', () => {
    const content = resolveCcfLog({
      format: 'ccfolia-log',
      v: 1,
      messages: [
        { id: 'a', tab: 'main', speaker: '하늘', text: '하나' },
        { id: 'b', tab: 'main', speaker: '하늘', text: '둘', face: 'f1' },
        { id: 'c', tab: 'main', speaker: '하늘', text: '셋', face: 'f1' },
      ],
      characters: { 하늘: { avatar: 'https://x/base.png', faces: [{ id: 'f1', name: '웃음', avatar: 'https://x/smile.png' }] } },
    })
    const html = renderCcfMessagesHtml(content)
    expect(html.match(/<img src="([^"]+)"/g)).toEqual(['<img src="https://x/base.png"', '<img src="https://x/smile.png"'])
    expect(html.match(/class="ccf-name"/g)).toHaveLength(2)
  })
})
