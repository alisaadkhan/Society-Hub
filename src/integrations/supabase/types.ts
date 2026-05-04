export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          scopes: string[]
          society_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          scopes?: string[]
          society_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          scopes?: string[]
          society_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          category: string | null
          created_at: string
          id: string
          ip_address: string | null
          latitude: number | null
          location_city: string | null
          location_country: string | null
          longitude: number | null
          metadata: Json | null
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          category?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          latitude?: number | null
          location_city?: string | null
          location_country?: string | null
          longitude?: number | null
          metadata?: Json | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          category?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          latitude?: number | null
          location_city?: string | null
          location_country?: string | null
          longitude?: number | null
          metadata?: Json | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      budget_comments: {
        Row: {
          budget_id: string
          comment: string
          created_at: string
          id: string
          line_item_id: string | null
          type: Database["public"]["Enums"]["budget_comment_type"]
          user_id: string
        }
        Insert: {
          budget_id: string
          comment: string
          created_at?: string
          id?: string
          line_item_id?: string | null
          type?: Database["public"]["Enums"]["budget_comment_type"]
          user_id: string
        }
        Update: {
          budget_id?: string
          comment?: string
          created_at?: string
          id?: string
          line_item_id?: string | null
          type?: Database["public"]["Enums"]["budget_comment_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_comments_budget_id_fkey"
            columns: ["budget_id"]
            isOneToOne: false
            referencedRelation: "budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_comments_line_item_id_fkey"
            columns: ["line_item_id"]
            isOneToOne: false
            referencedRelation: "budget_line_items"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_line_items: {
        Row: {
          amount: number
          budget_id: string
          category: string | null
          created_at: string
          description: string
          id: string
          resolved: boolean
          updated_at: string
        }
        Insert: {
          amount?: number
          budget_id: string
          category?: string | null
          created_at?: string
          description: string
          id?: string
          resolved?: boolean
          updated_at?: string
        }
        Update: {
          amount?: number
          budget_id?: string
          category?: string | null
          created_at?: string
          description?: string
          id?: string
          resolved?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_line_items_budget_id_fkey"
            columns: ["budget_id"]
            isOneToOne: false
            referencedRelation: "budgets"
            referencedColumns: ["id"]
          },
        ]
      }
      budgets: {
        Row: {
          admin_remarks: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          society_id: string
          status: Database["public"]["Enums"]["budget_status"]
          total_amount: number
          updated_at: string
          version: number
        }
        Insert: {
          admin_remarks?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          society_id: string
          status?: Database["public"]["Enums"]["budget_status"]
          total_amount?: number
          updated_at?: string
          version?: number
        }
        Update: {
          admin_remarks?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          society_id?: string
          status?: Database["public"]["Enums"]["budget_status"]
          total_amount?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "budgets_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      content_posts: {
        Row: {
          caption: string
          created_at: string
          created_by: string | null
          event_id: string | null
          external_post_id: string | null
          id: string
          image_url: string | null
          last_error: string | null
          published_at: string | null
          scheduled_for: string
          society_id: string
          status: Database["public"]["Enums"]["content_post_status"]
          target: Database["public"]["Enums"]["publish_target"]
          title: string
          updated_at: string
        }
        Insert: {
          caption?: string
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          external_post_id?: string | null
          id?: string
          image_url?: string | null
          last_error?: string | null
          published_at?: string | null
          scheduled_for: string
          society_id: string
          status?: Database["public"]["Enums"]["content_post_status"]
          target?: Database["public"]["Enums"]["publish_target"]
          title: string
          updated_at?: string
        }
        Update: {
          caption?: string
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          external_post_id?: string | null
          id?: string
          image_url?: string | null
          last_error?: string | null
          published_at?: string | null
          scheduled_for?: string
          society_id?: string
          status?: Database["public"]["Enums"]["content_post_status"]
          target?: Database["public"]["Enums"]["publish_target"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_posts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_posts_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_posts_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      event_attendance: {
        Row: {
          event_id: string
          id: string
          scanned_at: string
          user_id: string
        }
        Insert: {
          event_id: string
          id?: string
          scanned_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          id?: string
          scanned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendance_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_feedback: {
        Row: {
          comment: string | null
          created_at: string
          event_id: string
          id: string
          rating: number
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          event_id: string
          id?: string
          rating: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          event_id?: string
          id?: string
          rating?: number
          user_id?: string
        }
        Relationships: []
      }
      event_rsvps: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: Database["public"]["Enums"]["rsvp_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: Database["public"]["Enums"]["rsvp_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: Database["public"]["Enums"]["rsvp_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          allow_waitlist: boolean
          attendance_count: number
          budget_allocated: number
          capacity: number | null
          created_at: string
          created_by: string | null
          description: string | null
          event_date: string
          id: string
          location: string | null
          name: string
          poster_url: string | null
          qr_token: string
          society_id: string
          status: Database["public"]["Enums"]["event_status"]
          updated_at: string
        }
        Insert: {
          allow_waitlist?: boolean
          attendance_count?: number
          budget_allocated?: number
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_date: string
          id?: string
          location?: string | null
          name: string
          poster_url?: string | null
          qr_token?: string
          society_id: string
          status?: Database["public"]["Enums"]["event_status"]
          updated_at?: string
        }
        Update: {
          allow_waitlist?: boolean
          attendance_count?: number
          budget_allocated?: number
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_date?: string
          id?: string
          location?: string | null
          name?: string
          poster_url?: string | null
          qr_token?: string
          society_id?: string
          status?: Database["public"]["Enums"]["event_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      join_requests: {
        Row: {
          created_at: string
          desired_role: Database["public"]["Enums"]["app_role"]
          id: string
          processed_at: string | null
          processed_by_id: string | null
          society_id: string
          status: Database["public"]["Enums"]["join_request_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          desired_role?: Database["public"]["Enums"]["app_role"]
          id?: string
          processed_at?: string | null
          processed_by_id?: string | null
          society_id: string
          status?: Database["public"]["Enums"]["join_request_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          desired_role?: Database["public"]["Enums"]["app_role"]
          id?: string
          processed_at?: string | null
          processed_by_id?: string | null
          society_id?: string
          status?: Database["public"]["Enums"]["join_request_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "join_requests_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "join_requests_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          budget_alerts: boolean
          created_at: string
          event_alerts: boolean
          role_alerts: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          budget_alerts?: boolean
          created_at?: string
          event_alerts?: boolean
          role_alerts?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          budget_alerts?: boolean
          created_at?: string
          event_alerts?: boolean
          role_alerts?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          category: string
          created_at: string
          deep_link_path: string | null
          delivered_at: string | null
          delivery_attempts: number
          id: string
          idempotency_key: string | null
          last_attempt_error: string | null
          link: string | null
          read_at: string | null
          scheduled_for: string | null
          society_id: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          category?: string
          created_at?: string
          deep_link_path?: string | null
          delivered_at?: string | null
          delivery_attempts?: number
          id?: string
          idempotency_key?: string | null
          last_attempt_error?: string | null
          link?: string | null
          read_at?: string | null
          scheduled_for?: string | null
          society_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          category?: string
          created_at?: string
          deep_link_path?: string | null
          delivered_at?: string | null
          delivery_attempts?: number
          id?: string
          idempotency_key?: string | null
          last_attempt_error?: string | null
          link?: string | null
          read_at?: string | null
          scheduled_for?: string | null
          society_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          name: string | null
          society_id: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          name?: string | null
          society_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string | null
          society_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      publish_logs: {
        Row: {
          attempt_at: string
          content_post_id: string
          error: string | null
          http_status: number | null
          id: string
          response: Json | null
          society_id: string
          success: boolean
        }
        Insert: {
          attempt_at?: string
          content_post_id: string
          error?: string | null
          http_status?: number | null
          id?: string
          response?: Json | null
          society_id: string
          success: boolean
        }
        Update: {
          attempt_at?: string
          content_post_id?: string
          error?: string | null
          http_status?: number | null
          id?: string
          response?: Json | null
          society_id?: string
          success?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "publish_logs_content_post_id_fkey"
            columns: ["content_post_id"]
            isOneToOne: false
            referencedRelation: "content_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket_key: string
          count: number
          created_at: string
          id: number
          window_started_at: string
        }
        Insert: {
          bucket_key: string
          count?: number
          created_at?: string
          id?: number
          window_started_at?: string
        }
        Update: {
          bucket_key?: string
          count?: number
          created_at?: string
          id?: number
          window_started_at?: string
        }
        Relationships: []
      }
      social_account_secrets: {
        Row: {
          access_token: string
          social_account_id: string
          updated_at: string
        }
        Insert: {
          access_token: string
          social_account_id: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          social_account_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_account_secrets_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: true
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          account_username: string | null
          connected_by: string | null
          created_at: string
          fb_page_id: string | null
          id: string
          ig_business_account_id: string | null
          platform: Database["public"]["Enums"]["publish_target"]
          society_id: string
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          account_username?: string | null
          connected_by?: string | null
          created_at?: string
          fb_page_id?: string | null
          id?: string
          ig_business_account_id?: string | null
          platform?: Database["public"]["Enums"]["publish_target"]
          society_id: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          account_username?: string | null
          connected_by?: string | null
          created_at?: string
          fb_page_id?: string | null
          id?: string
          ig_business_account_id?: string | null
          platform?: Database["public"]["Enums"]["publish_target"]
          society_id?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_accounts_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_accounts_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      societies: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          president_id: string | null
          status: Database["public"]["Enums"]["society_status"]
          university_id: string
          updated_at: string
          vp_id: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          president_id?: string | null
          status?: Database["public"]["Enums"]["society_status"]
          university_id: string
          updated_at?: string
          vp_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          president_id?: string | null
          status?: Database["public"]["Enums"]["society_status"]
          university_id?: string
          updated_at?: string
          vp_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "societies_university_id_fkey"
            columns: ["university_id"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["id"]
          },
        ]
      }
      society_assets: {
        Row: {
          created_at: string
          id: string
          kind: string
          mime_type: string | null
          name: string
          scan_checked_at: string | null
          scan_status: string
          size_bytes: number | null
          society_id: string
          storage_path: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          mime_type?: string | null
          name: string
          scan_checked_at?: string | null
          scan_status?: string
          size_bytes?: number | null
          society_id: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          mime_type?: string | null
          name?: string
          scan_checked_at?: string | null
          scan_status?: string
          size_bytes?: number | null
          society_id?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          event_id: string | null
          id: string
          priority: Database["public"]["Enums"]["task_priority"]
          society_id: string
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          event_id?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          society_id: string
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          event_id?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          society_id?: string
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      thread_messages: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          thread_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          thread_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          thread_id?: string
        }
        Relationships: []
      }
      threads: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          society_id: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          society_id: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          society_id?: string
          title?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          description: string
          fiscal_year: string
          id: string
          occurred_at: string
          receipt_url: string | null
          society_id: string
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          description: string
          fiscal_year: string
          id?: string
          occurred_at?: string
          receipt_url?: string | null
          society_id: string
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string
          fiscal_year?: string
          id?: string
          occurred_at?: string
          receipt_url?: string | null
          society_id?: string
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      universities: {
        Row: {
          created_at: string
          domain: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          domain?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          domain?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          society_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          society_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          society_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
    }
    Views: {
      attendance_geo: {
        Row: {
          country: string | null
          hits: number | null
          last_seen: string | null
        }
        Relationships: []
      }
      attendance_geo_cities: {
        Row: {
          city: string | null
          country: string | null
          hits: number | null
          last_seen: string | null
          lat: number | null
          lng: number | null
        }
        Relationships: []
      }
      reputation_scores: {
        Row: {
          attendance_count: number | null
          budgets_approved: number | null
          events_organized: number | null
          name: string | null
          score: number | null
          society_id: string | null
          tasks_done: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "societies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_society_id_fkey"
            columns: ["society_id"]
            isOneToOne: false
            referencedRelation: "society_benchmarks"
            referencedColumns: ["society_id"]
          },
        ]
      }
      society_benchmarks: {
        Row: {
          approved_budget: number | null
          display_name: string | null
          events_approved: number | null
          is_self: boolean | null
          member_count: number | null
          society_id: string | null
          total_attendance: number | null
          university_id: string | null
        }
        Insert: {
          approved_budget?: never
          display_name?: never
          events_approved?: never
          is_self?: never
          member_count?: never
          society_id?: string | null
          total_attendance?: never
          university_id?: string | null
        }
        Update: {
          approved_budget?: never
          display_name?: never
          events_approved?: never
          is_self?: never
          member_count?: never
          society_id?: string | null
          total_attendance?: never
          university_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "societies_university_id_fkey"
            columns: ["university_id"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_user_society: { Args: { _user_id: string }; Returns: string }
      has_role:
        | {
            Args: {
              _role: Database["public"]["Enums"]["app_role"]
              _user_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              _role: Database["public"]["Enums"]["app_role"]
              _society_id: string
              _user_id: string
            }
            Returns: boolean
          }
      increment_attendance: { Args: { _event_id: string }; Returns: undefined }
    }
    Enums: {
      app_role:
        | "SUPER_ADMIN"
        | "PRESIDENT"
        | "VP"
        | "SECRETARY"
        | "ACCOUNTANT"
        | "EVENT_MANAGER"
        | "MEDIA_HEAD"
        | "MEMBER"
        | "INTERN"
      budget_comment_type: "SUGGESTION" | "REPLY"
      budget_status:
        | "DRAFT"
        | "EXECUTIVE_REVIEW"
        | "PENDING_ADMIN"
        | "APPROVED"
        | "REJECTED"
      content_post_status:
        | "DRAFT"
        | "SCHEDULED"
        | "PUBLISHING"
        | "PUBLISHED"
        | "FAILED"
        | "CANCELLED"
      event_status:
        | "DRAFT"
        | "PROPOSED"
        | "APPROVED"
        | "COMPLETED"
        | "CANCELLED"
      join_request_status: "PENDING" | "APPROVED" | "REJECTED"
      publish_target: "INSTAGRAM"
      rsvp_status: "GOING" | "WAITLIST" | "CANCELLED"
      society_status: "PENDING_APPROVAL" | "ACTIVE" | "SUSPENDED"
      task_priority: "LOW" | "MEDIUM" | "HIGH"
      task_status: "TODO" | "IN_PROGRESS" | "DONE"
      transaction_type: "DEBIT" | "CREDIT"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "SUPER_ADMIN",
        "PRESIDENT",
        "VP",
        "SECRETARY",
        "ACCOUNTANT",
        "EVENT_MANAGER",
        "MEDIA_HEAD",
        "MEMBER",
        "INTERN",
      ],
      budget_comment_type: ["SUGGESTION", "REPLY"],
      budget_status: [
        "DRAFT",
        "EXECUTIVE_REVIEW",
        "PENDING_ADMIN",
        "APPROVED",
        "REJECTED",
      ],
      content_post_status: [
        "DRAFT",
        "SCHEDULED",
        "PUBLISHING",
        "PUBLISHED",
        "FAILED",
        "CANCELLED",
      ],
      event_status: ["DRAFT", "PROPOSED", "APPROVED", "COMPLETED", "CANCELLED"],
      join_request_status: ["PENDING", "APPROVED", "REJECTED"],
      publish_target: ["INSTAGRAM"],
      rsvp_status: ["GOING", "WAITLIST", "CANCELLED"],
      society_status: ["PENDING_APPROVAL", "ACTIVE", "SUSPENDED"],
      task_priority: ["LOW", "MEDIUM", "HIGH"],
      task_status: ["TODO", "IN_PROGRESS", "DONE"],
      transaction_type: ["DEBIT", "CREDIT"],
    },
  },
} as const
