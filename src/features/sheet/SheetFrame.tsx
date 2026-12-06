import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { formatNumber, toText, truthy, type RuleTable, type Value } from './formula'
import { analyzeTemplate, computeSheet, rowsOf, type CalcResult, type RepeatSpec, type SheetRow, type SheetValues } from './sheetSpec'
import { sanitizeCss, sanitizeTemplate } from './sanitize'

/**
 * 룰 시트 그리기 (4-2, 2026-11-29).
 * 정리한 틀을 Shadow DOM 안에 그려 룰 CSS 가 사이트 화면에 새지 않게 한다 (contain 으로 겹쳐 그리기도 막음).
 * 틀은 한 번 그리고, 값 · 계산 결과 · 편집 여부가 바뀌면 칸만 채운다 (입력 중인 칸은 건드리지 않음).
 */

interface SheetFrameProps {
  template: string
  styles: string
  tables: Record<string, RuleTable>
  values: SheetValues
  editing: boolean
  /** 시트 색 1~5 */
  colors: string[]
  onChange?(values: SheetValues): void
  /** 시트 이름 (읽기 도구용) */
  label?: string
}

const BASE_CSS = `
:host { display: block; contain: layout paint; }
.orx-root { overflow-x: auto; background: #fff; color: #1a1a1a; }
[hidden] { display: none !important; }
:host([data-mode="view"]) input, :host([data-mode="view"]) textarea, :host([data-mode="view"]) select {
  border-color: transparent !important; background: transparent !important; box-shadow: none !important; resize: none; color: inherit; opacity: 1;
}
:host([data-mode="view"]) select { appearance: none; -webkit-appearance: none; }
:host([data-mode="view"]) ::placeholder { color: transparent !important; }
:host([data-mode="view"]) textarea, textarea[data-grow] { overflow: hidden; }
textarea[data-grow] { resize: none; }
:host([data-mode="view"]) [data-add-row], :host([data-mode="view"]) [data-remove-row] { display: none !important; }
:host([data-mode="edit"]) [data-calc][data-field] { cursor: text; }
[data-calc-error] { color: #c62828 !important; }
.orx-add { margin-top: 6px; font: inherit; font-size: 12px; padding: 4px 10px; border: 1px dashed #8a8a8a; border-radius: 4px; background: #fff; color: #1a1a1a; cursor: pointer; }
`

const display = (r: CalcResult | undefined): { text: string; error?: string } => {
  if (!r) return { text: '' }
  if (!r.ok) return { text: '#오류', error: r.error }
  const v: Value = r.value
  if (typeof v === 'number') return { text: formatNumber(v) }
  if (typeof v === 'boolean') return { text: v ? '✓' : '' }
  return { text: toText(v) }
}

let rowSeq = 0
const newRowId = () => `row-${Date.now().toString(36)}${(rowSeq += 1).toString(36)}`

/** 최소 줄 자리표시(min-n)를 실제 줄 id 로 */
function materialize(values: SheetValues, rep: RepeatSpec): SheetRow[] {
  return rowsOf(values, rep).map((r) => (r._id.startsWith('min-') ? { ...r, _id: newRowId() } : r))
}

