/**
 * supabase/migrations/0001_init.sql · 0002 · 0003(rule_files) · 0004(shared_sheets) 와 1:1로 맞춘 수동 타입.
 * (supabase gen types 형식을 따른다. 스키마를 바꾸면 이 파일도 함께 고친다.)
 * text + CHECK 제약 컬럼은 리터럴 유니온으로 좁혀 두었다.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type DocumentType = 'handout' | 'log' | 'character' | 'roll20code'
export type Visibility = 'private' | 'link' | 'public'

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12'
  }
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          nickname: string
          avatar_url: string | null
          /** 계정에 남기는 화면 설정 (0006, 2026-12-05 — 마이그레이션 전에는 없음) */
          prefs?: Json
          /** 이용 암호를 확인한 계정 (0007, 2026-12-05 — 마이그레이션 전에는 없음) */
          access_granted?: boolean
          /** 관리자 (0008, 2026-12-07 — SQL Editor 에서만 켬, 마이그레이션 전에는 없음) */
          is_admin?: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          nickname?: string
          avatar_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          nickname?: string
          avatar_url?: string | null
          prefs?: Json
        }
        Relationships: []
      }
      storage_usage: {
        Row: { owner_id: string; bytes: number; updated_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
      projects: {
        Row: {
          id: string
          owner_id: string
          name: string
          description: string
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          name: string
          description?: string
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          name?: string
          description?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      documents: {
        Row: {
          id: string
          owner_id: string
          project_id: string | null
          type: DocumentType
          title: string
          content: { [key: string]: Json | undefined }
          visibility: Visibility
          version: number
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          owner_id?: string
          project_id?: string | null
          type: DocumentType
          title?: string
          content?: { [key: string]: Json | undefined }
          visibility?: Visibility
          version?: number
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          project_id?: string | null
          title?: string
          content?: { [key: string]: Json | undefined }
          visibility?: Visibility
          deleted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'documents_project_id_fkey'
            columns: ['project_id']
            isOneToOne: false
            referencedRelation: 'projects'
            referencedColumns: ['id']
          },
        ]
      }
      rule_files: {
        Row: {
          id: string
          owner_id: string
          rule_key: string
          name: string
          file_version: number
          color: number
          manifest: { [key: string]: Json | undefined }
          template: string
          styles: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          rule_key: string
          name: string
          file_version: number
          color: number
          manifest: { [key: string]: Json | undefined }
          template: string
          styles: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          name?: string
          file_version?: number
          color?: number
          manifest?: { [key: string]: Json | undefined }
          template?: string
          styles?: string
        }
        Relationships: []
      }
      shared_sheets: {
        Row: {
          id: string
          owner_id: string
          document_id: string
          sheet_id: string
          version_id: string
          payload: { [key: string]: Json | undefined }
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          document_id: string
          sheet_id: string
          version_id: string
          payload: { [key: string]: Json | undefined }
          created_at?: string
          updated_at?: string
        }
        Update: {
          payload?: { [key: string]: Json | undefined }
        }
        Relationships: []
      }
      /** 인적사항 공유 (0010, 2026-12-11) — 사본 없이 링크만 */
      shared_profiles: {
        Row: {
          id: string
          owner_id: string
          document_id: string
          created_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          document_id: string
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_shared_sheet: {
        Args: { share_id: string }
        Returns: Json
      }
      get_shared_profile: {
        Args: { share_id: string }
        Returns: Json
      }
      my_storage_usage: {
        Args: { detail?: boolean }
        Returns: Json
      }
      check_access_code: {
        Args: { code: string }
        Returns: boolean
      }
      redeem_access_code: {
        Args: { code: string }
        Returns: boolean
      }
      empty_my_trash: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      /** 캐릭터 시트 새로 만들기 잠금 (0008) — { locked, admin } */
      my_sheet_policy: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicTables = Database['public']['Tables']
export type Tables<T extends keyof PublicTables> = PublicTables[T]['Row']
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]['Insert']
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]['Update']
