import { useState, type FormEvent } from 'react'
import { PageHeading } from '../../components/PageHeading'
import {
  calcText,
  checkDiceInput,
  checkPickInput,
  clampTrials,
  cocLabel,
  COMPARE_OPS,
  diceLabel,
  DICE_LIMITS,
  loadHistory,
  multiLabel,
  parseChoices,
  PICK_LIMITS,
  pickLabel,
  pickRandom,
  PRESETS,
  pushHistory,
  rollCoc,
  rollTrials,
  rowMarks,
  saveHistory,
  type CocResult,
  type CompareOp,
  type DiceMod,
  type DiceRoll,
  type HistoryEntry,
  type PickResult,
} from './dice'
import './dice.css'

const newId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
/** 기록 한 건 (시각 · id 는 누른 순간 — 컴포넌트 밖에서 만든다) */
const diceEntry = (roll: DiceRoll): HistoryEntry => ({ id: newId(), at: Date.now(), kind: 'dice', roll })
const multiEntry = (rolls: DiceRoll[]): HistoryEntry => ({ id: newId(), at: Date.now(), kind: 'multi', rolls })
const pickEntry = (pick: PickResult): HistoryEntry => ({ id: newId(), at: Date.now(), kind: 'pick', pick })
const cocEntry = (coc: CocResult): HistoryEntry => ({ id: newId(), at: Date.now(), kind: 'coc', coc })
const timeText = (at: number) => new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

function RollResult({ r }: { r: DiceRoll }) {
  const tone = r.compare ? (r.compare.ok ? 'ok' : 'fail') : ''
  return (
    <div className={`dice-result ${tone}`} aria-live="polite">
      <span className="dice-result-label">{diceLabel(r)}</span>
      <b className="dice-result-total">{r.total}</b>
      {r.compare && <span className="dice-result-verdict">{r.compare.ok ? '성공' : '실패'}</span>}
      {r.rolls.length > 1 && <span className="dice-result-rolls">({r.rolls.join(', ')})</span>}
      {calcText(r) && <span className="dice-result-calc">{calcText(r)}</span>}
    </div>
  )
}

