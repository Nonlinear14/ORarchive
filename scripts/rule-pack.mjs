#!/usr/bin/env node
/**
 * 룰 파일 만들기 (운영자용, 4-2 · 2026-11-29)
 *
 *   npm run rule:pack -- <룰 폴더> <암호> [나갈 파일.zip]
 *
 * 룰 폴더: rule.json · sheet.html · (sheet.css) · (images/…). 사이트가 등록할 때와 같은 검사(계산식 · 칸 이름 ·
 * 표 · 정리)를 먼저 해 보고, 통과하면 AES-256 암호 ZIP 으로 묶는다. 실제 룰 파일은 공개 저장소에 넣지 않는다.
 * 예시: npm run rule:pack -- src/features/sheet/testRule 1234 /tmp/test-rule.zip
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { JSDOM } from 'jsdom'
import { createServer } from 'vite'
import { TextReader, Uint8ArrayReader, Uint8ArrayWriter, ZipWriter, configure } from '@zip.js/zip.js'

const [dirArg, password, outArg] = process.argv.slice(2)
if (!dirArg || !password) {
  console.error('사용법: npm run rule:pack -- <룰 폴더> <암호> [나갈 파일.zip]')
  process.exit(2)
}
const dir = resolve(dirArg)
const read = (name, required) => {
  try {
    return readFileSync(join(dir, name), 'utf8')
  } catch {
    if (required) {
      console.error(`${name} 이 없어요: ${join(dir, name)}`)
      process.exit(1)
    }
    return ''
  }
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }
const files = { 'rule.json': read('rule.json', true), 'sheet.html': read('sheet.html', true), 'sheet.css': read('sheet.css', false) }
const images = {}
const imageBytes = {}
try {
  for (const name of readdirSync(join(dir, 'images'))) {
    const mime = MIME[extname(name).toLowerCase()]
    const path = join(dir, 'images', name)
    if (!mime || !statSync(path).isFile()) continue
    const bytes = readFileSync(path)
    imageBytes[`images/${name}`] = bytes
    images[`images/${name}`] = `data:${mime};base64,${bytes.toString('base64')}`
  }
} catch {
  // images 폴더 없음
}

// 사이트와 같은 검사 (브라우저 DOM 을 jsdom 으로 흉내)
const dom = new JSDOM('<!doctype html><html><body></body></html>')
for (const key of [
  'window',
  'document',
  'DOMParser',
  'Element',
  'Node',
  'HTMLElement',
  'HTMLInputElement',
  'HTMLTextAreaElement',
  'HTMLSelectElement',
]) {
  globalThis[key] = key === 'window' ? dom.window : dom.window[key]
}
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
let ok = false
try {
  const { buildRulePackage, RuleFileError } = await vite.ssrLoadModule('/src/features/sheet/ruleFile.ts')
  try {
    const pkg = buildRulePackage({ manifest: files['rule.json'], html: files['sheet.html'], css: files['sheet.css'], images })
    console.log(
      `검사 통과: ${pkg.manifest.name} (key ${pkg.manifest.key}, 버전 ${pkg.manifest.version}) · 칸 ${pkg.stats.fields} · 계산 ${pkg.stats.calcs} · 목록 ${pkg.stats.lists}`,
    )
    ok = true
  } catch (e) {
    if (e instanceof RuleFileError) {
      console.error(e.message)
      for (const p of e.problems) console.error(`  - ${p}`)
    } else throw e
  }
} finally {
  await vite.close()
}
if (!ok) process.exit(1)

configure({ useWebWorkers: false })
const writer = new ZipWriter(new Uint8ArrayWriter(), { password, encryptionStrength: 3 })
for (const [name, body] of Object.entries(files)) if (body) await writer.add(name, new TextReader(body))
for (const [name, bytes] of Object.entries(imageBytes)) await writer.add(name, new Uint8ArrayReader(new Uint8Array(bytes)))
const zip = await writer.close()
if (zip.byteLength > 1024 * 1024) {
  console.error(`ZIP 이 1MB 를 넘어요 (${Math.round(zip.byteLength / 1024)}KB). 그림을 줄여 주세요.`)
  process.exit(1)
}
const out = resolve(outArg ?? `${basename(dir)}.zip`)
writeFileSync(out, zip)
console.log(`만들었어요: ${out} (${Math.round(zip.byteLength / 1024)}KB)`)
