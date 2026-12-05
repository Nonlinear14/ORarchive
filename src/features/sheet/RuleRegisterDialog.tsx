import { useState, type FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Modal } from '../../components/Modal'
import { readRulePackage, RuleFileError, type RulePackage } from './ruleFile'
import { defaultTone, useRuleFiles, type RuleFileMeta } from './ruleStore'
import { ToneSwatches } from './ToneSwatches'
import './sheet.css'

/**
 * 룰 등록 창 (4-2, 2026-11-29): 관리자에게 받은 룰 파일(ZIP) + 암호 → 브라우저에서 풀고 검사 →
 * 이름 · 버전 확인, 칩 색 고르기 → 등록. 같은 룰 키가 이미 있으면 "바꿔서 등록" (캐릭터 값은 그대로).
 */
export function RuleRegisterDialog({ onClose, onDone }: { onClose(): void; onDone?(rule: RuleFileMeta): void }) {
  const ruleFiles = useRuleFiles()
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<{ message: string; problems: string[] } | null>(null)
  const [pkg, setPkg] = useState<RulePackage | null>(null)
  const [tone, setTone] = useState(1)
  const [saving, setSaving] = useState(false)
  const existing = pkg ? ruleFiles.rules.find((r) => r.key === pkg.manifest.key) : undefined

  async function read(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    setReading(true)
    setError(null)
    try {
      const next = await readRulePackage(file, password)
      setPkg(next)
      setTone(ruleFiles.rules.find((r) => r.key === next.manifest.key)?.color ?? defaultTone(next.manifest))
    } catch (e) {
      setError(
        e instanceof RuleFileError
          ? { message: e.message, problems: e.problems }
          : { message: '룰 파일을 읽지 못했어요. 관리자에게 받은 파일이 맞는지 확인해 주세요.', problems: [] },
      )
    } finally {
      setReading(false)
    }
  }

  async function save() {
    if (!pkg) return
    setSaving(true)
    setError(null)
    try {
      const meta = await ruleFiles.save(pkg, tone, existing?.id)
      onDone?.(meta)
      onClose()
    } catch (e) {
      setError({ message: e instanceof Error ? `등록하지 못했어요: ${e.message}` : '등록하지 못했어요.', problems: [] })
      setSaving(false)
    }
  }

  return (
    <Modal title="룰 등록" eyebrow="캐릭터 시트" onClose={saving ? () => {} : onClose} className="rule-register">
      {!pkg ? (
        <form onSubmit={read} className="rule-register-form" noValidate>
          <p className="rule-register-lead">관리자에게 받은 룰 파일(.zip)과 암호를 넣어 주세요. 한 번 등록하면 이 계정에 계속 남아요.</p>
          <label className="field-label" htmlFor="rule-file">
            룰 파일
          </label>
          <input
            id="rule-file"
            className="field-input"
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setError(null)
            }}
          />
          <label className="field-label" htmlFor="rule-password">
            암호
          </label>
          <input
            id="rule-password"
            className="field-input"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setError(null)
            }}
          />
          <p className="rule-register-note">암호는 파일을 여는 데만 쓰고 저장하지 않아요.</p>
          {error && <RuleError error={error} />}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="btn primary" disabled={!file || reading}>
              {reading ? '읽는 중…' : '파일 읽기'}
            </button>
          </div>
        </form>
      ) : (
        <div className="rule-register-form">
          <dl className="rule-register-info">
            <dt>룰</dt>
            <dd>
              <span className={`kind-chip rule-tone-${tone}`}>{pkg.manifest.name}</span>
            </dd>
            <dt>룰 파일 버전</dt>
            <dd>{pkg.manifest.version}</dd>
            <dt>시트</dt>
            <dd>
              칸 {pkg.stats.fields} · 계산 {pkg.stats.calcs}
              {pkg.stats.lists > 0 && ` · 목록 ${pkg.stats.lists}`}
            </dd>
          </dl>
          <span className="field-label">칩 색</span>
          <ToneSwatches value={tone} onChange={setTone} />
          {existing && (
            <div className="callout rule-replace-note" role="note">
              <Icon name="alert" />
              <span>
                이미 등록한 <b>{existing.name}</b>(버전 {existing.version}) 룰 파일이 있어요. 등록하면 새 파일로 바뀌어요. 캐릭터에 적어 둔 값은
                그대로예요.
              </span>
            </div>
          )}
          {error && <RuleError error={error} />}
          <div className="modal-actions">
            <button type="button" className="btn" disabled={saving} onClick={() => setPkg(null)}>
              다른 파일
            </button>
            <button type="button" className={existing ? 'btn danger' : 'btn primary'} disabled={saving} onClick={() => void save()}>
              {saving ? '등록 중…' : existing ? '바꿔서 등록' : '등록'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function RuleError({ error }: { error: { message: string; problems: string[] } }) {
  return (
    <div className="field-error rule-error" role="alert">
      {error.message}
      {error.problems.length > 0 && (
        <ul>
          {error.problems.slice(0, 8).map((p) => (
            <li key={p}>{p}</li>
          ))}
          {error.problems.length > 8 && <li>그 밖에 {error.problems.length - 8}개</li>}
        </ul>
      )}
    </div>
  )
}