/** 시행 횟수 2회 이상: 상자 하나에 굴린 식 한 번 + 시행마다 한 줄 (높음 · 낮음 표시 없음) */
function MultiResult({ rs }: { rs: DiceRoll[] }) {
  return (
    <div className="dice-result dice-multi" aria-live="polite">
      <span className="dice-result-label">{multiLabel(rs)}</span>
      <ol className="dice-multi-list">
        {rs.map((r, i) => (
          <li key={i} className={r.compare ? (r.compare.ok ? 'ok' : 'fail') : undefined}>
            <span className="dice-multi-n">{i + 1}회</span>
            <b className="dice-multi-total">{r.total}</b>
            {r.compare && <span className="dice-result-verdict">{r.compare.ok ? '성공' : '실패'}</span>}
            {r.rolls.length > 1 && <span className="dice-result-rolls">({r.rolls.join(', ')})</span>}
            {calcText(r) && <span className="dice-result-calc">{calcText(r)}</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}

function PickView({ p }: { p: PickResult }) {
  return (
    <div className="dice-result dice-multi" aria-live="polite">
      <span className="dice-result-label">{pickLabel(p)}</span>
      <ol className="pick-list">
        {p.picks.map((v, i) => (
          <li key={i}>
            <span className="dice-multi-n">{i + 1}</span>
            <b>{v}</b>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** 최근 기록 한 줄의 합계 나열: "12, 8, 15 (성공 2)" */
const multiSummary = (rs: DiceRoll[]) => {
  const totals = rs.map((r) => r.total).join(', ')
  return rs[0].compare ? `${totals} (성공 ${rs.filter((r) => r.compare?.ok).length})` : totals
}

function CocTable({ c }: { c: CocResult }) {
  const row = (r: CocResult['rows'][number]) => {
    const marks = rowMarks(r.values)
    return (
      <tr key={r.key}>
        <th scope="row">{r.label}</th>
        {r.values.map((v, i) => (
          <td key={i}>
            <span className={`coc-val${marks[i] ? ` ${marks[i]}` : ''}`} title={marks[i] === 'high' ? '가장 높은 값' : marks[i] === 'low' ? '가장 낮은 값' : undefined}>
              {v}
            </span>
          </td>
        ))}
      </tr>
    )
  }
  return (
    <div className="coc-scroll">
      <table className="coc-table">
        <caption>탐사자 만들기 ({c.trials}회 굴림)</caption>
        <tbody>
          {c.rows.map(row)}
          {c.backstory && (
            <>
              <tr className="coc-sub">
                <th colSpan={c.trials + 1} scope="rowgroup">
                  백스토리 (수호자 룰북 43~45p)
                </th>
              </tr>
              {c.extra.map(row)}
            </>
          )}
        </tbody>
      </table>
    </div>
  )
}

/** /dice — 주사위 계산기 (2026-12-06, 캐릭터 아카이브 하위 메뉴) */
export default function DicePage() {
  const [count, setCount] = useState('1')
  const [sides, setSides] = useState('6')
  const [op, setOp] = useState<CompareOp | ''>('')
  const [target, setTarget] = useState('')
  const [mul, setMul] = useState('')
  const [add, setAdd] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [last, setLast] = useState<DiceRoll[] | null>(null)
  const [diceTrials, setDiceTrials] = useState('1')
  const [trials, setTrials] = useState('3')
  const [coc, setCoc] = useState<CocResult | null>(null)
  const [choices, setChoices] = useState('')
  const [pickCount, setPickCount] = useState('1')
  const [independent, setIndependent] = useState(false)
  const [pickError, setPickError] = useState<string | null>(null)
  const [pick, setPick] = useState<PickResult | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())

  const remember = (entry: HistoryEntry) => {
    setHistory((prev) => {
      const next = pushHistory(prev, entry)
      saveHistory(next)
      return next
    })
  }

  const doRoll = (n: number, m: number, cmp?: { op: CompareOp; target: number }, times = 1, mod: DiceMod = {}) => {
    const rs = rollTrials(times, n, m, cmp, undefined, mod)
    setLast(rs)
    setError(null)
    remember(rs.length === 1 ? diceEntry(rs[0]) : multiEntry(rs))
  }

  const submitCustom = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(count)
    const m = Number(sides)
    const t = op ? (target.trim() === '' ? NaN : Number(target)) : undefined
    // 곱하기 · 더하기 칸이 비면 ×1 · +0 (2026-12-11)
    const mod: DiceMod = { mul: mul.trim() === '' ? 1 : Number(mul), add: add.trim() === '' ? 0 : Number(add) }
    const problem = checkDiceInput(n, m, t, mod)
    if (problem) {
      setError(problem)
      return
    }
    const times = clampTrials(Number(diceTrials), 1)
    setDiceTrials(String(times))
    doRoll(n, m, op && t !== undefined ? { op, target: t } : undefined, times, mod)
  }

  const doCoc = (backstory: boolean) => {
    const n = clampTrials(Number(trials), 3)
    setTrials(String(n))
    const c = rollCoc(n, backstory)
    setCoc(c)
    remember(cocEntry(c))
  }

  const submitPick = (e: FormEvent) => {
    e.preventDefault()
    const list = parseChoices(choices)
    const n = Number(pickCount)
    const problem = checkPickInput(list, n, independent)
    if (problem) {
      setPickError(problem)
      return
    }
    const p = pickRandom(list, n, independent)
    setPickError(null)
    setPick(p)
    remember(pickEntry(p))
  }

  const clearHistory = () => {
    setHistory([])
    saveHistory([])
  }

  return (
    <>
      <PageHeading eyebrow="CHARACTER ARCHIVE / DICE" title="주사위 계산기" description="nDm 주사위를 굴리거나 CoC 탐사자 특성치를 뽑거나, 선택지 중에서 무작위로 골라 보세요." />

      <div className="dice-page">
        <section className="dice-card" aria-labelledby="dice-roll-title">
          <h3 id="dice-roll-title">주사위</h3>
          <div className="dice-presets" role="group" aria-label="빠른 굴림">
            {PRESETS.map((m) => (
              <button key={m} type="button" className="btn dice-preset" onClick={() => doRoll(1, m)}>
                1D{m}
              </button>
            ))}
          </div>
          <form className="dice-custom" onSubmit={submitCustom} noValidate>
            <span className="dice-custom-label">직접 입력</span>
            <input
              className="field-input dice-num"
              type="number"
              inputMode="numeric"
              min={DICE_LIMITS.countMin}
              max={DICE_LIMITS.countMax}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              aria-label="주사위 수"
            />
            <b className="dice-d">D</b>
            <input
              className="field-input dice-num"
              type="number"
              inputMode="numeric"
              min={DICE_LIMITS.sidesMin}
              max={DICE_LIMITS.sidesMax}
              value={sides}
              onChange={(e) => setSides(e.target.value)}
              aria-label="면 수"
            />
            <b className="dice-d" aria-hidden="true">
              ×
            </b>
            <input
              className="field-input dice-num dice-mod"
              type="number"
              inputMode="numeric"
              min={DICE_LIMITS.mulMin}
              max={DICE_LIMITS.mulMax}
              placeholder="1"
              value={mul}
              onChange={(e) => setMul(e.target.value)}
              aria-label="곱하기"
            />
            <b className="dice-d" aria-hidden="true">
              +
            </b>
            <input
              className="field-input dice-num dice-mod"
              type="number"
              inputMode="numeric"
              min={DICE_LIMITS.addMin}
              max={DICE_LIMITS.addMax}
              placeholder="0"
              value={add}
              onChange={(e) => setAdd(e.target.value)}
              aria-label="더하기"
            />
            <select className="field-input dice-op" value={op} onChange={(e) => setOp(e.target.value as CompareOp | '')} aria-label="비교">
              <option value="">비교 없음</option>
              {COMPARE_OPS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <input
              className="field-input dice-num"
              type="number"
              inputMode="numeric"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              disabled={!op}
              aria-label="비교할 숫자"
            />
            <label className="coc-trials">
              <span>시행 횟수</span>
              <input
                className="field-input dice-num"
                type="number"
                inputMode="numeric"
                min={DICE_LIMITS.trialsMin}
                max={DICE_LIMITS.trialsMax}
                value={diceTrials}
                onChange={(e) => setDiceTrials(e.target.value)}
              />
            </label>
            <button type="submit" className="btn primary">
              굴리기
            </button>
          </form>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {last ? last.length === 1 ? <RollResult r={last[0]} /> : <MultiResult rs={last} /> : <p className="dice-hint">버튼을 누르거나 직접 입력해 굴려 보세요.</p>}
        </section>

        <section className="dice-card" aria-labelledby="dice-coc-title">
          <h3 id="dice-coc-title">CoC 탐사자 특성치 뽑기</h3>
          <div className="coc-actions">
            <button type="button" className="btn primary" onClick={() => doCoc(false)}>
              특성치만 뽑기
            </button>
            <button type="button" className="btn" onClick={() => doCoc(true)}>
              백스토리 포함하기
            </button>
            <label className="coc-trials">
              <span>시행 횟수</span>
              <input
                className="field-input dice-num"
                type="number"
                inputMode="numeric"
                min={DICE_LIMITS.trialsMin}
                max={DICE_LIMITS.trialsMax}
                value={trials}
                onChange={(e) => setTrials(e.target.value)}
              />
            </label>
            <span className="coc-legend">
              <span className="coc-val high">높음</span> 줄마다 가장 높은 값 · <span className="coc-val low">낮음</span> 가장 낮은 값
            </span>
          </div>
          {coc && <CocTable c={coc} />}
        </section>

        <section className="dice-card" aria-labelledby="dice-pick-title">
          <h3 id="dice-pick-title">랜덤 선택하기</h3>
          <form className="pick-form" onSubmit={submitPick} noValidate>
            <label className="pick-choices">
              <span>선택지</span>
              <input className="field-input" type="text" value={choices} onChange={(e) => setChoices(e.target.value)} placeholder="사과, 배, 귤" />
            </label>
            <label className="coc-trials">
              <span>선택 수</span>
              <input
                className="field-input dice-num"
                type="number"
                inputMode="numeric"
                min={PICK_LIMITS.min}
                max={PICK_LIMITS.max}
                value={pickCount}
                onChange={(e) => setPickCount(e.target.value)}
              />
            </label>
            <label className="pick-independent">
              <input type="checkbox" checked={independent} onChange={(e) => setIndependent(e.target.checked)} />
              <span>독립시행</span>
            </label>
            <button type="submit" className="btn primary">
              고르기
            </button>
          </form>
          {pickError && (
            <p className="field-error" role="alert">
              {pickError}
            </p>
          )}
          {pick && <PickView p={pick} />}
        </section>

        <section className="dice-card" aria-labelledby="dice-history-title">
          <div className="dice-card-head">
            <h3 id="dice-history-title">최근 기록</h3>
            <button type="button" className="btn small" onClick={clearHistory} disabled={history.length === 0}>
              기록 지우기
            </button>
          </div>
          {history.length === 0 ? (
            <p className="dice-hint">아직 굴린 기록이 없어요. 최근 10건까지 이 기기에 남아요.</p>
          ) : (
            <ol className="dice-history">
              {history.map((h) => (
                <li key={h.id}>
                  <time>{timeText(h.at)}</time>
                  {h.kind === 'dice' ? (
                    <>
                      <span className="h-label">{diceLabel(h.roll)}</span>
                      <b className={`h-total${h.roll.compare ? (h.roll.compare.ok ? ' ok' : ' fail') : ''}`}>{h.roll.total}</b>
                      {h.roll.compare && <span className={`h-verdict ${h.roll.compare.ok ? 'ok' : 'fail'}`}>{h.roll.compare.ok ? '성공' : '실패'}</span>}
                      {h.roll.rolls.length > 1 && <span className="h-rolls">({h.roll.rolls.join(', ')})</span>}
                      {calcText(h.roll) && <span className="h-rolls">{calcText(h.roll)}</span>}
                    </>
                  ) : h.kind === 'pick' ? (
                    <>
                      <span className="h-label">{pickLabel(h.pick)}</span>
                      <span className="h-rolls">{h.pick.picks.join(', ')}</span>
                    </>
                  ) : h.kind === 'multi' ? (
                    <>
                      <span className="h-label">{multiLabel(h.rolls)}</span>
                      <span className="h-rolls">{multiSummary(h.rolls)}</span>
                    </>
                  ) : (
                    <>
                      <span className="h-label">{cocLabel(h.coc)}</span>
                      <button type="button" className="text-link h-open" onClick={() => setCoc(h.coc)}>
                        표 다시 보기
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  )
}