const isFormEl = (el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement

/** 바깥(목록 줄이 아닌) 요소만 */
function outside(root: ParentNode, selector: string): Element[] {
  return [...root.querySelectorAll(selector)].filter((el) => !el.closest('[data-repeat]'))
}

interface FillInput {
  root: ShadowRoot
  body: HTMLElement
  rows: Map<string, { box: Element; tpl: Element }>
  host: HTMLElement
  spec: ReturnType<typeof analyzeTemplate>
  values: SheetValues
  results: ReturnType<typeof computeSheet>
  editing: boolean
  colors: string[]
}

/** 값 · 계산 결과 · 편집 여부를 틀에 채운다 (입력 중인 칸은 그대로) */
/**
 * data-show 적용. 드롭다운 선택지(<option>)는 숨기기만으로는 Safari 가 목록에 그대로 보여 주므로
 * 고를 수도 없게 막는다 (2026-12-05, 더블크로스 서플 체크 — IC 를 켜야 우로보로스).
 */
function setShown(el: Element, shown: boolean) {
  ;(el as HTMLElement).hidden = !shown
  if (el instanceof HTMLOptionElement) el.disabled = !shown
}

function fillSheet({ root, body, rows: rowSlots, host, spec, values, results, editing, colors }: FillInput) {
  host.setAttribute('data-mode', editing ? 'edit' : 'view')
  colors.forEach((c, i) => host.style.setProperty(`--sheet-${i + 1}`, c))
  const active = root.activeElement

  const fillField = (el: Element, own: unknown, initial: string | boolean) => {
    if (!isFormEl(el) || el === active) return
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      el.checked = typeof own === 'boolean' ? own : initial === true
    } else {
      el.value = typeof own === 'string' ? own : typeof initial === 'string' ? initial : ''
    }
  }
  const fillCalc = (el: Element, r: CalcResult | undefined, own: unknown) => {
    const overridden = el.hasAttribute('data-field') && typeof own === 'string' && own.trim() !== ''
    const shown = overridden ? { text: own as string } : display(r)
    el.toggleAttribute('data-overridden', overridden)
    if (shown.error) {
      el.setAttribute('data-calc-error', '')
      el.setAttribute('title', shown.error)
    } else if (el.hasAttribute('data-calc-error')) {
      el.removeAttribute('data-calc-error')
      el.removeAttribute('title')
    }
    if (el.hasAttribute('data-field') && editing && !el.hasAttribute('title')) {
      el.setAttribute('title', '누르면 직접 고칠 수 있어요 · 비우면 계산한 값')
    }
    if (isFormEl(el)) {
      if (el !== active) el.value = shown.text
    } else if (el.textContent !== shown.text) el.textContent = shown.text
  }
  const lock = (el: Element, calcOnly: boolean) => {
    if (!isFormEl(el)) return
    const off = !editing || calcOnly
    if (el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && el.type === 'checkbox')) el.disabled = off
    else el.readOnly = off
    el.tabIndex = off && !editing ? -1 : 0
  }

  // 바깥 칸
  const fieldInit = new Map(spec.fields.map((f) => [f.key, f.initial]))
  for (const el of outside(body, '[data-field]')) {
    const key = el.getAttribute('data-field')!
    if (!el.hasAttribute('data-calc')) fillField(el, values[key], fieldInit.get(key) ?? '')
    lock(el, false)
  }
  for (const el of outside(body, '[data-cid]')) {
    fillCalc(el, results.global[el.getAttribute('data-cid')!], values[el.getAttribute('data-field') ?? ''])
    if (!el.hasAttribute('data-field')) lock(el, true)
  }
  for (const el of outside(body, '[data-show-id]')) {
    const r = results.global[el.getAttribute('data-show-id')!]
    setShown(el, !!(r?.ok && truthy(r.value)))
  }

  // 목록
  for (const rep of spec.repeats) {
    const slot = rowSlots.get(rep.key)
    if (!slot) continue
    const rows = rowsOf(values, rep)
    const ids = rows.map((r) => r._id).join('|')
    if ((slot.box as HTMLElement).dataset.ids !== ids) {
      ;(slot.box as HTMLElement).dataset.ids = ids
      slot.box.replaceChildren(
        ...rows.map((r, i) => {
          const el = slot.tpl.cloneNode(true) as Element
          el.setAttribute('data-row-index', String(i))
          el.setAttribute('data-row-id', r._id)
          return el
        }),
      )
    }
    const init = new Map(rep.fields.map((f) => [f.key, f.initial]))
    ;[...slot.box.children].forEach((rowEl, i) => {
      const row = rows[i] ?? { _id: '' }
      const res = results.rows[rep.key]?.[i] ?? {}
      for (const el of rowEl.querySelectorAll('[data-field]')) {
        const key = el.getAttribute('data-field')!
        if (!el.hasAttribute('data-calc')) fillField(el, row[key], init.get(key) ?? '')
        lock(el, false)
      }
      for (const el of rowEl.querySelectorAll('[data-cid]')) {
        fillCalc(el, res[el.getAttribute('data-cid')!], row[el.getAttribute('data-field') ?? ''])
        if (!el.hasAttribute('data-field')) lock(el, true)
      }
      for (const el of rowEl.querySelectorAll('[data-show-id]')) {
        const r = res[el.getAttribute('data-show-id')!]
        setShown(el, !!(r?.ok && truthy(r.value)))
      }
    })
  }

  // data-max: 다 찬 목록은 줄 추가 버튼을 숨긴다
  for (const rep of spec.repeats) {
    const full = rep.max !== undefined && rowsOf(values, rep).length >= rep.max
    for (const btn of body.querySelectorAll<HTMLElement>(`[data-add-row="${rep.key}"]`)) btn.hidden = full
  }

  // 보기 화면: 목록에서 칸이 모두 빈 줄은 숨긴다 (최소 줄 수로 보이던 빈 줄 등)
  for (const slot of rowSlots.values()) {
    for (const rowEl of slot.box.children) if (rowEl instanceof HTMLElement) rowEl.hidden = !editing && isEmptyBox(rowEl)
  }

  // data-hide-empty: 보기 화면에서 안의 입력 칸이 모두 비면 숨긴다 (data-show 로 숨긴 것은 그대로)
  for (const el of body.querySelectorAll<HTMLElement>('[data-hide-empty]')) {
    const empty = !editing && isEmptyBox(el)
    if (el.hasAttribute('data-show-id')) {
      if (empty) el.hidden = true
    } else el.hidden = empty
  }

  // 보기 화면: 여러 줄 칸은 글 길이만큼만 (빈 자리가 길게 남지 않게). data-grow 는 편집 화면에서도 (2026-11-30)
  // 숨김(data-show · data-hide-empty)이 다 정해진 뒤에 잰다 — 숨은 칸은 높이를 잴 수 없다 (2026-12-06)
  fitTextareas(body, editing)
}

