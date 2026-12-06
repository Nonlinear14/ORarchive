import { useState, type FormEvent } from 'react'
import { PageHeading } from '../../components/PageHeading'
import {
  checkDiceInput,
  cocLabel,
  COMPARE_OPS,
  diceLabel,
  DICE_LIMITS,
  loadHistory,
  PRESETS,
  pushHistory,
  roll,
  rollCoc,
  rowMarks,
  saveHistory,
  type CocResult,
  type CompareOp,
  type DiceRoll,
  type HistoryEntry,
} from './dice'
import './dice.css'

const newId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
/** 기록 한 건 (시각 · id 는 누른 순간 — 컴포넌트 밖에서 만든다) */
const diceEntry = (roll: DiceRoll): HistoryEntry => ({ id: newId(), at: Date.now(), kind: 'dice', roll })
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
    </div>
  )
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

/** /dice — 주사위 굴리기 (2026-12-06, 캐릭터 아카이브 하위 메뉴) */
export default function DicePage() {
  const [count, setCount] = useState('1')
  const [sides, setSides] = useState('6')
  const [op, setOp] = useState<CompareOp | ''>('')
  const [target, setTarget] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [last, setLast] = useState<DiceRoll | null>(null)
  const [trials, setTrials] = useState('3')
  const [coc, setCoc] = useState<CocResult | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())

  const remember = (entry: HistoryEntry) => {
    setHistory((prev) => {
      const next = pushHistory(prev, entry)
      saveHistory(next)
      return next
    })
  }

  const doRoll = (n: number, m: number, cmp?: { op: CompareOp; target: number }) => {
    const r = roll(n, m, cmp)
    setLast(r)
    setError(null)
    remember(diceEntry(r))
  }

  const submitCustom = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(count)
    const m = Number(sides)
    const t = op ? (target.trim() === '' ? NaN : Number(target)) : undefined
    const problem = checkDiceInput(n, m, t)
    if (problem) {
      setError(problem)
      return
    }
    doRoll(n, m, op && t !== undefined ? { op, target: t } : undefined)
  }

  const doCoc = (backstory: boolean) => {
    const raw = Number(trials)
    const n = Number.isInteger(raw) ? Math.min(DICE_LIMITS.trialsMax, Math.max(DICE_LIMITS.trialsMin, raw)) : 3
    setTrials(String(n))
    const c = rollCoc(n, backstory)
    setCoc(c)
    remember(cocEntry(c))
  }

  const clearHistory = () => {
    setHistory([])
    saveHistory([])
  }

  return (
    <>
      <PageHeading eyebrow="CHARACTER ARCHIVE / DICE" title="주사위 굴리기" description="nDm 주사위를 굴리거나 CoC 탐사자 특성치를 한 번에 뽑아 보세요." />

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
            <button type="submit" className="btn primary">
              굴리기
            </button>
          </form>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {last ? <RollResult r={last} /> : <p className="dice-hint">버튼을 누르거나 직접 입력해 굴려 보세요.</p>}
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
          {coc ? <CocTable c={coc} /> : <p className="dice-hint">근력 · 건강 · 민첩성 · 외모 · 정신력 · 운은 3D6×5, 크기 · 지능 · 교육은 (2D6+6)×5, 백스토리는 1D10이에요.</p>}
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
