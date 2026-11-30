import { describe, expect, it } from 'vitest'
import { displayableImage, isPrivateHost, isPrivateUrl, stripPrivateImages } from './publicUrl'
import { validateImageUrl } from '../features/handout/model'

describe('내 컴퓨터 · 내부망 주소 막기 (2026-11-30)', () => {
  it('내부망 · 자기 컴퓨터 호스트', () => {
    const host = (u: string) => new URL(u).hostname
    for (const u of [
      'https://localhost/a.png',
      'https://app.localhost/a.png',
      'https://nas.local/a.png',
      'https://printer.lan/a.png',
      'https://wiki.internal/a.png',
      'https://router.home.arpa/a.png',
      'https://127.0.0.1/a.png',
      'https://2130706433/a.png',
      'https://0x7f.1/a.png',
      'https://10.1.2.3/a.png',
      'https://172.20.0.5/a.png',
      'https://192.168.0.1/a.png',
      'https://169.254.169.254/latest',
      'https://100.100.1.1/a.png',
      'https://0.0.0.0/a.png',
      'https://[::1]/a.png',
      'https://[fd12::1]/a.png',
      'https://[fe80::1]/a.png',
      'https://[::ffff:127.0.0.1]/a.png',
      'https://[::ffff:c0a8:1]/a.png',
    ])
      expect([u, isPrivateHost(host(u))]).toEqual([u, true])
    for (const u of ['https://i.imgur.com/a.png', 'https://203.0.113.5/a.png', 'https://172.32.0.1/a.png', 'https://notlocal.com/a.png', 'https://[2001:db8::1]/a.png'])
      expect([u, isPrivateHost(host(u))]).toEqual([u, false])
  })

  it('주소가 아니면 막지 않는다 (PC 경로 · data 그림은 다른 검사가 맡음)', () => {
    expect(isPrivateUrl('C:\\Users\\a.png')).toBe(false)
    expect(isPrivateUrl('data:image/png;base64,AAAA')).toBe(false)
    expect(isPrivateUrl('//192.168.0.1/a.png')).toBe(true)
    expect(isPrivateUrl('http://localhost:5173/a.png')).toBe(true)
    expect(displayableImage('https://192.168.0.1/a.png')).toBe('')
    expect(displayableImage('https://i.imgur.com/a.png')).toBe('https://i.imgur.com/a.png')
    expect(displayableImage(undefined)).toBe('')
  })

  it('핸드아웃 이미지 주소 입력은 내부망 주소를 받지 않는다', () => {
    expect(validateImageUrl('https://192.168.0.10/a.png')).toEqual({ ok: false, error: expect.stringMatching(/내부망/) })
    expect(validateImageUrl('https://nas.local/a.png').ok).toBe(false)
    expect(validateImageUrl('https://i.imgur.com/a.png').ok).toBe(true)
  })

  it('HTML 조각: 내부망 그림 · style url() 만 뺀다', () => {
    const html = '<p>글<img src="https://192.168.0.1/x.png"><img src="https://i.imgur.com/y.png"><span style="background:url(https://10.0.0.1/z.png)">a</span></p>'
    const out = stripPrivateImages(html)
    expect(out).not.toContain('192.168.0.1')
    expect(out).not.toContain('10.0.0.1')
    expect(out).toContain('https://i.imgur.com/y.png')
    expect(stripPrivateImages('<p>그대로</p>')).toBe('<p>그대로</p>')
  })
})