/** 여러 줄 칸 높이 맞추기. 폭이 바뀌면(스크롤 막대 · 글꼴 · 창 크기) 다시 부른다 */
function fitTextareas(body: Element, editing: boolean) {
  for (const ta of body.querySelectorAll('textarea')) {
    if (editing && !ta.hasAttribute('data-grow')) {
      ta.style.removeProperty('height')
      ta.style.removeProperty('min-height')
    } else fitHeight(ta)
  }
}

/**
 * 글 길이만큼 높이 (2026-12-06): height 와 함께 min-height 도 준다.
 * 룰 CSS 가 칸을 flex: 1(기준 크기 0)로 늘이는 배치에서는 height 가 무시되어, 보기 화면에서 아래 줄이 잘렸다
 * (인세인 사명 · 크툴루 장비 · 마기카로기아 메모 등). min-height 는 flex 에서도 지켜진다.
 */
function fitHeight(ta: HTMLTextAreaElement) {
  ta.style.height = '0px'
  ta.style.minHeight = '0px'
  const h = `${ta.scrollHeight + 2}px`
  ta.style.height = h
  ta.style.minHeight = h
}

/** 안(자신 포함)의 글 · 숫자 칸이 모두 비고 체크 상자가 모두 꺼져 있는가 (고르기 칸 · 계산 칸은 보지 않음) */
function isEmptyBox(el: Element): boolean {
  const fields = [...(el.matches('[data-field]') ? [el] : []), ...el.querySelectorAll('[data-field]')]
  return fields.every((f) => {
    if (f instanceof HTMLInputElement) return f.type === 'checkbox' ? !f.checked : f.value.trim() === ''
    if (f instanceof HTMLTextAreaElement || f instanceof HTMLSelectElement) return f.value.trim() === ''
    return true
  })
}

