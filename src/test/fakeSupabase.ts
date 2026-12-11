/**
 * 테스트용 가짜 Supabase 클라이언트.
 * 앱이 쓰는 부분(auth 일부, from().select/insert/update/eq/is/order/limit/single/maybeSingle, rpc)만
 * 메모리 테이블 위에서 흉내 낸다. RLS 처럼 현재 사용자의 행만 보이고, documents UPDATE 는 version 을 올린다.
 */
import type { Session, User } from '@supabase/supabase-js'
import type { FolioClient } from '../lib/supabase'

type Row = Record<string, unknown>
type PgError = { message: string; code: string; details: string; hint: string }
type Result = { data: unknown; error: PgError | null }

export interface FakeSupabaseOptions {
  user?: User | null
  /** getSession() 응답을 지연시킨다 (로딩 상태 테스트용) */
  sessionDelayMs?: number
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    aud: 'authenticated',
    app_metadata: { provider: 'google' },
    user_metadata: { full_name: '달빛 기록자', avatar_url: null },
    email: 'reader@example.com',
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as User
}

function makeSession(user: User): Session {
  return {
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user,
  }
}

const pgError = (message: string, code = ''): PgError => ({ message, code, details: '', hint: '' })

export function createFakeSupabase(options: FakeSupabaseOptions = {}) {
  let currentUser: User | null = options.user === undefined ? makeUser() : options.user
  const tables: Record<string, Row[]> = { profiles: [], projects: [], documents: [], rule_files: [], shared_sheets: [], shared_profiles: [] }
  const authListeners = new Set<(event: string, session: Session | null) => void>()
  let idSeq = 0
  // 인스턴스마다 다른 id — 앱 전역 PendingStore(메모리) 기록이 테스트 사이에 섞이지 않게
  const idPrefix = Math.random().toString(36).slice(2, 8)
  let clock = Date.parse('2026-11-24T09:00:00.000Z')
  const now = () => new Date((clock += 1000)).toISOString()

  const control = {
    /** true 면 모든 DB 요청이 fetch 실패처럼 돌아온다 */
    offline: false,
    /** 다음 DB 요청 하나를 이 오류로 실패시킨다 */
    failNext: null as PgError | null,
    /** 실행된 DB 요청 기록 */
    calls: [] as { table: string; op: string; filters: [string, string, unknown][] }[],
    signInWithOAuth: { error: null as { message: string } | null, calls: [] as unknown[] },
    rpcCalls: [] as string[],
    /** 내 클라우드 공간 사용량을 이 값으로 (없으면 실제로 셈) */
    storageUsed: undefined as number | undefined,
    /** true 면 0006 마이그레이션 전처럼 사용량 함수가 없음 */
    storageMissing: false,
    /** 이용 암호 (0007). 없으면 마이그레이션 전처럼 암호 함수가 없음 */
    accessCode: undefined as string | undefined,
    /** 캐릭터 시트 새로 만들기 잠금 (0008). 없으면 마이그레이션 전처럼 함수가 없음, 'error' 면 읽기 실패 */
    sheetPolicy: undefined as { locked: boolean; admin: boolean } | 'error' | undefined,
    tables,
    setUser(user: User | null) {
      currentUser = user
      const session = user ? makeSession(user) : null
      authListeners.forEach((listener) => listener(user ? 'SIGNED_IN' : 'SIGNED_OUT', session))
    },
    /** 다른 기기에서 저장한 것처럼 서버 행을 직접 바꾼다 (version 증가) */
    serverEdit(table: string, id: string, patch: Row) {
      const row = tables[table].find((r) => r.id === id)
      if (!row) throw new Error(`no row ${id}`)
      Object.assign(row, patch, { updated_at: now() })
      if (table === 'documents') row.version = (row.version as number) + 1
    },
    insertDocument(row: Row): Row & { id: string } {
      const full = {
        id: `doc-${idPrefix}-${++idSeq}`,
        owner_id: currentUser?.id,
        project_id: null,
        type: 'handout',
        title: '',
        content: {},
        visibility: 'private',
        version: 1,
        created_at: now(),
        updated_at: now(),
        deleted_at: null,
        ...row,
      }
      tables.documents.push(full)
      return full
    },
  }

  function visible(table: string): Row[] {
    const uid = currentUser?.id
    if (!uid) return []
    const ownerKey = table === 'profiles' ? 'id' : 'owner_id'
    return tables[table].filter((row) => row[ownerKey] === uid)
  }

  function pick(row: Row, columns: string): Row {
    if (columns.trim() === '*') return { ...row }
    const out: Row = {}
    columns.split(',').forEach((c) => {
      const key = c.trim()
      // PostgREST 의 'alias:column->>field' (JSON 값 하나를 글자로)
      const json = /^(\w+):(\w+)->>(\w+)$/.exec(key)
      if (json) {
        const value = (row[json[2]] as Row | undefined)?.[json[3]]
        out[json[1]] = value === undefined || value === null ? null : String(value)
        return
      }
      // 'alias:column->field' (JSON 값 그대로)
      const raw = /^(\w+):(\w+)->(\w+)$/.exec(key)
      if (raw) {
        const value = (row[raw[2]] as Row | undefined)?.[raw[3]]
        out[raw[1]] = value === undefined ? null : structuredClone(value)
        return
      }
      out[key] = row[key]
    })
    return out
  }

  function from(table: string) {
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
    let payload: Row = {}
    let columns = '*'
    let returning = false
    let mode: 'many' | 'single' | 'maybe' = 'many'
    const filters: [string, string, unknown][] = []
    let order: { column: string; ascending: boolean } | null = null
    let limit: number | null = null

    const execute = (): Result => {
      control.calls.push({ table, op, filters: [...filters] })
      if (control.offline) return { data: null, error: pgError('TypeError: Failed to fetch') }
      if (control.failNext) {
        const error = control.failNext
        control.failNext = null
        return { data: null, error }
      }
      const matches = (row: Row) =>
        filters.every(([kind, col, val]) => (kind === 'is' ? (row[col] ?? null) === val : row[col] === val))

      let rows: Row[]
      if (op === 'insert') {
        if (!currentUser) return { data: null, error: pgError('new row violates row-level security policy', '42501') }
        const base: Row =
          table === 'documents'
            ? {
                id: `doc-${idPrefix}-${++idSeq}`,
                owner_id: currentUser.id,
                project_id: null,
                title: '',
                content: {},
                visibility: 'private',
                version: 1,
                deleted_at: null,
              }
            : table === 'shared_profiles'
              ? { id: crypto.randomUUID(), owner_id: currentUser.id }
              : table === 'rule_files' || table === 'shared_sheets'
              ? { id: `${table === 'rule_files' ? 'rule' : 'share'}-${idPrefix}-${++idSeq}`, owner_id: currentUser.id }
              : { id: `row-${++idSeq}` }
        const row: Row = { ...base, created_at: now(), updated_at: now(), ...payload }
        // 인적사항 공유 (0010): 내 캐릭터 문서에만, 캐릭터마다 하나
        if (table === 'shared_profiles') {
          const doc = tables.documents.find((d) => d.id === row.document_id)
          if (!doc || doc.owner_id !== currentUser.id || doc.type !== 'character')
            return { data: null, error: pgError('new row violates row-level security policy', '42501') }
          if (tables.shared_profiles.some((r) => r.document_id === row.document_id))
            return { data: null, error: pgError('duplicate key value violates unique constraint', '23505') }
        }
        if (table === 'rule_files' && tables.rule_files.some((r) => r.owner_id === row.owner_id && r.rule_key === row.rule_key)) {
          return { data: null, error: pgError('duplicate key value violates unique constraint "rule_files_owner_key"', '23505') }
        }
        tables[table].push(row)
        rows = [row]
      } else if (op === 'delete') {
        rows = visible(table).filter(matches)
        tables[table] = tables[table].filter((row) => !rows.includes(row))
      } else if (op === 'update') {
        rows = visible(table).filter(matches)
        rows.forEach((row) => {
          Object.assign(row, payload, { updated_at: now() })
          if (table === 'documents') row.version = (row.version as number) + 1
        })
      } else {
        rows = visible(table).filter(matches)
        if (order) {
          const { column, ascending } = order
          rows = [...rows].sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1))
        }
        if (limit !== null) rows = rows.slice(0, limit)
      }

      if (op !== 'select' && !returning) return { data: null, error: null }
      const data = rows.map((row) => pick(row, columns))
      if (mode === 'single') {
        return data.length === 1
          ? { data: data[0], error: null }
          : { data: null, error: pgError('JSON object requested, multiple (or no) rows returned', 'PGRST116') }
      }
      if (mode === 'maybe') {
        return data.length <= 1
          ? { data: data[0] ?? null, error: null }
          : { data: null, error: pgError('multiple rows', 'PGRST116') }
      }
      return { data, error: null }
    }

    const builder = {
      select(cols = '*') {
        columns = cols
        if (op !== 'select') returning = true
        return builder
      },
      insert(row: Row) {
        op = 'insert'
        payload = row
        return builder
      },
      update(patch: Row) {
        op = 'update'
        payload = patch
        return builder
      },
      delete() {
        op = 'delete'
        return builder
      },
      eq(column: string, value: unknown) {
        filters.push(['eq', column, value])
        return builder
      },
      is(column: string, value: unknown) {
        filters.push(['is', column, value])
        return builder
      },
      order(column: string, opts: { ascending?: boolean } = {}) {
        order = { column, ascending: opts.ascending ?? true }
        return builder
      },
      limit(count: number) {
        limit = count
        return builder
      },
      single() {
        mode = 'single'
        return builder
      },
      maybeSingle() {
        mode = 'maybe'
        return builder
      },
      then<T>(resolve: (value: Result) => T, reject?: (reason: unknown) => T) {
        return Promise.resolve().then(execute).then(resolve, reject)
      },
    }
    return builder
  }

  const auth = {
    async getSession() {
      if (options.sessionDelayMs) await new Promise((r) => setTimeout(r, options.sessionDelayMs))
      return { data: { session: currentUser ? makeSession(currentUser) : null }, error: null }
    },
    onAuthStateChange(callback: (event: string, session: Session | null) => void) {
      authListeners.add(callback)
      return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } }
    },
    async signInWithOAuth(args: unknown) {
      control.signInWithOAuth.calls.push(args)
      return { data: { provider: 'google', url: 'https://accounts.google.com/' }, error: control.signInWithOAuth.error }
    },
    async signOut() {
      control.setUser(null)
      return { error: null }
    },
  }

  async function rpc(name: string, args?: Record<string, unknown>) {
    control.rpcCalls.push(name)
    if (name === 'get_shared_sheet') {
      // 로그인과 상관없이 id 를 아는 한 건만 (캐릭터가 휴지통에 있으면 없음)
      const row = tables.shared_sheets.find((r) => r.id === args?.share_id)
      const doc = row && tables.documents.find((d) => d.id === row.document_id && !d.deleted_at)
      return { data: row && doc ? { payload: row.payload, updated_at: row.updated_at } : null, error: null }
    }
    if (name === 'get_shared_profile') {
      // 로그인과 상관없이 id 를 아는 한 건만, 인적사항만 (늘 지금 저장된 내용, 휴지통이면 없음)
      const row = tables.shared_profiles.find((r) => r.id === args?.share_id)
      const doc = row && tables.documents.find((d) => d.id === row.document_id && !d.deleted_at && d.type === 'character')
      return {
        data: doc ? { name: doc.title, profile: (doc.content as Row | undefined)?.profile ?? null, updated_at: doc.updated_at } : null,
        error: null,
      }
    }
    // 내 클라우드 공간 (0006): 실제 서버처럼 문서 · 룰 파일 · 공유 크기를 센다 (control.storageUsed 가 있으면 그 값)
    if (name === 'my_storage_usage') {
      if (!currentUser) return { data: null, error: pgError('not signed in', '42501') }
      if (control.storageMissing) return { data: null, error: pgError('Could not find the function public.my_storage_usage', 'PGRST202') }
      const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v ?? {})).length
      const docs = visible('documents')
      const sum = (rows: Row[], f: (r: Row) => number) => rows.reduce((n, r) => n + f(r), 0)
      const live = (type: string) => sum(docs.filter((d) => !d.deleted_at && d.type === type), (d) => size(d.content))
      const detail = {
        character: live('character'),
        log: live('log'),
        handout: live('handout'),
        roll20code: live('roll20code'),
        trash: sum(docs.filter((d) => d.deleted_at), (d) => size(d.content)),
        trashCount: docs.filter((d) => d.deleted_at).length,
        rules: sum(visible('rule_files'), (r) => size(r.manifest) + String(r.template ?? '').length + String(r.styles ?? '').length),
        shares: sum(visible('shared_sheets'), (r) => size(r.payload)),
      }
      const used = control.storageUsed ?? Object.entries(detail).reduce((n, [k, v]) => (k === 'trashCount' ? n : n + v), 0)
      return { data: { limit: 52428800, used, detail: args?.detail ? detail : null }, error: null }
    }
    if (name === 'check_access_code' || name === 'redeem_access_code') {
      if (control.accessCode === undefined) return { data: null, error: pgError('Could not find the function', 'PGRST202') }
      const ok = typeof args?.code === 'string' && args.code !== '' && args.code === control.accessCode
      if (name === 'check_access_code') return { data: ok, error: null }
      if (!currentUser) return { data: null, error: pgError('permission denied', '42501') }
      if (ok) {
        const p = tables.profiles.find((r) => r.id === currentUser!.id)
        if (p) p.access_granted = true
        else tables.profiles.push({ id: currentUser.id, nickname: '기록자', avatar_url: null, access_granted: true, created_at: now(), updated_at: now() })
      }
      return { data: ok, error: null }
    }
    if (name === 'my_sheet_policy') {
      if (!currentUser) return { data: null, error: pgError('permission denied', '42501') }
      if (control.sheetPolicy === undefined) return { data: null, error: pgError('Could not find the function public.my_sheet_policy', 'PGRST202') }
      if (control.sheetPolicy === 'error') return { data: null, error: pgError('TypeError: Failed to fetch') }
      return { data: control.sheetPolicy, error: null }
    }
    if (name === 'empty_my_trash' && currentUser) {
      const uid = currentUser.id
      const before = tables.documents.length
      if (tables.documents.some((d) => d.owner_id === uid && d.type === 'handout')) {
        const p = tables.profiles.find((r) => r.id === uid)
        if (p) p.prefs = { ...((p.prefs as Row) ?? {}), sampleSeeded: true }
      }
      tables.documents = tables.documents.filter((d) => !(d.owner_id === uid && d.deleted_at))
      return { data: before - tables.documents.length, error: null }
    }
    if (name === 'delete_my_account' && currentUser) {
      const uid = currentUser.id
      tables.documents = tables.documents.filter((r) => r.owner_id !== uid)
      tables.profiles = tables.profiles.filter((r) => r.id !== uid)
    }
    return { data: null, error: null }
  }

  const client = { auth, from, rpc } as unknown as FolioClient
  return { client, control }
}

export type FakeSupabase = ReturnType<typeof createFakeSupabase>