export function SheetFrame({ template: rawTemplate, styles: rawStyles, tables, values, editing, colors, onChange, label }: SheetFrameProps) {
  // 저장된 틀 · CSS 도 그릴 때마다 다시 정리한다 (공유 사본 등 API 로 직접 넣은 값이 올 수 있음, 2026-11-30 보안 점검)
  const template = useMemo(() => sanitizeTemplate(rawTemplate, {}), [rawTemplate])
  const styles = useMemo(() => sanitizeCss(rawStyles, {}), [rawStyles])
  const spec = useMemo(() => analyzeTemplate(template), [template])
  const results = useMemo(() => computeSheet(spec, values, tables), [spec, values, tables])
  const hostRef = useRef<HTMLDivElement>(null)
  const dom = useRef<{ root: ShadowRoot; body: HTMLElement; rows: Map<string, { box: Element; tpl: Element }> } | null>(null)
  const latest = useRef({ values, editing, onChange, spec })
  useLayoutEffect(() => {
    latest.current = { values, editing, onChange, spec }
  })

  // 틀 그리기 (틀 · CSS 가 바뀔 때만)
  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    root.replaceChildren()
    const base = document.createElement('style')
    base.textContent = BASE_CSS
    const rule = document.createElement('style')
    rule.textContent = styles
    const body = document.createElement('div')
    body.className = 'orx-root'
    body.innerHTML = spec.html
    root.append(base, rule, body)
    const rows = new Map<string, { box: Element; tpl: Element }>()
    for (const box of body.querySelectorAll('[data-repeat]')) {
      const key = box.getAttribute('data-repeat') ?? ''
      const tpl = box.querySelector('[data-row]')
      if (!tpl) continue
      tpl.remove()
      box.replaceChildren()
      rows.set(key, { box, tpl })
      // 틀에 줄 추가 버튼이 없으면 목록 뒤에 하나 붙인다
      if (!body.querySelector(`[data-add-row="${key}"]`)) {
        const add = document.createElement('button')
        add.type = 'button'
        add.className = 'orx-add'
        add.setAttribute('data-add-row', key)
        add.textContent = '+ 줄 추가'
        const anchor = box.closest('table') ?? box
        anchor.after(add)
      }
    }
    dom.current = { root, body, rows }
  }, [spec, styles])

  // 칸 채우기 (렌더마다)
  useLayoutEffect(() => {
    const d = dom.current
    const host = hostRef.current
    if (d && host) fillSheet({ ...d, host, spec, values, results, editing, colors })
  })

  // 폭이 바뀌면 여러 줄 칸 높이를 다시 잰다 (시트 스크롤 막대가 생기거나 · 웹 글꼴이 늦게 오거나 · 창 크기, 2026-12-06)
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let width = host.clientWidth
    let frame = 0
    const refit = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const d = dom.current
        if (d) fitTextareas(d.body, latest.current.editing)
      })
    }
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (host.clientWidth === width) return
            width = host.clientWidth
            refit()
          })
    observer?.observe(host)
    document.fonts?.ready.then(refit).catch(() => {})
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [])

  // 입력 · 버튼 (한 번만 붙이고 최신 값은 latest 로)
  useEffect(() => {
    const host = hostRef.current
    const root = host?.shadowRoot
    if (!root) return
    const write = (el: Element) => {
      const { values: cur, editing: canEdit, onChange: send, spec: sp } = latest.current
      const key = el.getAttribute('data-field')
      if (!key || !canEdit || !send || !isFormEl(el)) return
      const v: string | boolean = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value
      const clearOverride = el.hasAttribute('data-calc') && v === ''
      const rowEl = el.closest('[data-row-index]')
      if (rowEl) {
        const repKey = rowEl.closest('[data-repeat]')?.getAttribute('data-repeat') ?? ''
        const rep = sp.repeats.find((r) => r.key === repKey)
        if (!rep) return
        const rows = materialize(cur, rep)
        const i = Number(rowEl.getAttribute('data-row-index'))
        if (!rows[i]) return
        const next = { ...rows[i] }
        if (clearOverride) delete next[key]
        else next[key] = v
        rows[i] = next
        send({ ...cur, [repKey]: rows })
        return
      }
      const next = { ...cur }
      if (clearOverride) delete next[key]
      else next[key] = v
      send(next)
    }
    const onInput = (e: Event) => {
      if (e.target instanceof HTMLTextAreaElement && e.target.hasAttribute('data-grow')) fitHeight(e.target)
      if (e.target instanceof Element) write(e.target)
    }
    const onClick = (e: Event) => {
      const t = e.target instanceof Element ? e.target : null
      const { values: cur, editing: canEdit, onChange: send, spec: sp } = latest.current
      if (!t || !canEdit || !send) return
      const add = t.closest('[data-add-row]')
      if (add) {
        const rep = sp.repeats.find((r) => r.key === add.getAttribute('data-add-row'))
        if (!rep) return
        const rows = materialize(cur, rep)
        if (rows.length >= (rep.max ?? 200)) return
        send({ ...cur, [rep.key]: [...rows, { _id: newRowId() }] })
        return
      }
      const remove = t.closest('[data-remove-row]')
      const rowEl = remove?.closest('[data-row-index]')
      if (remove && rowEl) {
        const repKey = rowEl.closest('[data-repeat]')?.getAttribute('data-repeat') ?? ''
        const rep = sp.repeats.find((r) => r.key === repKey)
        if (!rep) return
        const rows = materialize(cur, rep)
        const i = Number(rowEl.getAttribute('data-row-index'))
        // 최소 줄 수 아래로는 줄을 지우지 않고 칸만 비운다
        const next = rows.length > rep.min ? rows.filter((_, j) => j !== i) : rows.map((r, j) => (j === i ? { _id: r._id } : r))
        send({ ...cur, [repKey]: next })
      }
    }
    root.addEventListener('input', onInput)
    root.addEventListener('change', onInput)
    root.addEventListener('click', onClick)
    return () => {
      root.removeEventListener('input', onInput)
      root.removeEventListener('change', onInput)
      root.removeEventListener('click', onClick)
    }
  }, [spec, styles])

  return <div ref={hostRef} className="sheet-frame" role="group" aria-label={label} />
}
