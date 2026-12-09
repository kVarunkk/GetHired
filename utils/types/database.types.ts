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
    PostgrestVersion: "12.2.3"
  }
  pgmq_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      archive: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      delete: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      pop: {
        Args: { queue_name: string }
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "message_record"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      read: {
        Args: { n: number; queue_name: string; sleep_seconds: number }
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "message_record"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      send: {
        Args: { message: Json; queue_name: string; sleep_seconds?: number }
        Returns: number[]
      }
      send_batch: {
        Args: { messages: Json[]; queue_name: string; sleep_seconds?: number }
        Returns: number[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      agent_feedback: {
        Row: {
          agent_role: string
          comment: string | null
          context: Json
          created_at: string
          dismissed: boolean
          id: string
          kind: string
          message_id: string
          rating: number | null
          reasons: string[]
          session_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_role: string
          comment?: string | null
          context?: Json
          created_at?: string
          dismissed?: boolean
          id?: string
          kind: string
          message_id: string
          rating?: number | null
          reasons?: string[]
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_role?: string
          comment?: string | null
          context?: Json
          created_at?: string
          dismissed?: boolean
          id?: string
          kind?: string
          message_id?: string
          rating?: number | null
          reasons?: string[]
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_feedback_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_memories: {
        Row: {
          category: string
          content: string
          created_at: string
          id: string
          source_session_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          category: string
          content: string
          created_at?: string
          id?: string
          source_session_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          id?: string
          source_session_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_memories_source_session_id_fkey"
            columns: ["source_session_id"]
            isOneToOne: false
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_messages: {
        Row: {
          created_at: string
          id: string
          metadata: Json | null
          parts: Json
          role: string
          seq: number
          session_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id: string
          metadata?: Json | null
          parts: Json
          role: string
          seq?: never
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          metadata?: Json | null
          parts?: Json
          role?: string
          seq?: never
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "agent_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      applicant_contacts: {
        Row: {
          phone: string
          phone_country: string | null
          phone_verified_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          phone: string
          phone_country?: string | null
          phone_verified_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          phone?: string
          phone_country?: string | null
          phone_verified_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      applicant_onboarding: {
        Row: {
          bonus_eligible: boolean
          bonus_granted_at: string | null
          completed_at: string | null
          completed_surface: string | null
          created_at: string
          draft: Json
          free_parses_used: number
          last_reminder_at: string | null
          reminders_sent: number
          resume_id: string | null
          suggested: string[]
          updated_at: string
          user_id: string
        }
        Insert: {
          bonus_eligible?: boolean
          bonus_granted_at?: string | null
          completed_at?: string | null
          completed_surface?: string | null
          created_at?: string
          draft?: Json
          free_parses_used?: number
          last_reminder_at?: string | null
          reminders_sent?: number
          resume_id?: string | null
          suggested?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          bonus_eligible?: boolean
          bonus_granted_at?: string | null
          completed_at?: string | null
          completed_surface?: string | null
          created_at?: string
          draft?: Json
          free_parses_used?: number
          last_reminder_at?: string | null
          reminders_sent?: number
          resume_id?: string | null
          suggested?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "applicant_onboarding_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_sessions: {
        Row: {
          created_at: string
          feedback_requested_at: string | null
          id: string
          role: string
          summary: string | null
          summary_upto_message_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          feedback_requested_at?: string | null
          id?: string
          role?: string
          summary?: string | null
          summary_upto_message_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          feedback_requested_at?: string | null
          id?: string
          role?: string
          summary?: string | null
          summary_upto_message_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      all_jobs: {
        Row: {
          country_codes: string[] | null
          ai_summary: string | null
          company_name: string | null
          company_url: string | null
          created_at: string
          description: string | null
          embedding_new: string | null
          embedding_updated_at: string | null
          equity_max: number | null
          equity_min: number | null
          equity_range: string | null
          experience: string | null
          experience_max: number | null
          experience_min: number
          id: string
          is_platform_job: boolean
          job_name: string | null
          job_name_search: string | null
          job_type: Database["public"]["Enums"]["job_type_enum"]
          listed: boolean
          job_url: string | null
          locations: string[]
          normalized_locations: string[] | null
          platform: string | null
          salary_currency: string | null
          salary_max: number | null
          salary_min: number | null
          salary_range: string | null
          status: Database["public"]["Enums"]["job_posting_status"]
          updated_at: string | null
          visa_requirement: string | null
        }
        Insert: {
          country_codes?: string[] | null
          ai_summary?: string | null
          company_name?: string | null
          company_url?: string | null
          created_at?: string
          description?: string | null
          embedding_new?: string | null
          embedding_updated_at?: string | null
          equity_max?: number | null
          equity_min?: number | null
          equity_range?: string | null
          experience?: string | null
          experience_max?: number | null
          experience_min?: number
          id?: string
          is_platform_job?: boolean
          job_name?: string | null
          job_name_search?: string | null
          job_type?: Database["public"]["Enums"]["job_type_enum"]
          listed?: boolean
          job_url?: string | null
          locations?: string[]
          normalized_locations?: string[] | null
          platform?: string | null
          salary_currency?: string | null
          salary_max?: number | null
          salary_min?: number | null
          salary_range?: string | null
          status?: Database["public"]["Enums"]["job_posting_status"]
          updated_at?: string | null
          visa_requirement?: string | null
        }
        Update: {
          country_codes?: string[] | null
          ai_summary?: string | null
          company_name?: string | null
          company_url?: string | null
          created_at?: string
          description?: string | null
          embedding_new?: string | null
          embedding_updated_at?: string | null
          equity_max?: number | null
          equity_min?: number | null
          equity_range?: string | null
          experience?: string | null
          experience_max?: number | null
          experience_min?: number
          id?: string
          is_platform_job?: boolean
          job_name?: string | null
          job_name_search?: string | null
          job_type?: Database["public"]["Enums"]["job_type_enum"]
          listed?: boolean
          job_url?: string | null
          locations?: string[]
          normalized_locations?: string[] | null
          platform?: string | null
          salary_currency?: string | null
          salary_max?: number | null
          salary_min?: number | null
          salary_range?: string | null
          status?: Database["public"]["Enums"]["job_posting_status"]
          updated_at?: string | null
          visa_requirement?: string | null
        }
        Relationships: []
      }
      applicant_application_notes: {
        Row: {
          application_id: string
          next_follow_up_at: string | null
          notes: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          application_id: string
          next_follow_up_at?: string | null
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          application_id?: string
          next_follow_up_at?: string | null
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "applicant_application_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_attachments: {
        Row: {
          application_id: string
          created_at: string
          first_viewed_at: string | null
          id: string
          interview_session_id: string | null
          kind: string
          resume_review_id: string | null
        }
        Insert: {
          application_id: string
          created_at?: string
          first_viewed_at?: string | null
          id?: string
          interview_session_id?: string | null
          kind: string
          resume_review_id?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string
          first_viewed_at?: string | null
          id?: string
          interview_session_id?: string | null
          kind?: string
          resume_review_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_attachments_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_attachments_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_attachments_interview_session_id_fkey"
            columns: ["interview_session_id"]
            isOneToOne: false
            referencedRelation: "interview_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_attachments_resume_review_id_fkey"
            columns: ["resume_review_id"]
            isOneToOne: false
            referencedRelation: "resume_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      application_events: {
        Row: {
          actor_name: string | null
          actor_user_id: string | null
          application_id: string | null
          candidate_user_id: string | null
          company_id: string
          created_at: string
          id: string
          payload: Json
          type: string
        }
        Insert: {
          actor_name?: string | null
          actor_user_id?: string | null
          application_id?: string | null
          candidate_user_id?: string | null
          company_id: string
          created_at?: string
          id?: string
          payload?: Json
          type: string
        }
        Update: {
          actor_name?: string | null
          actor_user_id?: string | null
          application_id?: string | null
          candidate_user_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          payload?: Json
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      application_interviews: {
        Row: {
          applicant_dismissed_at: string | null
          accommodation_request: string | null
          applicant_user_id: string | null
          application_id: string
          attempt_granted: boolean
          attempts_used: number
          company_candidate_id: string | null
          company_reviewed_at: string | null
          company_reviewed_by: string | null
          company_id: string
          completed_at: string | null
          config_snapshot: Json
          consent_version: string | null
          consented_at: string | null
          created_at: string
          credits_charged: boolean
          credits_cost: number
          deadline_at: string
          deadline_extensions: number
          id: string
          interview_id: string | null
          invited_by: string | null
          invited_via: string
          job_post_id: string
          max_attempts: number
          paused_at: string | null
          reminder_sent_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          applicant_dismissed_at?: string | null
          accommodation_request?: string | null
          applicant_user_id?: string | null
          application_id: string
          attempt_granted?: boolean
          attempts_used?: number
          company_candidate_id?: string | null
          company_reviewed_at?: string | null
          company_reviewed_by?: string | null
          company_id: string
          completed_at?: string | null
          config_snapshot: Json
          consent_version?: string | null
          consented_at?: string | null
          created_at?: string
          credits_charged?: boolean
          credits_cost: number
          deadline_at: string
          deadline_extensions?: number
          id?: string
          interview_id?: string | null
          invited_by?: string | null
          invited_via: string
          job_post_id: string
          max_attempts?: number
          paused_at?: string | null
          reminder_sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          applicant_dismissed_at?: string | null
          accommodation_request?: string | null
          applicant_user_id?: string | null
          application_id?: string
          attempt_granted?: boolean
          attempts_used?: number
          company_candidate_id?: string | null
          company_reviewed_at?: string | null
          company_reviewed_by?: string | null
          company_id?: string
          completed_at?: string | null
          config_snapshot?: Json
          consent_version?: string | null
          consented_at?: string | null
          created_at?: string
          credits_charged?: boolean
          credits_cost?: number
          deadline_at?: string
          deadline_extensions?: number
          id?: string
          interview_id?: string | null
          invited_by?: string | null
          invited_via?: string
          job_post_id?: string
          max_attempts?: number
          paused_at?: string | null
          reminder_sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_interviews_company_candidate_id_fkey"
            columns: ["company_candidate_id"]
            isOneToOne: false
            referencedRelation: "company_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_interviews_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_interviews_interview_id_fkey"
            columns: ["interview_id"]
            isOneToOne: true
            referencedRelation: "interviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_interviews_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      application_knockouts: {
        Row: {
          action_taken: string
          application_id: string
          application_knockout_state: string | null
          company_id: string
          created_at: string
          failed: boolean
          job_post_id: string
          reasons: Json
          reject_email_cancelled_at: string | null
          reject_email_due_at: string | null
          reject_email_sent_at: string | null
        }
        Insert: {
          action_taken: string
          application_id: string
          application_knockout_state?: never
          company_id: string
          created_at?: string
          failed: boolean
          job_post_id: string
          reasons?: Json
          reject_email_cancelled_at?: string | null
          reject_email_due_at?: string | null
          reject_email_sent_at?: string | null
        }
        Update: {
          action_taken?: string
          application_id?: string
          application_knockout_state?: never
          company_id?: string
          created_at?: string
          failed?: boolean
          job_post_id?: string
          reasons?: Json
          reject_email_cancelled_at?: string | null
          reject_email_due_at?: string | null
          reject_email_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_knockouts_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_knockouts_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_knockouts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_knockouts_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      application_screenings: {
        Row: {
          application_id: string
          attempts: number
          claimed_at: string | null
          company_id: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          fit_score: number | null
          id: string
          job_post_id: string
          job_snapshot_hash: string | null
          model: string | null
          previous_result: Json | null
          recommendation:
            | Database["public"]["Enums"]["screening_recommendation"]
            | null
          requested_by: string | null
          result: Json | null
          status: string
          updated_at: string
        }
        Insert: {
          application_id: string
          attempts?: number
          claimed_at?: string | null
          company_id: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          fit_score?: number | null
          id?: string
          job_post_id: string
          job_snapshot_hash?: string | null
          model?: string | null
          previous_result?: Json | null
          recommendation?:
            | Database["public"]["Enums"]["screening_recommendation"]
            | null
          requested_by?: string | null
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          attempts?: number
          claimed_at?: string | null
          company_id?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          fit_score?: number | null
          id?: string
          job_post_id?: string
          job_snapshot_hash?: string | null
          model?: string | null
          previous_result?: Json | null
          recommendation?:
            | Database["public"]["Enums"]["screening_recommendation"]
            | null
          requested_by?: string | null
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_screenings_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_screenings_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_screenings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_screenings_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          all_jobs_id: string | null
          answers: string[]
          answers_v2: Json | null
          applicant_user_id: string | null
          company_candidate_id: string | null
          created_at: string
          external_application_id: string | null
          form_snapshot: Json | null
          id: string
          import_batch_id: string | null
          job_post_id: string | null
          merged_into_application_id: string | null
          resume_contact_snapshot: Json | null
          resume_id: string | null
          resume_path: string | null
          resume_snapshot: Json | null
          resume_url: string | null
          source: string
          source_detail: string | null
          stage_entered_at: string
          stage_id: string | null
          status: Database["public"]["Enums"]["application_status"]
          updated_at: string
        }
        Insert: {
          all_jobs_id?: string | null
          answers?: string[]
          answers_v2?: Json | null
          applicant_user_id?: string | null
          company_candidate_id?: string | null
          created_at?: string
          external_application_id?: string | null
          form_snapshot?: Json | null
          id?: string
          import_batch_id?: string | null
          job_post_id?: string | null
          merged_into_application_id?: string | null
          resume_contact_snapshot?: Json | null
          resume_id?: string | null
          resume_path?: string | null
          resume_snapshot?: Json | null
          resume_url?: string | null
          source?: string
          source_detail?: string | null
          stage_entered_at?: string
          stage_id?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
        }
        Update: {
          all_jobs_id?: string | null
          answers?: string[]
          answers_v2?: Json | null
          applicant_user_id?: string | null
          company_candidate_id?: string | null
          created_at?: string
          external_application_id?: string | null
          form_snapshot?: Json | null
          id?: string
          import_batch_id?: string | null
          job_post_id?: string | null
          merged_into_application_id?: string | null
          resume_contact_snapshot?: Json | null
          resume_id?: string | null
          resume_path?: string | null
          resume_snapshot?: Json | null
          resume_url?: string | null
          source?: string
          source_detail?: string | null
          stage_entered_at?: string
          stage_id?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_all_jobs_id_fkey"
            columns: ["all_jobs_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "applications_company_candidate_id_fkey"
            columns: ["company_candidate_id"]
            isOneToOne: false
            referencedRelation: "company_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "candidate_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_merged_into_application_id_fkey"
            columns: ["merged_into_application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_merged_into_application_id_fkey"
            columns: ["merged_into_application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_webhook_events: {
        Row: {
          error: string | null
          event_type: string
          payload: Json
          processed_at: string | null
          received_at: string
          webhook_id: string
        }
        Insert: {
          error?: string | null
          event_type: string
          payload: Json
          processed_at?: string | null
          received_at?: string
          webhook_id: string
        }
        Update: {
          error?: string | null
          event_type?: string
          payload?: Json
          processed_at?: string | null
          received_at?: string
          webhook_id?: string
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          created_at: string
          filters: Json
          filters_key: string | null
          frequency: string
          id: string
          is_alert_on: boolean
          last_checked_at: string | null
          last_sent_at: string | null
          name: string
          source: string | null
          updated_at: string | null
          url: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          filters?: Json
          filters_key?: string | null
          frequency?: string
          id?: string
          is_alert_on?: boolean
          last_checked_at?: string | null
          last_sent_at?: string | null
          name: string
          source?: string | null
          updated_at?: string | null
          url?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          filters?: Json
          filters_key?: string | null
          frequency?: string
          id?: string
          is_alert_on?: boolean
          last_checked_at?: string | null
          last_sent_at?: string | null
          name?: string
          source?: string | null
          updated_at?: string | null
          url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      calendar_connections: {
        Row: {
          account_email: string
          company_id: string
          connected_at: string
          id: string
          last_error: string | null
          provider: string
          reconnect_emailed_at: string | null
          scopes: string[]
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_email: string
          company_id: string
          connected_at?: string
          id?: string
          last_error?: string | null
          provider?: string
          reconnect_emailed_at?: string | null
          scopes?: string[]
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_email?: string
          company_id?: string
          connected_at?: string
          id?: string
          last_error?: string | null
          provider?: string
          reconnect_emailed_at?: string | null
          scopes?: string[]
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_pending_revocations: {
        Row: {
          attempts: number
          connection_id: string
          created_at: string
          key_version: number
          provider: string
          refresh_token_enc: string
          user_id: string
        }
        Insert: {
          attempts?: number
          connection_id: string
          created_at?: string
          key_version: number
          provider: string
          refresh_token_enc: string
          user_id: string
        }
        Update: {
          attempts?: number
          connection_id?: string
          created_at?: string
          key_version?: number
          provider?: string
          refresh_token_enc?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_tokens: {
        Row: {
          access_token_enc: string | null
          access_token_expires_at: string | null
          connection_id: string
          key_version: number
          refresh_token_enc: string
          refreshed_at: string
        }
        Insert: {
          access_token_enc?: string | null
          access_token_expires_at?: string | null
          connection_id: string
          key_version: number
          refresh_token_enc: string
          refreshed_at?: string
        }
        Update: {
          access_token_enc?: string | null
          access_token_expires_at?: string | null
          connection_id?: string
          key_version?: number
          refresh_token_enc?: string
          refreshed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_tokens_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "calendar_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_company_blocks: {
        Row: {
          candidate_user_id: string
          company_id: string
          created_at: string
        }
        Insert: {
          candidate_user_id: string
          company_id: string
          created_at?: string
        }
        Update: {
          candidate_user_id?: string
          company_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_company_blocks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_import_batches: {
        Row: {
          auto_invite: boolean
          company_id: string
          confirmed_at: string | null
          counts: Json
          created_at: string
          created_by: string | null
          duplicate_action: string
          expires_at: string
          file_name: string | null
          id: string
          job_post_id: string | null
          kind: string
          lawful_basis_attested_at: string | null
          lawful_basis_attested_by: string | null
          lawful_basis_note: string | null
          opened_from: string
          stage_id: string | null
          stage_map: Json | null
          status: string
          talent_list_id: string | null
        }
        Insert: {
          auto_invite?: boolean
          company_id: string
          confirmed_at?: string | null
          counts?: Json
          created_at?: string
          created_by?: string | null
          duplicate_action?: string
          expires_at?: string
          file_name?: string | null
          id?: string
          job_post_id?: string | null
          kind: string
          lawful_basis_attested_at?: string | null
          lawful_basis_attested_by?: string | null
          lawful_basis_note?: string | null
          opened_from?: string
          stage_id?: string | null
          stage_map?: Json | null
          status?: string
          talent_list_id?: string | null
        }
        Update: {
          auto_invite?: boolean
          company_id?: string
          confirmed_at?: string | null
          counts?: Json
          created_at?: string
          created_by?: string | null
          duplicate_action?: string
          expires_at?: string
          file_name?: string | null
          id?: string
          job_post_id?: string | null
          kind?: string
          lawful_basis_attested_at?: string | null
          lawful_basis_attested_by?: string | null
          lawful_basis_note?: string | null
          opened_from?: string
          stage_id?: string | null
          stage_map?: Json | null
          status?: string
          talent_list_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_import_batches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_import_batches_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_import_batches_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_import_batches_talent_list_id_fkey"
            columns: ["talent_list_id"]
            isOneToOne: false
            referencedRelation: "talent_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_import_mappings: {
        Row: {
          company_id: string
          header_hash: string
          mapping: Json
          updated_at: string
        }
        Insert: {
          company_id: string
          header_hash: string
          mapping: Json
          updated_at?: string
        }
        Update: {
          company_id?: string
          header_hash?: string
          mapping?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_import_mappings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_import_rows: {
        Row: {
          attempts: number
          batch_id: string
          company_id: string
          created_at: string
          duplicate_action: string | null
          duplicate_of: string | null
          edited: Json | null
          error_code: string | null
          extracted: Json | null
          file_name: string
          file_path: string | null
          id: string
          row_number: number | null
          status: string
          updated_at: string
          warnings: Json
        }
        Insert: {
          attempts?: number
          batch_id: string
          company_id: string
          created_at?: string
          duplicate_action?: string | null
          duplicate_of?: string | null
          edited?: Json | null
          error_code?: string | null
          extracted?: Json | null
          file_name: string
          file_path?: string | null
          id?: string
          row_number?: number | null
          status?: string
          updated_at?: string
          warnings?: Json
        }
        Update: {
          attempts?: number
          batch_id?: string
          company_id?: string
          created_at?: string
          duplicate_action?: string | null
          duplicate_of?: string | null
          edited?: Json | null
          error_code?: string | null
          extracted?: Json | null
          file_name?: string
          file_path?: string | null
          id?: string
          row_number?: number | null
          status?: string
          updated_at?: string
          warnings?: Json
        }
        Relationships: [
          {
            foreignKeyName: "candidate_import_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "candidate_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_import_rows_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_import_rows_duplicate_of_fkey"
            columns: ["duplicate_of"]
            isOneToOne: false
            referencedRelation: "company_candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_note_mentions: {
        Row: {
          company_id: string
          created_at: string
          mentioned_user_id: string
          note_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          mentioned_user_id: string
          note_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          mentioned_user_id?: string
          note_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_note_mentions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_note_mentions_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "candidate_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_notes: {
        Row: {
          application_id: string | null
          author_name: string | null
          author_user_id: string
          body: string
          candidate_user_id: string | null
          company_id: string
          created_at: string
          id: string
          rating: Database["public"]["Enums"]["candidate_rating"] | null
          updated_at: string
        }
        Insert: {
          application_id?: string | null
          author_name?: string | null
          author_user_id: string
          body: string
          candidate_user_id?: string | null
          company_id: string
          created_at?: string
          id?: string
          rating?: Database["public"]["Enums"]["candidate_rating"] | null
          updated_at?: string
        }
        Update: {
          application_id?: string | null
          author_name?: string | null
          author_user_id?: string
          body?: string
          candidate_user_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          rating?: Database["public"]["Enums"]["candidate_rating"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_outreach: {
        Row: {
          candidate_contact: string | null
          candidate_note: string | null
          candidate_user_id: string
          company_id: string
          decline_reason: string | null
          expires_at: string
          id: string
          job_post_id: string | null
          message: string
          responded_at: string | null
          sender_name: string | null
          sender_user_id: string | null
          sent_at: string
          source: string
          status: string
          subject: string
        }
        Insert: {
          candidate_contact?: string | null
          candidate_note?: string | null
          candidate_user_id: string
          company_id: string
          decline_reason?: string | null
          expires_at?: string
          id?: string
          job_post_id?: string | null
          message: string
          responded_at?: string | null
          sender_name?: string | null
          sender_user_id?: string | null
          sent_at?: string
          source?: string
          status?: string
          subject: string
        }
        Update: {
          candidate_contact?: string | null
          candidate_note?: string | null
          candidate_user_id?: string
          company_id?: string
          decline_reason?: string | null
          expires_at?: string
          id?: string
          job_post_id?: string | null
          message?: string
          responded_at?: string | null
          sender_name?: string | null
          sender_user_id?: string | null
          sent_at?: string
          source?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_outreach_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_outreach_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_profile_views: {
        Row: {
          candidate_user_id: string
          company_id: string
          viewed_on: string
          views: number
        }
        Insert: {
          candidate_user_id: string
          company_id: string
          viewed_on?: string
          views?: number
        }
        Update: {
          candidate_user_id?: string
          company_id?: string
          viewed_on?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "candidate_profile_views_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_events: {
        Row: {
          channel_key: string
          created_at: string
          id: number
          idempotency_key: string | null
          job_id: string | null
          kind: string
          payload: Json
        }
        Insert: {
          channel_key: string
          created_at?: string
          id?: never
          idempotency_key?: string | null
          job_id?: string | null
          kind: string
          payload?: Json
        }
        Update: {
          channel_key?: string
          created_at?: string
          id?: never
          idempotency_key?: string | null
          job_id?: string | null
          kind?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "channel_events_channel_key_fkey"
            columns: ["channel_key"]
            isOneToOne: false
            referencedRelation: "distribution_channels"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "channel_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      company_audit_log: {
        Row: {
          action: string
          actor_kind: string
          actor_name: string | null
          actor_user_id: string | null
          after: Json | null
          before: Json | null
          company_id: string
          created_at: string
          id: number
          target_id: string | null
          target_label: string | null
          target_type: string
        }
        Insert: {
          action: string
          actor_kind?: string
          actor_name?: string | null
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          company_id: string
          created_at?: string
          id?: never
          target_id?: string | null
          target_label?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_kind?: string
          actor_name?: string | null
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          company_id?: string
          created_at?: string
          id?: never
          target_id?: string | null
          target_label?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_audit_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_billing_audit: {
        Row: {
          action: string
          company_id: string
          created_at: string
          created_by: string | null
          details: Json
          id: string
        }
        Insert: {
          action: string
          company_id: string
          created_at?: string
          created_by?: string | null
          details?: Json
          id?: string
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          details?: Json
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_billing_audit_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_candidate_claims: {
        Row: {
          application_interview_id: string | null
          candidate_id: string
          company_candidate_claim_state: string | null
          company_id: string
          created_at: string
          expires_at: string
          token_hash: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          application_interview_id?: string | null
          candidate_id: string
          company_candidate_claim_state?: never
          company_id: string
          created_at?: string
          expires_at: string
          token_hash: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          application_interview_id?: string | null
          candidate_id?: string
          company_candidate_claim_state?: never
          company_id?: string
          created_at?: string
          expires_at?: string
          token_hash?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_candidate_claims_application_interview_id_fkey"
            columns: ["application_interview_id"]
            isOneToOne: false
            referencedRelation: "application_interviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_candidate_claims_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "company_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_candidate_claims_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_candidates: {
        Row: {
          claimed_at: string | null
          claimed_user_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          current_company: string | null
          current_title: string | null
          email: string | null
          email_opted_out_at: string | null
          embedding: string | null
          embedding_stale: boolean
          embedding_updated_at: string | null
          experience_years: number | null
          full_name: string
          id: string
          links: Json
          location: string | null
          notes: string | null
          phone: string | null
          resume_content: Json | null
          resume_path: string | null
          search_text: string
          skills: string[]
          source_batch_id: string | null
          tags: string[]
          updated_at: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_user_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          current_company?: string | null
          current_title?: string | null
          email?: string | null
          email_opted_out_at?: string | null
          embedding?: string | null
          embedding_stale?: boolean
          embedding_updated_at?: string | null
          experience_years?: number | null
          full_name: string
          id?: string
          links?: Json
          location?: string | null
          notes?: string | null
          phone?: string | null
          resume_content?: Json | null
          resume_path?: string | null
          search_text?: string
          skills?: string[]
          source_batch_id?: string | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_user_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          current_company?: string | null
          current_title?: string | null
          email?: string | null
          email_opted_out_at?: string | null
          embedding?: string | null
          embedding_stale?: boolean
          embedding_updated_at?: string | null
          experience_years?: number | null
          full_name?: string
          id?: string
          links?: Json
          location?: string | null
          notes?: string | null
          phone?: string | null
          resume_content?: Json | null
          resume_path?: string | null
          search_text?: string
          skills?: string[]
          source_batch_id?: string | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_candidates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_candidates_source_batch_id_fkey"
            columns: ["source_batch_id"]
            isOneToOne: false
            referencedRelation: "candidate_import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      company_careers_slug_history: {
        Row: {
          company_id: string
          retired_at: string
          slug: string
        }
        Insert: {
          company_id: string
          retired_at?: string
          slug: string
        }
        Update: {
          company_id?: string
          retired_at?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_careers_slug_history_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_channel_settings: {
        Row: {
          approved_at: string | null
          channel_key: string
          company_id: string
          config_encrypted: string | null
          enabled: boolean
          status: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          channel_key: string
          company_id: string
          config_encrypted?: string | null
          enabled?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          channel_key?: string
          company_id?: string
          config_encrypted?: string | null
          enabled?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_channel_settings_channel_key_fkey"
            columns: ["channel_key"]
            isOneToOne: false
            referencedRelation: "distribution_channels"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "company_channel_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_credit_ledger: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          delta: number
          expires_at: string | null
          id: string
          key: string | null
          note: string | null
          payment_id: string | null
          reason: string
          ref_id: string | null
          ref_type: string | null
          remaining: number | null
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          delta: number
          expires_at?: string | null
          id?: string
          key?: string | null
          note?: string | null
          payment_id?: string | null
          reason: string
          ref_id?: string | null
          ref_type?: string | null
          remaining?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          delta?: number
          expires_at?: string | null
          id?: string
          key?: string | null
          note?: string | null
          payment_id?: string | null
          reason?: string
          ref_id?: string | null
          ref_type?: string | null
          remaining?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_credit_ledger_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_credit_ledger_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      company_email_templates: {
        Row: {
          body_md: string
          company_id: string
          id: string
          is_default: boolean
          name: string
          purpose: string
          subject: string
          updated_at: string
        }
        Insert: {
          body_md: string
          company_id: string
          id?: string
          is_default?: boolean
          name: string
          purpose: string
          subject: string
          updated_at?: string
        }
        Update: {
          body_md?: string
          company_id?: string
          id?: string
          is_default?: boolean
          name?: string
          purpose?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_email_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_entitlement_holds: {
        Row: {
          actor_user_id: string | null
          company_id: string
          created_at: string
          expires_at: string
          id: string
          key: string
          qty: number
          ref_id: string
          ref_type: string
        }
        Insert: {
          actor_user_id?: string | null
          company_id: string
          created_at?: string
          expires_at?: string
          id?: string
          key: string
          qty: number
          ref_id: string
          ref_type: string
        }
        Update: {
          actor_user_id?: string | null
          company_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          key?: string
          qty?: number
          ref_id?: string
          ref_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_entitlement_holds_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_favorites: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_favorites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "company_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      company_info: {
        Row: {
          ai_credits: number
          careers_accent_color: string | null
          careers_cover_url: string | null
          careers_links: Json
          careers_published: boolean
          careers_sections: Json
          careers_slug: string | null
          careers_website_followed: boolean
          company_size: string | null
          created_at: string
          default_role_id: string | null
          description: string | null
          email: string | null
          embedding: string | null
          embedding_new: string | null
          embedding_updated_at: string | null
          filled: boolean
          headquarters: string | null
          id: string
          industry: string | null
          job_approval_required: boolean
          job_posts_created: number
          last_applicant_digest_at: string | null
          logo_url: string | null
          name: string | null
          notify_new_applicants: string
          notify_weekly_matches: boolean
          scheduling_url: string | null
          tag_line: string | null
          tier_id: string
          time_zone: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        Insert: {
          ai_credits?: number
          careers_accent_color?: string | null
          careers_cover_url?: string | null
          careers_links?: Json
          careers_published?: boolean
          careers_sections?: Json
          careers_slug?: string | null
          careers_website_followed?: boolean
          company_size?: string | null
          created_at?: string
          default_role_id?: string | null
          description?: string | null
          email?: string | null
          embedding?: string | null
          embedding_new?: string | null
          embedding_updated_at?: string | null
          filled?: boolean
          headquarters?: string | null
          id?: string
          industry?: string | null
          job_approval_required?: boolean
          job_posts_created?: number
          last_applicant_digest_at?: string | null
          logo_url?: string | null
          name?: string | null
          notify_new_applicants?: string
          notify_weekly_matches?: boolean
          scheduling_url?: string | null
          tag_line?: string | null
          tier_id?: string
          time_zone?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          ai_credits?: number
          careers_accent_color?: string | null
          careers_cover_url?: string | null
          careers_links?: Json
          careers_published?: boolean
          careers_sections?: Json
          careers_slug?: string | null
          careers_website_followed?: boolean
          company_size?: string | null
          created_at?: string
          default_role_id?: string | null
          description?: string | null
          email?: string | null
          embedding?: string | null
          embedding_new?: string | null
          embedding_updated_at?: string | null
          filled?: boolean
          headquarters?: string | null
          id?: string
          industry?: string | null
          job_approval_required?: boolean
          job_posts_created?: number
          last_applicant_digest_at?: string | null
          logo_url?: string | null
          name?: string | null
          notify_new_applicants?: string
          notify_weekly_matches?: boolean
          scheduling_url?: string | null
          tag_line?: string | null
          tier_id?: string
          time_zone?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_info_default_role_id_fkey"
            columns: ["default_role_id"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_info_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "company_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          company_id: string
          company_invite_state: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          revoked_at: string | null
          role_id: string | null
          token_hash: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id: string
          company_invite_state?: never
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          revoked_at?: string | null
          role_id?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id?: string
          company_invite_state?: never
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          revoked_at?: string | null
          role_id?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_invites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_invites_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_job_assignments: {
        Row: {
          assigned_by: string | null
          company_id: string
          created_at: string
          job_post_id: string
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          company_id: string
          created_at?: string
          job_post_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          company_id?: string
          created_at?: string
          job_post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_job_assignments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_job_assignments_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          display_name: string | null
          is_owner: boolean
          last_active_at: string | null
          role_id: string | null
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          display_name?: string | null
          is_owner?: boolean
          last_active_at?: string | null
          role_id?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          display_name?: string | null
          is_owner?: boolean
          last_active_at?: string | null
          role_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_members_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_permissions: {
        Row: {
          key: string
          requires: string[]
          scopable: boolean
        }
        Insert: {
          key: string
          requires?: string[]
          scopable: boolean
        }
        Update: {
          key?: string
          requires?: string[]
          scopable?: boolean
        }
        Relationships: []
      }
      company_pipelines: {
        Row: {
          archived: boolean
          company_id: string
          created_at: string
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          archived?: boolean
          company_id: string
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          archived?: boolean
          company_id?: string
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_pipelines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_question_sets: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          form: Json
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          form: Json
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          form?: Json
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_question_sets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_role_limits: {
        Row: {
          key: string
          monthly_amount: number
          role_id: string
        }
        Insert: {
          key: string
          monthly_amount: number
          role_id: string
        }
        Update: {
          key?: string
          monthly_amount?: number
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_role_limits_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_role_permissions: {
        Row: {
          permission_key: string
          role_id: string
          scope: Database["public"]["Enums"]["permission_scope"]
        }
        Insert: {
          permission_key: string
          role_id: string
          scope?: Database["public"]["Enums"]["permission_scope"]
        }
        Update: {
          permission_key?: string
          role_id?: string
          scope?: Database["public"]["Enums"]["permission_scope"]
        }
        Relationships: [
          {
            foreignKeyName: "company_role_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "company_permissions"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "company_role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_roles: {
        Row: {
          color: string
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          template_key: string | null
          updated_at: string
        }
        Insert: {
          color?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          template_key?: string | null
          updated_at?: string
        }
        Update: {
          color?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          template_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_subscriptions: {
        Row: {
          billing_interval: string | null
          cancel_at_period_end: boolean
          company_id: string
          currency: string | null
          current_period_end: string
          current_period_start: string
          dodo_customer_id: string | null
          dodo_subscription_id: string | null
          grace_until: string | null
          manual_until: string | null
          scheduled_tier_id: string | null
          status: string
          tier_id: string
          updated_at: string
        }
        Insert: {
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          company_id: string
          currency?: string | null
          current_period_end?: string
          current_period_start?: string
          dodo_customer_id?: string | null
          dodo_subscription_id?: string | null
          grace_until?: string | null
          manual_until?: string | null
          scheduled_tier_id?: string | null
          status?: string
          tier_id: string
          updated_at?: string
        }
        Update: {
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          company_id?: string
          currency?: string | null
          current_period_end?: string
          current_period_start?: string
          dodo_customer_id?: string | null
          dodo_subscription_id?: string | null
          grace_until?: string | null
          manual_until?: string | null
          scheduled_tier_id?: string | null
          status?: string
          tier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_subscriptions_scheduled_tier_id_fkey"
            columns: ["scheduled_tier_id"]
            isOneToOne: false
            referencedRelation: "company_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_subscriptions_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "company_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_tiers: {
        Row: {
          created_at: string
          description: string | null
          features: string[]
          id: string
          is_public: boolean
          name: string | null
          price_plan_id: string | null
          prices: Json
          slug: string | null
          sort: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          features?: string[]
          id?: string
          is_public?: boolean
          name?: string | null
          price_plan_id?: string | null
          prices?: Json
          slug?: string | null
          sort?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          features?: string[]
          id?: string
          is_public?: boolean
          name?: string | null
          price_plan_id?: string | null
          prices?: Json
          slug?: string | null
          sort?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_tiers_price_plan_id_fkey"
            columns: ["price_plan_id"]
            isOneToOne: false
            referencedRelation: "price_plan"
            referencedColumns: ["id"]
          },
        ]
      }
      company_usage: {
        Row: {
          company_id: string
          key: string
          notified_100: boolean
          notified_80: boolean
          period_start: string
          used: number
        }
        Insert: {
          company_id: string
          key: string
          notified_100?: boolean
          notified_80?: boolean
          period_start: string
          used?: number
        }
        Update: {
          company_id?: string
          key?: string
          notified_100?: boolean
          notified_80?: boolean
          period_start?: string
          used?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_usage_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      company_usage_events: {
        Row: {
          actor_user_id: string | null
          company_id: string
          created_at: string
          credits_spent: number
          id: string
          key: string
          qty: number
          ref_id: string
          ref_type: string
          source: string
        }
        Insert: {
          actor_user_id?: string | null
          company_id: string
          created_at?: string
          credits_spent?: number
          id?: string
          key: string
          qty: number
          ref_id: string
          ref_type: string
          source: string
        }
        Update: {
          actor_user_id?: string | null
          company_id?: string
          created_at?: string
          credits_spent?: number
          id?: string
          key?: string
          qty?: number
          ref_id?: string
          ref_type?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_usage_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      countries_and_cities: {
        Row: {
          cities: string[] | null
          country: string | null
          created_at: string
          id: string
          iso: string | null
          updated_at: string | null
        }
        Insert: {
          cities?: string[] | null
          country?: string | null
          created_at?: string
          id?: string
          iso?: string | null
          updated_at?: string | null
        }
        Update: {
          cities?: string[] | null
          country?: string | null
          created_at?: string
          id?: string
          iso?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      distribution_channels: {
        Row: {
          enabled: boolean
          key: string
          kind: string
          name: string
          requires_approval: boolean
        }
        Insert: {
          enabled?: boolean
          key: string
          kind: string
          name: string
          requires_approval?: boolean
        }
        Update: {
          enabled?: boolean
          key?: string
          kind?: string
          name?: string
          requires_approval?: boolean
        }
        Relationships: []
      }
      feedbacks: {
        Row: {
          company_user_id: string | null
          content: string | null
          created_at: string
          id: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_user_id?: string | null
          content?: string | null
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_user_id?: string | null
          content?: string | null
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedbacks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "feedbacks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      interview_analyses: {
        Row: {
          claimed_at: string | null
          completed_at: string | null
          created_at: string
          error_code: string | null
          id: string
          interview_session_id: string
          notification_sent_at: string | null
          perspective: string
          result: Json | null
          status: string
          updated_at: string
        }
        Insert: {
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          interview_session_id: string
          notification_sent_at?: string | null
          perspective?: string
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          interview_session_id?: string
          notification_sent_at?: string | null
          perspective?: string
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_analyses_interview_session_id_fkey"
            columns: ["interview_session_id"]
            isOneToOne: false
            referencedRelation: "interview_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_feedback_summaries: {
        Row: {
          application_id: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          scorecard_ids: string[]
          scorecards_updated_at: string | null
          summary: Json
        }
        Insert: {
          application_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          scorecard_ids?: string[]
          scorecards_updated_at?: string | null
          summary?: Json
        }
        Update: {
          application_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          scorecard_ids?: string[]
          scorecards_updated_at?: string | null
          summary?: Json
        }
        Relationships: [
          {
            foreignKeyName: "interview_feedback_summaries_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_feedback_summaries_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_feedback_summaries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_scorecard_edits: {
        Row: {
          edited_at: string
          field: string
          id: string
          new_text: string
          old_text: string
          scorecard_id: string
        }
        Insert: {
          edited_at?: string
          field: string
          id?: string
          new_text: string
          old_text: string
          scorecard_id: string
        }
        Update: {
          edited_at?: string
          field?: string
          id?: string
          new_text?: string
          old_text?: string
          scorecard_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_scorecard_edits_scorecard_id_fkey"
            columns: ["scorecard_id"]
            isOneToOne: false
            referencedRelation: "interview_scorecards"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_scorecards: {
        Row: {
          application_id: string
          author_user_id: string
          company_id: string
          created_at: string
          id: string
          interview_id: string
          locked_at: string | null
          overall: Database["public"]["Enums"]["candidate_rating"] | null
          overall_note: string
          ratings: Json
          status: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          application_id: string
          author_user_id: string
          company_id: string
          created_at?: string
          id?: string
          interview_id: string
          locked_at?: string | null
          overall?: Database["public"]["Enums"]["candidate_rating"] | null
          overall_note?: string
          ratings?: Json
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string
          author_user_id?: string
          company_id?: string
          created_at?: string
          id?: string
          interview_id?: string
          locked_at?: string | null
          overall?: Database["public"]["Enums"]["candidate_rating"] | null
          overall_note?: string
          ratings?: Json
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_scorecards_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_scorecards_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_scorecards_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_scorecards_interview_id_fkey"
            columns: ["interview_id"]
            isOneToOne: false
            referencedRelation: "scheduled_interviews"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_sessions: {
        Row: {
          created_at: string
          duration_seconds: number | null
          end_reason: string | null
          ended_at: string | null
          id: string
          interview_id: string
          started_at: string
          status: string
          transcript_source: string
          turns: Json
          updated_at: string
          voice_session_id: string
        }
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          interview_id: string
          started_at?: string
          status?: string
          transcript_source?: string
          turns?: Json
          updated_at?: string
          voice_session_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          interview_id?: string
          started_at?: string
          status?: string
          transcript_source?: string
          turns?: Json
          updated_at?: string
          voice_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_sessions_interview_id_fkey"
            columns: ["interview_id"]
            isOneToOne: false
            referencedRelation: "interviews"
            referencedColumns: ["id"]
          },
        ]
      }
      interviews: {
        Row: {
          active_session_id: string | null
          active_session_updated_at: string | null
          application_interview_id: string | null
          charged_session_ids: string[]
          created_at: string
          id: string
          job_id: string | null
          kind: string
          name: string | null
          resume_id: string | null
          turns: Json
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          active_session_id?: string | null
          active_session_updated_at?: string | null
          application_interview_id?: string | null
          charged_session_ids?: string[]
          created_at?: string
          id?: string
          job_id?: string | null
          kind?: string
          name?: string | null
          resume_id?: string | null
          turns?: Json
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          active_session_id?: string | null
          active_session_updated_at?: string | null
          application_interview_id?: string | null
          charged_session_ids?: string[]
          created_at?: string
          id?: string
          job_id?: string | null
          kind?: string
          name?: string | null
          resume_id?: string | null
          turns?: Json
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interviews_application_interview_id_fkey"
            columns: ["application_interview_id"]
            isOneToOne: true
            referencedRelation: "application_interviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "interviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      invitations: {
        Row: {
          created_at: string
          id: string
          invited_email: string | null
          isDialogShown: boolean
          referrer_user_id: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          invited_email?: string | null
          isDialogShown?: boolean
          referrer_user_id?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          invited_email?: string | null
          isDialogShown?: boolean
          referrer_user_id?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_referrer_user_id_fkey"
            columns: ["referrer_user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "invitations_referrer_user_id_fkey"
            columns: ["referrer_user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      job_channel_postings: {
        Row: {
          channel_key: string
          external_job_id: string | null
          job_id: string
          last_pushed_at: string | null
          last_seen_at: string | null
          reason: string | null
          status: string
        }
        Insert: {
          channel_key: string
          external_job_id?: string | null
          job_id: string
          last_pushed_at?: string | null
          last_seen_at?: string | null
          reason?: string | null
          status?: string
        }
        Update: {
          channel_key?: string
          external_job_id?: string | null
          job_id?: string
          last_pushed_at?: string | null
          last_seen_at?: string | null
          reason?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_channel_postings_channel_key_fkey"
            columns: ["channel_key"]
            isOneToOne: false
            referencedRelation: "distribution_channels"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "job_channel_postings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_feedback: {
        Row: {
          created_at: string
          id: string
          job_id: string
          updated_at: string
          user_id: string | null
          vote_type: Database["public"]["Enums"]["job_feedback_vote"]
        }
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          updated_at?: string
          user_id?: string | null
          vote_type?: Database["public"]["Enums"]["job_feedback_vote"]
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          updated_at?: string
          user_id?: string | null
          vote_type?: Database["public"]["Enums"]["job_feedback_vote"]
        }
        Relationships: [
          {
            foreignKeyName: "job_feedback_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "job_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      job_interview_competencies: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          plan_item_id: string
          position: number
          questions: string[]
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          plan_item_id: string
          position: number
          questions?: string[]
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          plan_item_id?: string
          position?: number
          questions?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "job_interview_competencies_plan_item_id_fkey"
            columns: ["plan_item_id"]
            isOneToOne: false
            referencedRelation: "job_interview_plan_items"
            referencedColumns: ["id"]
          },
        ]
      }
      job_interview_configs: {
        Row: {
          company_id: string
          competencies: Json
          created_at: string
          deadline_days: number
          duration_minutes: number
          enabled: boolean
          fit_threshold: number | null
          invite_rule: string
          job_post_id: string
          language: string
          questions: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          company_id: string
          competencies?: Json
          created_at?: string
          deadline_days?: number
          duration_minutes?: number
          enabled?: boolean
          fit_threshold?: number | null
          invite_rule?: string
          job_post_id: string
          language?: string
          questions?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          competencies?: Json
          created_at?: string
          deadline_days?: number
          duration_minutes?: number
          enabled?: boolean
          fit_threshold?: number | null
          invite_rule?: string
          job_post_id?: string
          language?: string
          questions?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_interview_configs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_interview_configs_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: true
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_interview_plan_items: {
        Row: {
          company_id: string
          created_at: string
          default_interviewer_ids: string[]
          duration_minutes: number
          id: string
          instructions: string
          job_post_id: string
          name: string
          position: number
          stage_id: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          default_interviewer_ids?: string[]
          duration_minutes?: number
          id?: string
          instructions?: string
          job_post_id: string
          name: string
          position: number
          stage_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          default_interviewer_ids?: string[]
          duration_minutes?: number
          id?: string
          instructions?: string
          job_post_id?: string
          name?: string
          position?: number
          stage_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_interview_plan_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_interview_plan_items_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_interview_plan_items_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      job_post_state_events: {
        Row: {
          actor_user_id: string | null
          company_id: string
          created_at: string
          from_state: Database["public"]["Enums"]["job_post_state"] | null
          id: string
          job_post_id: string
          note: string | null
          reason: Database["public"]["Enums"]["job_close_reason"] | null
          to_state: Database["public"]["Enums"]["job_post_state"]
        }
        Insert: {
          actor_user_id?: string | null
          company_id: string
          created_at?: string
          from_state?: Database["public"]["Enums"]["job_post_state"] | null
          id?: string
          job_post_id: string
          note?: string | null
          reason?: Database["public"]["Enums"]["job_close_reason"] | null
          to_state: Database["public"]["Enums"]["job_post_state"]
        }
        Update: {
          actor_user_id?: string | null
          company_id?: string
          created_at?: string
          from_state?: Database["public"]["Enums"]["job_post_state"] | null
          id?: string
          job_post_id?: string
          note?: string | null
          reason?: Database["public"]["Enums"]["job_close_reason"] | null
          to_state?: Database["public"]["Enums"]["job_post_state"]
        }
        Relationships: [
          {
            foreignKeyName: "job_post_state_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_post_state_events_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_posting_form_rules: {
        Row: {
          company_id: string
          job_post_id: string
          rules: Json
          updated_at: string
        }
        Insert: {
          company_id: string
          job_post_id: string
          rules?: Json
          updated_at?: string
        }
        Update: {
          company_id?: string
          job_post_id?: string
          rules?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_posting_form_rules_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_posting_form_rules_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: true
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          application_form: Json
          archived_at: string | null
          close_reason: Database["public"]["Enums"]["job_close_reason"] | null
          closed_at: string | null
          closes_at: string | null
          closes_reminder_sent_at: string | null
          company_id: string
          created_at: string
          department: string | null
          description: string | null
          embedding: string | null
          embedding_new: string | null
          embedding_updated_at: string | null
          equity_range: string | null
          experience: string | null
          first_opened_at: string | null
          id: string
          job_id: string | null
          job_type: Database["public"]["Enums"]["job_type_enum"]
          last_applicant_notified_at: string | null
          location: string[]
          matched_at: string | null
          matching_error: string | null
          matching_started_at: string | null
          matching_status: Database["public"]["Enums"]["job_posting_matching_status"]
          max_equity: number | null
          max_experience: number | null
          max_salary: number | null
          min_equity: number | null
          min_experience: number | null
          min_salary: number | null
          openings: number
          pipeline_id: string | null
          questions: string[]
          salary_currency: string | null
          salary_range: string | null
          skills: string[]
          state: Database["public"]["Enums"]["job_post_state"]
          state_changed_at: string
          status: Database["public"]["Enums"]["job_posting_status"]
          title: string
          updated_at: string
          visa_sponsorship: Database["public"]["Enums"]["visa_job_postings"]
          visibility: Database["public"]["Enums"]["job_post_visibility"]
          workplace_type: Database["public"]["Enums"]["workplace_type"] | null
        }
        Insert: {
          application_form?: Json
          archived_at?: string | null
          close_reason?: Database["public"]["Enums"]["job_close_reason"] | null
          closed_at?: string | null
          closes_at?: string | null
          closes_reminder_sent_at?: string | null
          company_id: string
          created_at?: string
          department?: string | null
          description?: string | null
          embedding?: string | null
          embedding_new?: string | null
          embedding_updated_at?: string | null
          equity_range?: string | null
          experience?: string | null
          first_opened_at?: string | null
          id?: string
          job_id?: string | null
          job_type?: Database["public"]["Enums"]["job_type_enum"]
          last_applicant_notified_at?: string | null
          location?: string[]
          matched_at?: string | null
          matching_error?: string | null
          matching_started_at?: string | null
          matching_status?: Database["public"]["Enums"]["job_posting_matching_status"]
          max_equity?: number | null
          max_experience?: number | null
          max_salary?: number | null
          min_equity?: number | null
          min_experience?: number | null
          min_salary?: number | null
          openings?: number
          pipeline_id?: string | null
          questions?: string[]
          salary_currency?: string | null
          salary_range?: string | null
          skills?: string[]
          state?: Database["public"]["Enums"]["job_post_state"]
          state_changed_at?: string
          status?: Database["public"]["Enums"]["job_posting_status"]
          title: string
          updated_at?: string
          visa_sponsorship?: Database["public"]["Enums"]["visa_job_postings"]
          visibility?: Database["public"]["Enums"]["job_post_visibility"]
          workplace_type?: Database["public"]["Enums"]["workplace_type"] | null
        }
        Update: {
          application_form?: Json
          archived_at?: string | null
          close_reason?: Database["public"]["Enums"]["job_close_reason"] | null
          closed_at?: string | null
          closes_at?: string | null
          closes_reminder_sent_at?: string | null
          company_id?: string
          created_at?: string
          department?: string | null
          description?: string | null
          embedding?: string | null
          embedding_new?: string | null
          embedding_updated_at?: string | null
          equity_range?: string | null
          experience?: string | null
          first_opened_at?: string | null
          id?: string
          job_id?: string | null
          job_type?: Database["public"]["Enums"]["job_type_enum"]
          last_applicant_notified_at?: string | null
          location?: string[]
          matched_at?: string | null
          matching_error?: string | null
          matching_started_at?: string | null
          matching_status?: Database["public"]["Enums"]["job_posting_matching_status"]
          max_equity?: number | null
          max_experience?: number | null
          max_salary?: number | null
          min_equity?: number | null
          min_experience?: number | null
          min_salary?: number | null
          openings?: number
          pipeline_id?: string | null
          questions?: string[]
          salary_currency?: string | null
          salary_range?: string | null
          skills?: string[]
          state?: Database["public"]["Enums"]["job_post_state"]
          state_changed_at?: string
          status?: Database["public"]["Enums"]["job_posting_status"]
          title?: string
          updated_at?: string
          visa_sponsorship?: Database["public"]["Enums"]["visa_job_postings"]
          visibility?: Database["public"]["Enums"]["job_post_visibility"]
          workplace_type?: Database["public"]["Enums"]["workplace_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_postings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_postings_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "company_pipelines"
            referencedColumns: ["id"]
          },
        ]
      }
      job_relevant_profiles: {
        Row: {
          claimed_at: string | null
          created_at: string
          experience_score: number | null
          explained_at: string | null
          explanation: Json | null
          explanation_error: string | null
          explanation_status: string
          id: string
          job_posting_id: string | null
          match_score: number | null
          preference_conflict: number | null
          relevance_rank: number | null
          skills_score: number | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          claimed_at?: string | null
          created_at?: string
          experience_score?: number | null
          explained_at?: string | null
          explanation?: Json | null
          explanation_error?: string | null
          explanation_status?: string
          id?: string
          job_posting_id?: string | null
          match_score?: number | null
          preference_conflict?: number | null
          relevance_rank?: number | null
          skills_score?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          experience_score?: number | null
          explained_at?: string | null
          explanation?: Json | null
          explanation_error?: string | null
          explanation_status?: string
          id?: string
          job_posting_id?: string | null
          match_score?: number | null
          preference_conflict?: number | null
          relevance_rank?: number | null
          skills_score?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_relevant_users_job_posting_id_fkey"
            columns: ["job_posting_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_relevant_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "job_relevant_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      location_aliases: {
        Row: {
          alias: string
          canonical_name: string
        }
        Insert: {
          alias: string
          canonical_name: string
        }
        Update: {
          alias?: string
          canonical_name?: string
        }
        Relationships: []
      }
      mcp_confirmations: {
        Row: {
          code: string | null
          digest: string | null
          expires_at: string
          jti: string
          mcp_confirmation_state: string | null
          tool: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code?: string | null
          digest?: string | null
          expires_at: string
          jti: string
          mcp_confirmation_state?: never
          tool: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code?: string | null
          digest?: string | null
          expires_at?: string
          jti?: string
          mcp_confirmation_state?: never
          tool?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mcp_feedback: {
        Row: {
          category: string
          client_id: string
          company_id: string | null
          created_at: string
          id: number
          message: string
          tool: string | null
          user_id: string
        }
        Insert: {
          category: string
          client_id: string
          company_id?: string | null
          created_at?: string
          id?: never
          message: string
          tool?: string | null
          user_id: string
        }
        Update: {
          category?: string
          client_id?: string
          company_id?: string | null
          created_at?: string
          id?: never
          message?: string
          tool?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_feedback_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_tool_calls: {
        Row: {
          client_id: string
          company_id: string | null
          created_at: string
          credit: boolean
          email: boolean
          id: number
          outcome: string
          tool: string
          user_id: string
        }
        Insert: {
          client_id: string
          company_id?: string | null
          created_at?: string
          credit?: boolean
          email?: boolean
          id?: never
          outcome: string
          tool: string
          user_id: string
        }
        Update: {
          client_id?: string
          company_id?: string | null
          created_at?: string
          credit?: boolean
          email?: boolean
          id?: never
          outcome?: string
          tool?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_tool_calls_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      member_availability: {
        Row: {
          company_id: string
          time_zone: string
          updated_at: string
          user_id: string
          working_hours: Json
        }
        Insert: {
          company_id: string
          time_zone: string
          updated_at?: string
          user_id: string
          working_hours: Json
        }
        Update: {
          company_id?: string
          time_zone?: string
          updated_at?: string
          user_id?: string
          working_hours?: Json
        }
        Relationships: [
          {
            foreignKeyName: "member_availability_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      outreach_draft_usage: {
        Row: {
          company_id: string
          count: number
          day: string
        }
        Insert: {
          company_id: string
          count?: number
          day?: string
        }
        Update: {
          company_id?: string
          count?: number
          day?: string
        }
        Relationships: [
          {
            foreignKeyName: "outreach_draft_usage_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          billing: Json | null
          company_id: string | null
          created_at: string
          credit_amount: number | null
          credits_fulfilled: boolean | null
          currency: string | null
          customer: Json | null
          email_sent: boolean | null
          failure_reason: string | null
          fulfillment_date: string | null
          id: string
          kind: string
          payment_id: string | null
          price_plan_id: string | null
          product_id: string | null
          session_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          tier_id: string | null
          total_amount: number | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          billing?: Json | null
          company_id?: string | null
          created_at?: string
          credit_amount?: number | null
          credits_fulfilled?: boolean | null
          currency?: string | null
          customer?: Json | null
          email_sent?: boolean | null
          failure_reason?: string | null
          fulfillment_date?: string | null
          id?: string
          kind?: string
          payment_id?: string | null
          price_plan_id?: string | null
          product_id?: string | null
          session_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          tier_id?: string | null
          total_amount?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          billing?: Json | null
          company_id?: string | null
          created_at?: string
          credit_amount?: number | null
          credits_fulfilled?: boolean | null
          currency?: string | null
          customer?: Json | null
          email_sent?: boolean | null
          failure_reason?: string | null
          fulfillment_date?: string | null
          id?: string
          kind?: string
          payment_id?: string | null
          price_plan_id?: string | null
          product_id?: string | null
          session_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          tier_id?: string | null
          total_amount?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_price_plan_id_fkey"
            columns: ["price_plan_id"]
            isOneToOne: false
            referencedRelation: "price_plan"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "company_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          archived: boolean
          company_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["pipeline_stage_kind"]
          name: string
          pipeline_id: string
          position: number
        }
        Insert: {
          archived?: boolean
          company_id: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["pipeline_stage_kind"]
          name: string
          pipeline_id: string
          position: number
        }
        Update: {
          archived?: boolean
          company_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["pipeline_stage_kind"]
          name?: string
          pipeline_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pipeline_stages_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "company_pipelines"
            referencedColumns: ["id"]
          },
        ]
      }
      price_plan: {
        Row: {
          amount: number | null
          audience: string
          created_at: string
          credit_amount: number | null
          currency: string | null
          description: string | null
          id: string
          name: string | null
          product_id: string | null
          updated_at: string | null
        }
        Insert: {
          amount?: number | null
          audience?: string
          created_at?: string
          credit_amount?: number | null
          currency?: string | null
          description?: string | null
          id?: string
          name?: string | null
          product_id?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number | null
          audience?: string
          created_at?: string
          credit_amount?: number | null
          currency?: string | null
          description?: string | null
          id?: string
          name?: string | null
          product_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      resume_migration_items: {
        Row: {
          attempts: number
          coverage: number | null
          created_at: string
          error: string | null
          file_deleted_at: string | null
          file_path: string
          id: string
          notified_at: string | null
          queued_at: string | null
          resume_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          coverage?: number | null
          created_at?: string
          error?: string | null
          file_deleted_at?: string | null
          file_path: string
          id?: string
          notified_at?: string | null
          queued_at?: string | null
          resume_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          coverage?: number | null
          created_at?: string
          error?: string | null
          file_deleted_at?: string | null
          file_path?: string
          id?: string
          notified_at?: string | null
          queued_at?: string | null
          resume_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resume_migration_items_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: true
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      resume_public_sections: {
        Row: {
          resume_id: string
          sections: Json
          updated_at: string
        }
        Insert: {
          resume_id: string
          sections?: Json
          updated_at?: string
        }
        Update: {
          resume_id?: string
          sections?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "resume_public_sections_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: true
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_update_offers: {
        Row: {
          created_at: string
          extracted: Json
          id: string
          resume_id: string
          resume_revision: number
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          extracted: Json
          id?: string
          resume_id: string
          resume_revision: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          extracted?: Json
          id?: string
          resume_id?: string
          resume_revision?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_update_offers_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      resume_review_applied: {
        Row: {
          applied_at: string
          applied_text: string
          bullet_id: string
          id: string
          previous_text: string
          review_id: string
          target_resume_id: string
        }
        Insert: {
          applied_at?: string
          applied_text: string
          bullet_id: string
          id?: string
          previous_text: string
          review_id: string
          target_resume_id: string
        }
        Update: {
          applied_at?: string
          applied_text?: string
          bullet_id?: string
          id?: string
          previous_text?: string
          review_id?: string
          target_resume_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resume_review_applied_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "resume_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_review_applied_target_resume_id_fkey"
            columns: ["target_resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      resume_reviews: {
        Row: {
          ai_response: Json | null
          analysis_failed: boolean | null
          applied_copy_id: string | null
          created_at: string
          focus: string | null
          id: string
          job_id: string | null
          name: string | null
          resume_id: string | null
          resume_revision: number | null
          score: number | null
          status: string | null
          target_jd: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          ai_response?: Json | null
          analysis_failed?: boolean | null
          applied_copy_id?: string | null
          created_at?: string
          focus?: string | null
          id?: string
          job_id?: string | null
          name?: string | null
          resume_id?: string | null
          resume_revision?: number | null
          score?: number | null
          status?: string | null
          target_jd?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          ai_response?: Json | null
          analysis_failed?: boolean | null
          applied_copy_id?: string | null
          created_at?: string
          focus?: string | null
          id?: string
          job_id?: string | null
          name?: string | null
          resume_id?: string | null
          resume_revision?: number | null
          score?: number | null
          status?: string | null
          target_jd?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resume_reviews_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_reviews_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resume_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "resume_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      resumes: {
        Row: {
          contact: Json | null
          content: Json | null
          created_at: string
          id: string
          is_primary: boolean
          name: string | null
          parse_notes: Json | null
          parsing_failed: boolean
          resume_path: string | null
          revision: number
          schema_version: number
          source_resume_id: string | null
          template: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          contact?: Json | null
          content?: Json | null
          created_at?: string
          id?: string
          is_primary?: boolean
          name?: string | null
          parse_notes?: Json | null
          parsing_failed?: boolean
          resume_path?: string | null
          revision?: number
          schema_version?: number
          source_resume_id?: string | null
          template?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          contact?: Json | null
          content?: Json | null
          created_at?: string
          id?: string
          is_primary?: boolean
          name?: string | null
          parse_notes?: Json | null
          parsing_failed?: boolean
          resume_path?: string | null
          revision?: number
          schema_version?: number
          source_resume_id?: string | null
          template?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resumes_source_resume_id_fkey"
            columns: ["source_resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resumes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "resumes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      scheduled_interview_panel: {
        Row: {
          company_id: string
          created_at: string
          feedback_reminded_at: string | null
          feedback_requested_at: string | null
          interview_id: string
          reminded_at: string | null
          response: Database["public"]["Enums"]["interview_panel_response"]
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          feedback_reminded_at?: string | null
          feedback_requested_at?: string | null
          interview_id: string
          reminded_at?: string | null
          response?: Database["public"]["Enums"]["interview_panel_response"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          feedback_reminded_at?: string | null
          feedback_requested_at?: string | null
          interview_id?: string
          reminded_at?: string | null
          response?: Database["public"]["Enums"]["interview_panel_response"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_interview_panel_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_interview_panel_interview_id_fkey"
            columns: ["interview_id"]
            isOneToOne: false
            referencedRelation: "scheduled_interviews"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_interviews: {
        Row: {
          application_id: string
          booking_link_sent_at: string | null
          booking_token_expires_at: string | null
          booking_token_hash: string | null
          candidate_is_attendee: boolean
          company_id: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          ends_at: string | null
          id: string
          job_post_id: string
          meeting_url: string | null
          name: string
          organizer_user_id: string | null
          plan_item_id: string | null
          plan_snapshot: Json
          provider_event_id: string | null
          slots_cache: Json | null
          slots_cached_at: string | null
          source: Database["public"]["Enums"]["scheduled_interview_source"]
          stage_id: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["scheduled_interview_status"]
          time_zone: string | null
          updated_at: string
        }
        Insert: {
          application_id: string
          booking_link_sent_at?: string | null
          booking_token_expires_at?: string | null
          booking_token_hash?: string | null
          candidate_is_attendee?: boolean
          company_id: string
          created_at?: string
          created_by?: string | null
          duration_minutes: number
          ends_at?: string | null
          id?: string
          job_post_id: string
          meeting_url?: string | null
          name: string
          organizer_user_id?: string | null
          plan_item_id?: string | null
          plan_snapshot?: Json
          provider_event_id?: string | null
          slots_cache?: Json | null
          slots_cached_at?: string | null
          source: Database["public"]["Enums"]["scheduled_interview_source"]
          stage_id?: string | null
          starts_at?: string | null
          status: Database["public"]["Enums"]["scheduled_interview_status"]
          time_zone?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string
          booking_link_sent_at?: string | null
          booking_token_expires_at?: string | null
          booking_token_hash?: string | null
          candidate_is_attendee?: boolean
          company_id?: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          ends_at?: string | null
          id?: string
          job_post_id?: string
          meeting_url?: string | null
          name?: string
          organizer_user_id?: string | null
          plan_item_id?: string | null
          plan_snapshot?: Json
          provider_event_id?: string | null
          slots_cache?: Json | null
          slots_cached_at?: string | null
          source?: Database["public"]["Enums"]["scheduled_interview_source"]
          stage_id?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["scheduled_interview_status"]
          time_zone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "company_application_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_interviews_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_interviews_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_interviews_plan_item_id_fkey"
            columns: ["plan_item_id"]
            isOneToOne: false
            referencedRelation: "job_interview_plan_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_interviews_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduling_link_hits: {
        Row: {
          at: string
          key: string
        }
        Insert: {
          at?: string
          key: string
        }
        Update: {
          at?: string
          key?: string
        }
        Relationships: []
      }
      talent_list_members: {
        Row: {
          added_at: string
          candidate_user_id: string | null
          company_candidate_id: string | null
          id: string
          list_id: string
        }
        Insert: {
          added_at?: string
          candidate_user_id?: string | null
          company_candidate_id?: string | null
          id?: string
          list_id: string
        }
        Update: {
          added_at?: string
          candidate_user_id?: string | null
          company_candidate_id?: string | null
          id?: string
          list_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_list_members_candidate_user_id_fkey"
            columns: ["candidate_user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "talent_list_members_candidate_user_id_fkey"
            columns: ["candidate_user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "talent_list_members_company_candidate_id_fkey"
            columns: ["company_candidate_id"]
            isOneToOne: false
            referencedRelation: "company_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talent_list_members_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "talent_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_lists: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          slug: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_lists_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      tier_entitlements: {
        Row: {
          amount: number | null
          key: string
          kind: string
          overage_credits: number | null
          tier_id: string
        }
        Insert: {
          amount?: number | null
          key: string
          kind: string
          overage_credits?: number | null
          tier_id: string
        }
        Update: {
          amount?: number | null
          key?: string
          kind?: string
          overage_credits?: number | null
          tier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tier_entitlements_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "company_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      tracked_application_events: {
        Row: {
          created_at: string
          from_status: Database["public"]["Enums"]["tracked_application_status"] | null
          id: string
          kind: string
          to_status: Database["public"]["Enums"]["tracked_application_status"]
          tracked_application_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          from_status?: Database["public"]["Enums"]["tracked_application_status"] | null
          id?: string
          kind: string
          to_status: Database["public"]["Enums"]["tracked_application_status"]
          tracked_application_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          from_status?: Database["public"]["Enums"]["tracked_application_status"] | null
          id?: string
          kind?: string
          to_status?: Database["public"]["Enums"]["tracked_application_status"]
          tracked_application_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracked_application_events_tracked_application_id_fkey"
            columns: ["tracked_application_id"]
            isOneToOne: false
            referencedRelation: "tracked_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      tracked_applications: {
        Row: {
          all_jobs_id: string | null
          applied_at: string | null
          company_name: string
          contact_name: string | null
          created_at: string
          id: string
          job_description: string | null
          job_title: string
          job_url: string | null
          job_url_key: string | null
          location: string | null
          next_follow_up_at: string | null
          notes: string | null
          position: number
          resume_id: string | null
          salary_amount: number | null
          salary_currency: string | null
          source: string
          status: Database["public"]["Enums"]["tracked_application_status"]
          status_changed_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          all_jobs_id?: string | null
          applied_at?: string | null
          company_name: string
          contact_name?: string | null
          created_at?: string
          id?: string
          job_description?: string | null
          job_title: string
          job_url?: string | null
          job_url_key?: string | null
          location?: string | null
          next_follow_up_at?: string | null
          notes?: string | null
          position?: number
          resume_id?: string | null
          salary_amount?: number | null
          salary_currency?: string | null
          source: string
          status?: Database["public"]["Enums"]["tracked_application_status"]
          status_changed_at?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          all_jobs_id?: string | null
          applied_at?: string | null
          company_name?: string
          contact_name?: string | null
          created_at?: string
          id?: string
          job_description?: string | null
          job_title?: string
          job_url?: string | null
          job_url_key?: string | null
          location?: string | null
          next_follow_up_at?: string | null
          notes?: string | null
          position?: number
          resume_id?: string | null
          salary_amount?: number | null
          salary_currency?: string | null
          source?: string
          status?: Database["public"]["Enums"]["tracked_application_status"]
          status_changed_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracked_applications_all_jobs_id_fkey"
            columns: ["all_jobs_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracked_applications_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_api_tokens: {
        Row: {
          created_at: string | null
          id: string
          last_used_at: string | null
          name: string
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_api_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_api_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_favorites: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_favorites_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_favorites_companies: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_favorites_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_favorites_companies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_favorites_companies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_info: {
        Row: {
          relevance_location_scope: string | null
          accepts_outreach: boolean
          ai_credits: number
          career_goals_long_term: string | null
          career_goals_short_term: string | null
          company_size_preference: string | null
          created_at: string | null
          desired_roles: string[] | null
          email: string
          embedding_new: string | null
          embedding_updated_at: string | null
          experience_years: number | null
          filled: boolean
          full_name: string | null
          github_url: string | null
          industry_preferences: string[] | null
          invitations_count: number
          is_job_digest_active: boolean
          is_promotion_active: boolean
          is_public: boolean
          job_type: string[]
          last_promo_version_seen: string | null
          linkedin_url: string | null
          matched_at: string | null
          max_salary: number | null
          min_salary: number | null
          preferred_locations: string[] | null
          profile_refresh_requested_at: string | null
          referral_code: string | null
          relevance_started_at: string | null
          relevant_jobs_update_status: Database["public"]["Enums"]["job_posting_matching_status"]
          salary_currency: string
          top_skills: string[] | null
          updated_at: string | null
          user_id: string
          visa_sponsorship_required: boolean | null
          weekly_application_goal: number | null
          work_style_preferences: string[] | null
          desired_roles_search: string | null
          industry_preferences_search: string | null
          top_skills_search: string | null
          work_style_preferences_search: string | null
        }
        Insert: {
          relevance_location_scope?: string | null
          accepts_outreach?: boolean
          ai_credits?: number
          career_goals_long_term?: string | null
          career_goals_short_term?: string | null
          company_size_preference?: string | null
          created_at?: string | null
          desired_roles?: string[] | null
          email: string
          embedding_new?: string | null
          embedding_updated_at?: string | null
          experience_years?: number | null
          filled?: boolean
          full_name?: string | null
          github_url?: string | null
          industry_preferences?: string[] | null
          invitations_count?: number
          is_job_digest_active?: boolean
          is_promotion_active?: boolean
          is_public?: boolean
          job_type?: string[]
          last_promo_version_seen?: string | null
          linkedin_url?: string | null
          matched_at?: string | null
          max_salary?: number | null
          min_salary?: number | null
          preferred_locations?: string[] | null
          profile_refresh_requested_at?: string | null
          referral_code?: string | null
          relevance_started_at?: string | null
          relevant_jobs_update_status?: Database["public"]["Enums"]["job_posting_matching_status"]
          salary_currency?: string
          top_skills?: string[] | null
          updated_at?: string | null
          user_id: string
          visa_sponsorship_required?: boolean | null
          weekly_application_goal?: number | null
          work_style_preferences?: string[] | null
        }
        Update: {
          relevance_location_scope?: string | null
          accepts_outreach?: boolean
          ai_credits?: number
          career_goals_long_term?: string | null
          career_goals_short_term?: string | null
          company_size_preference?: string | null
          created_at?: string | null
          desired_roles?: string[] | null
          email?: string
          embedding_new?: string | null
          embedding_updated_at?: string | null
          experience_years?: number | null
          filled?: boolean
          full_name?: string | null
          github_url?: string | null
          industry_preferences?: string[] | null
          invitations_count?: number
          is_job_digest_active?: boolean
          is_promotion_active?: boolean
          is_public?: boolean
          job_type?: string[]
          last_promo_version_seen?: string | null
          linkedin_url?: string | null
          matched_at?: string | null
          max_salary?: number | null
          min_salary?: number | null
          preferred_locations?: string[] | null
          profile_refresh_requested_at?: string | null
          referral_code?: string | null
          relevance_started_at?: string | null
          relevant_jobs_update_status?: Database["public"]["Enums"]["job_posting_matching_status"]
          salary_currency?: string
          top_skills?: string[] | null
          updated_at?: string | null
          user_id?: string
          visa_sponsorship_required?: boolean | null
          weekly_application_goal?: number | null
          work_style_preferences?: string[] | null
        }
        Relationships: []
      }
      user_relevant_jobs: {
        Row: {
          distance_km: number | null
          location_tier: string | null
          created_at: string
          id: string
          jobs_id: string | null
          relevance_rank: number | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          distance_km?: number | null
          location_tier?: string | null
          created_at?: string
          id?: string
          jobs_id?: string | null
          relevance_rank?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          distance_km?: number | null
          location_tier?: string | null
          created_at?: string
          id?: string
          jobs_id?: string | null
          relevance_rank?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_relevant_jobs_jobs_id_fkey"
            columns: ["jobs_id"]
            isOneToOne: false
            referencedRelation: "all_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_relevant_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_relevant_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
        ]
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
          type: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      candidate_directory: {
        Row: {
          accepts_outreach: boolean | null
          career_goals_long_term: string | null
          career_goals_short_term: string | null
          company_size_preference: string | null
          created_at: string | null
          desired_roles: string[] | null
          desired_roles_search: string | null
          experience_years: number | null
          filled: boolean | null
          full_name: string | null
          industry_preferences: string[] | null
          industry_preferences_search: string | null
          is_public: boolean | null
          job_type: string[] | null
          max_salary: number | null
          min_salary: number | null
          preferred_locations: string[] | null
          resume_sections: Json | null
          salary_currency: string | null
          top_skills: string[] | null
          top_skills_search: string | null
          updated_at: string | null
          user_id: string | null
          visa_sponsorship_required: boolean | null
          work_style_preferences: string[] | null
          work_style_preferences_search: string | null
        }
        Insert: {
          accepts_outreach?: boolean | null
          career_goals_long_term?: string | null
          career_goals_short_term?: string | null
          company_size_preference?: string | null
          created_at?: string | null
          desired_roles?: string[] | null
          desired_roles_search?: never
          experience_years?: number | null
          filled?: boolean | null
          full_name?: string | null
          industry_preferences?: string[] | null
          industry_preferences_search?: never
          is_public?: boolean | null
          job_type?: string[] | null
          max_salary?: number | null
          min_salary?: number | null
          preferred_locations?: string[] | null
          resume_sections?: never
          salary_currency?: string | null
          top_skills?: string[] | null
          top_skills_search?: never
          updated_at?: string | null
          user_id?: string | null
          visa_sponsorship_required?: boolean | null
          work_style_preferences?: string[] | null
          work_style_preferences_search?: never
        }
        Update: {
          accepts_outreach?: boolean | null
          career_goals_long_term?: string | null
          career_goals_short_term?: string | null
          company_size_preference?: string | null
          created_at?: string | null
          desired_roles?: string[] | null
          desired_roles_search?: never
          experience_years?: number | null
          filled?: boolean | null
          full_name?: string | null
          industry_preferences?: string[] | null
          industry_preferences_search?: never
          is_public?: boolean | null
          job_type?: string[] | null
          max_salary?: number | null
          min_salary?: number | null
          preferred_locations?: string[] | null
          resume_sections?: never
          salary_currency?: string | null
          top_skills?: string[] | null
          top_skills_search?: never
          updated_at?: string | null
          user_id?: string | null
          visa_sponsorship_required?: boolean | null
          work_style_preferences?: string[] | null
          work_style_preferences_search?: never
        }
        Relationships: []
      }
      company_application_list: {
        Row: {
          applicant_user_id: string | null
          candidate_has_resume: boolean | null
          company_candidate_id: string | null
          company_id: string | null
          created_at: string | null
          fit_score: number | null
          id: string | null
          job_post_id: string | null
          job_title: string | null
          knockout_failed: boolean | null
          knockout_reasons: Json | null
          person_name: string | null
          recommendation:
            | Database["public"]["Enums"]["screening_recommendation"]
            | null
          screening_status: string | null
          source: string | null
          stage_id: string | null
          status: Database["public"]["Enums"]["application_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "candidate_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "user_info"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "applications_company_candidate_id_fkey"
            columns: ["company_candidate_id"]
            isOneToOne: false
            referencedRelation: "company_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_postings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company_info"
            referencedColumns: ["id"]
          },
        ]
      }
      flat_locations: {
        Row: {
          city: string | null
          country: string | null
          id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_company_invite: {
        Args: { p_display_name?: string; p_token: string }
        Returns: Json
      }
      activate_interview_session: {
        Args: {
          p_interview_id: string
          p_reservation_id: string
          p_session_id: string
        }
        Returns: boolean
      }
      add_candidates_to_job: {
        Args: {
          p_candidate_ids: string[]
          p_job_id: string
          p_stage_id?: string
        }
        Returns: Json
      }
      algorithm_sign: {
        Args: { algorithm: string; secret: string; signables: string }
        Returns: string
      }
      application_job_id: {
        Args: { p_application_id: string }
        Returns: string
      }
      application_knockout_state: {
        Args: {
          k: Database["public"]["Tables"]["application_knockouts"]["Row"]
        }
        Returns: string
      }
      application_stage_closed: {
        Args: { p_application_id: string }
        Returns: boolean
      }
      application_status_for_kind: {
        Args: { p_kind: Database["public"]["Enums"]["pipeline_stage_kind"] }
        Returns: Database["public"]["Enums"]["application_status"]
      }
      apply_job_pipeline: {
        Args: { p_job_post_id: string; p_mapping: Json; p_pipeline_id: string }
        Returns: Json
      }
      apply_subscription_event: {
        Args: { p_company_id: string; p_event: Json }
        Returns: Json
      }
      archive_pipeline: { Args: { p_pipeline_id: string }; Returns: Json }
      assign_job: {
        Args: {
          p_actor_kind?: string
          p_job_post_id: string
          p_user_id: string
        }
        Returns: Json
      }
      assign_job_creator: {
        Args: { p_job_post_id: string; p_user_id: string }
        Returns: undefined
      }
      attach_board_resume: {
        Args: {
          p_candidate_id: string
          p_content?: Json
          p_fields?: Json
          p_path: string
        }
        Returns: Json
      }
      audit_actor_kind: { Args: { p_kind: string }; Returns: string }
      awaiting_candidate_alert_after: { Args: never; Returns: string }
      backfill_company_roles: { Args: never; Returns: number }
      backfill_job_pipelines: { Args: never; Returns: undefined }
      backfill_recruiter_pipeline: { Args: never; Returns: undefined }
      billing_allowance_used: {
        Args: { p_company_id: string; p_key: string }
        Returns: number
      }
      billing_assert_key: { Args: { p_key: string }; Returns: undefined }
      billing_can_activate_job_post: {
        Args: { p_company_id: string }
        Returns: boolean
      }
      billing_credit_balance: {
        Args: { p_company_id: string }
        Returns: number
      }
      billing_free_tier_id: { Args: never; Returns: string }
      billing_held: {
        Args: { p_company_id: string; p_key: string }
        Returns: number
      }
      billing_is_limit_key: { Args: { p_key: string }; Returns: boolean }
      billing_limit_used: {
        Args: { p_company_id: string; p_key: string }
        Returns: number
      }
      billing_period_start: { Args: { p_company_id: string }; Returns: string }
      billing_refresh_credit_cache: {
        Args: { p_company_id: string }
        Returns: number
      }
      billing_spend_credits: {
        Args: {
          p_actor: string
          p_amount: number
          p_company_id: string
          p_key: string
          p_ref_id: string
          p_ref_type: string
        }
        Returns: undefined
      }
      billing_tier_for_product: {
        Args: { p_product_id: string }
        Returns: {
          billing_interval: string
          currency: string
          tier_id: string
        }[]
      }
      billing_usage_alerts: {
        Args: never
        Returns: {
          amount: number
          company_id: string
          key: string
          period_start: string
          threshold: number
          used: number
        }[]
      }
      book_by_token: {
        Args: { p_starts_at: string; p_time_zone?: string; p_token: string }
        Returns: Json
      }
      book_interview: {
        Args: {
          p_application_id: string
          p_duration_minutes?: number
          p_name?: string
          p_panel: string[]
          p_plan_item_id?: string
          p_starts_at: string
          p_time_zone?: string
        }
        Returns: Json
      }
      caller_is_owner: { Args: { p_company_id: string }; Returns: boolean }
      can_open_interview_kit: {
        Args: { p_interview_id: string }
        Returns: boolean
      }
      can_read_note: {
        Args: { p_note: Database["public"]["Tables"]["candidate_notes"]["Row"] }
        Returns: boolean
      }
      can_read_scorecards: {
        Args: { p_application_id: string; p_company_id: string }
        Returns: boolean
      }
      cancel_by_token: { Args: { p_token: string }; Returns: Json }
      cancel_interview: {
        Args: { p_id: string; p_reason?: string }
        Returns: Json
      }
      cancel_interview_as_system: {
        Args: { p_id: string; p_reason: string }
        Returns: Json
      }
      careers_page_json: {
        Args: { c: Database["public"]["Tables"]["company_info"]["Row"] }
        Returns: Json
      }
      careers_slug_available: {
        Args: { p_company: string; p_slug: string }
        Returns: boolean
      }
      careers_slug_valid: { Args: { p_slug: string }; Returns: boolean }
      careers_website_verified: {
        Args: { c: Database["public"]["Tables"]["company_info"]["Row"] }
        Returns: boolean
      }
      check_entitlement: {
        Args: { p_company_id: string; p_key: string; p_qty?: number }
        Returns: Json
      }
      check_member_limit: {
        Args: {
          p_actor: string
          p_company_id: string
          p_key: string
          p_qty: number
        }
        Returns: Json
      }
      claim_careers_slug: { Args: { p_slug: string }; Returns: Json }
      claim_closing_soon_job_posts: {
        Args: { p_days?: number }
        Returns: {
          closes_at: string
          company_id: string
          job_post_id: string
          title: string
        }[]
      }
      claim_company_candidate: { Args: { p_token: string }; Returns: Json }
      claim_interview_feedback_email: {
        Args: { p_interview_id: string; p_kind: string; p_user_id: string }
        Returns: string
      }
      claim_free_onboarding_parse: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      claim_mcp_confirmation: {
        Args: { p_code: string; p_digest: string }
        Returns: string
      }
      claim_note_mention_emails: {
        Args: { p_note_id: string; p_user_ids: string[] }
        Returns: string[]
      }
      close_due_job_posts: {
        Args: never
        Returns: {
          closes_at: string
          company_id: string
          job_id: string
          job_post_id: string
          title: string
        }[]
      }
      company_can_view_candidate: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      company_candidate_claim_state: {
        Args: {
          c: Database["public"]["Tables"]["company_candidate_claims"]["Row"]
        }
        Returns: string
      }
      company_candidate_company: {
        Args: { p_candidate_id: string }
        Returns: string
      }
      company_candidate_search_text: {
        Args: {
          p_company: string
          p_email: string
          p_full_name: string
          p_skills: string[]
          p_title: string
        }
        Returns: string
      }
      company_dashboard_summary: { Args: never; Returns: Json }
      company_effective_tier: {
        Args: { p_company_id: string }
        Returns: string
      }
      company_has_candidate_access: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      company_invite_state: {
        Args: { i: Database["public"]["Tables"]["company_invites"]["Row"] }
        Returns: string
      }
      company_permission_scope: {
        Args: { p_company_id: string; p_key: string }
        Returns: string
      }
      company_today: { Args: { p_company_id: string }; Returns: string }
      complete_applicant_onboarding: {
        Args: {
          p_email: string
          p_profile: Json
          p_resume_id: string
          p_should_parse: boolean
          p_stale_seconds?: number
          p_user_id: string
        }
        Returns: Json
      }
      complete_due_interviews: { Args: { p_limit?: number }; Returns: string[] }
      confirm_candidate_import: {
        Args: { p_batch_id: string; p_options?: Json; p_rows: Json }
        Returns: Json
      }
      confirm_resume_import: {
        Args: { p_batch_id: string; p_options: Json; p_rows: Json }
        Returns: Json
      }
      confirm_spreadsheet_import: {
        Args: { p_batch_id: string; p_options?: Json; p_rows: Json }
        Returns: Json
      }
      consume_entitlement: {
        Args: {
          p_actor?: string
          p_company_id: string
          p_key: string
          p_qty: number
          p_ref_id: string
          p_ref_type: string
        }
        Returns: Json
      }
      copy_interview_plan: {
        Args: { p_from_job: string; p_to_job: string }
        Returns: Json
      }
      create_company_invite: {
        Args: { p_actor_kind?: string; p_email: string; p_role_id?: string }
        Returns: Json
      }
      create_company_role: {
        Args: {
          p_actor_kind?: string
          p_color?: string
          p_description?: string
          p_grants?: Json
          p_limits?: Json
          p_name: string
          p_template_key?: string
        }
        Returns: Json
      }
      create_imported_application: {
        Args: {
          p_batch_id: string
          p_candidate_id: string
          p_job_id: string
          p_stage_id: string
        }
        Returns: string
      }
      create_pipeline: {
        Args: { p_from_pipeline?: string; p_name: string }
        Returns: Json
      }
      create_scheduled_interview: {
        Args: {
          p_application_id: string
          p_duration_minutes: number
          p_meeting_url: string
          p_name: string
          p_panel: string[]
          p_plan_item_id: string
          p_require_connection: boolean
          p_require_future: boolean
          p_source: Database["public"]["Enums"]["scheduled_interview_source"]
          p_starts_at: string
          p_time_zone: string
        }
        Returns: Json
      }
      create_scheduling_link: {
        Args: {
          p_application_id: string
          p_duration_minutes?: number
          p_name?: string
          p_panel: string[]
          p_plan_item_id?: string
          p_time_zone?: string
          p_token_hash: string
        }
        Returns: Json
      }
      create_screening_invite: {
        Args: { p_application_id: string; p_invited_by?: string; p_via: string }
        Returns: Json
      }
      create_screening_invites: {
        Args: {
          p_application_ids: string[]
          p_invited_by?: string
          p_job_post_id: string
          p_via: string
        }
        Returns: Json
      }
      decline_screening_interview: { Args: { p_id: string }; Returns: Json }
      dismiss_my_screening_interview: { Args: { p_id: string }; Returns: Json }
      deduct_interview_session_credits: {
        Args: { p_interview_id: string; p_session_id: string }
        Returns: string
      }
      deduct_user_credits: {
        Args: { p_amount: number; p_user_id: string }
        Returns: undefined
      }
      delete_company_candidates: {
        Args: { p_candidate_ids: string[] }
        Returns: Json
      }
      delete_company_role: {
        Args: {
          p_actor_kind?: string
          p_replacement_role_id?: string
          p_role_id: string
        }
        Returns: Json
      }
      desired_roles_search: {
        Args: { "": Database["public"]["Tables"]["user_info"]["Row"] }
        Returns: {
          error: true
        } & "the function public.desired_roles_search with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      discard_resume_import: { Args: { p_batch_id: string }; Returns: Json }
      enqueue_company_interview_analysis: {
        Args: { p_session: string }
        Returns: Json
      }
      enqueue_missing_job_embeddings: {
        Args: { p_batch_size?: number }
        Returns: number
      }
      expand_role_grants: {
        Args: { p_grants: Json }
        Returns: {
          key: string
          scope: Database["public"]["Enums"]["permission_scope"]
        }[]
      }
      expanded_grants_json: { Args: { p_grants: Json }; Returns: Json }
      expire_interview_links: { Args: { p_limit?: number }; Returns: string[] }
      expire_outreach: { Args: never; Returns: number }
      expire_screening_interviews: { Args: never; Returns: string[] }
      feedback_overdue_after: { Args: never; Returns: string }
      feedback_summary_access: {
        Args: { p_application_id: string }
        Returns: string
      }
      feedback_summary_current: {
        Args: { p_application_id: string }
        Returns: {
          scorecard_ids: string[]
          submitted: number
          version: string
        }[]
      }
      feedback_summary_min: { Args: never; Returns: number }
      feedback_summary_source: {
        Args: { p_application_id: string }
        Returns: Json
      }
      finalize_interview_analysis_session: {
        Args: { p_session_id: string }
        Returns: Json
      }
      finish_profile_refresh: {
        Args: { p_started_at: string; p_user_id: string }
        Returns: Json
      }
      finish_screening_session: {
        Args: {
          p_duration_seconds?: number
          p_end_reason: string
          p_session_id: string
          p_turns: Json
        }
        Returns: Json
      }
      first_job_stage: {
        Args: {
          p_job_post_id: string
          p_kind: Database["public"]["Enums"]["pipeline_stage_kind"]
        }
        Returns: string
      }
      first_pipeline_stage: {
        Args: {
          p_company_id: string
          p_kind: Database["public"]["Enums"]["pipeline_stage_kind"]
        }
        Returns: string
      }
      fork_job_pipeline: { Args: { p_job_post_id: string }; Returns: Json }
      fulfil_payment: {
        Args: {
          p_dodo_payment_id: string
          p_payment_row_id: string
          p_webhook_id: string
        }
        Returns: Json
      }
      get_applicant_weekly_metrics: {
        Args: { p_user_id: string }
        Returns: {
          applications_submitted_weekly: number
          jobs_favorited_weekly: number
          resume_reviews_created_weekly: number
          resumes_created_weekly: number
          status_updates_weekly: number
          user_id: string
        }[]
      }
      get_careers_jobs: {
        Args: { p_preview?: boolean; p_slug: string }
        Returns: Json
      }
      get_careers_page: { Args: { p_slug: string }; Returns: Json }
      get_company_entitlements: {
        Args: { p_company_id: string }
        Returns: Json
      }
      get_company_funnel: { Args: never; Returns: Json }
      get_feedback_summary: {
        Args: { p_application_id: string }
        Returns: Json
      }
      get_interview_kit: { Args: { p_interview_id: string }; Returns: Json }
      get_job_funnel: { Args: { p_job_post_id: string }; Returns: Json }
      get_masked_job_urls: {
        Args: { p_job_ids: string[]; p_user_id: string }
        Returns: {
          company_url: string
          id: string
          job_url: string
        }[]
      }
      get_masked_job_urls_test: {
        Args: { p_job_ids: string[]; p_user_id: string }
        Returns: {
          company_url: string
          id: string
          job_url: string
        }[]
      }
      get_my_careers_page: { Args: never; Returns: Json }
      get_my_profile_view_count: { Args: { p_days?: number }; Returns: number }
      get_platform_stats: {
        Args: never
        Returns: {
          application_count: number
          job_count: number
          resume_count: number
          user_count: number
        }[]
      }
      get_recruiter_job_summaries: {
        Args: {
          p_company_id: string
          p_limit?: number
          p_states?: Database["public"]["Enums"]["job_post_state"][]
          p_status?: Database["public"]["Enums"]["job_posting_status"]
        }
        Returns: {
          applicants: number
          closes_at: string
          created_at: string
          hires: number
          id: string
          matching_status: Database["public"]["Enums"]["job_posting_matching_status"]
          new_24h: number
          openings: number
          state: Database["public"]["Enums"]["job_post_state"]
          status: Database["public"]["Enums"]["job_posting_status"]
          title: string
          updated_at: string
        }[]
      }
      get_unique_companies: {
        Args: never
        Returns: {
          company_name: string
        }[]
      }
      get_unique_companies_company_info: {
        Args: never
        Returns: {
          company_name: string
        }[]
      }
      get_unique_locations: {
        Args: never
        Returns: {
          location: string
        }[]
      }
      get_unique_locations_company_info: {
        Args: never
        Returns: {
          location: string
        }[]
      }
      get_unique_profile_filters: { Args: never; Returns: Json }
      get_users_needing_match: {
        Args: never
        Returns: {
          user_id: string
        }[]
      }
      grant_company_credits: {
        Args: {
          p_actor?: string
          p_amount: number
          p_company_id: string
          p_expires_at: string
          p_note?: string
          p_payment_id?: string
          p_reason: string
        }
        Returns: string
      }
      has_ai_credits_for: { Args: { p_user_id: string }; Returns: boolean }
      has_ai_credits_for_test: { Args: { p_user_id: string }; Returns: boolean }
      has_company_permission: {
        Args: { p_company_id: string; p_job_post_id?: string; p_key: string }
        Returns: boolean
      }
      heartbeat_interview_session: {
        Args: { p_interview_id: string; p_session_id: string }
        Returns: boolean
      }
      hold_entitlement: {
        Args: {
          p_actor?: string
          p_company_id: string
          p_expires_at?: string
          p_key: string
          p_qty: number
          p_ref_id: string
          p_ref_type: string
        }
        Returns: Json
      }
      import_job_stage: {
        Args: { p_job_post_id: string; p_stage_id: string }
        Returns: string
      }
      import_links: { Args: { p_row: Json }; Returns: Json }
      import_list: { Args: { p_key: string; p_row: Json }; Returns: string[] }
      import_row_for_update: {
        Args: { p_row_id: string }
        Returns: {
          batch_id: string
          file_path: string
          reason: string
          row_id: string
          status: string
        }[]
      }
      import_stage: {
        Args: { p_company: string; p_stage_id: string }
        Returns: string
      }
      import_text: { Args: { p_key: string; p_row: Json }; Returns: string }
      import_update_candidate: {
        Args: { p_action: string; p_id: string; p_row: Json }
        Returns: undefined
      }
      increment_outreach_drafts: { Args: never; Returns: number }
      industry_preferences_search: {
        Args: { "": Database["public"]["Tables"]["user_info"]["Row"] }
        Returns: {
          error: true
        } & "the function public.industry_preferences_search with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      ingest_board_application: {
        Args: {
          p_applicant: Json
          p_channel: string
          p_external_id: string
          p_job_ref: string
          p_payload?: Json
        }
        Returns: Json
      }
      interview_candidate_contact: {
        Args: { p_application_id: string }
        Returns: {
          attendee: boolean
          email: string
          full_name: string
        }[]
      }
      interview_candidate_invitable: {
        Args: { p_application_id: string }
        Returns: boolean
      }
      interview_event_details: {
        Args: { p_interview_id: string }
        Returns: Json
      }
      interview_feedback_due: {
        Args: { p_limit?: number }
        Returns: {
          candidate_name: string
          interview_id: string
          interview_name: string
          job_title: string
          kind: string
          user_id: string
        }[]
      }
      interview_feedback_owed: {
        Args: { p_interview_id: string; p_user_id: string }
        Returns: boolean
      }
      interview_feedback_reminder_after: { Args: never; Returns: string }
      interview_feedback_window: { Args: never; Returns: string }
      interview_kit_grace: { Args: never; Returns: string }
      interview_no_show_window: { Args: never; Returns: string }
      interview_reason: { Args: { p_message: string }; Returns: Json }
      interview_resume_source: {
        Args: { p_interview_id: string }
        Returns: Json
      }
      interviewer_reminder_gap: { Args: never; Returns: string }
      interviewer_reminders: {
        Args: { p_claim?: boolean; p_interview_id: string }
        Returns: Json
      }
      interviews_needing_attention: {
        Args: { p_limit?: number }
        Returns: {
          application_id: string
          candidate_name: string
          interview_id: string
          interview_name: string
          job_post_id: string
          job_title: string
          kind: string
          mine: boolean
          owed: number
          since: string
        }[]
      }
      is_company_member: { Args: { p_company_id: string }; Returns: boolean }
      is_scorecard_blind: {
        Args: { p_application_id: string; p_user_id: string }
        Returns: boolean
      }
      is_valid_time_zone: { Args: { p_zone: string }; Returns: boolean }
      is_valid_working_hours: { Args: { p_hours: Json }; Returns: boolean }
      iso_currency: { Args: { p_value: string }; Returns: string }
      job_interview_badges: {
        Args: { p_job_post_id: string }
        Returns: {
          application_id: string
          feedback_submitted: number
          feedback_total: number
          next_starts_at: string
        }[]
      }
      job_post_move_allowed: {
        Args: {
          p_from: Database["public"]["Enums"]["job_post_state"]
          p_to: Database["public"]["Enums"]["job_post_state"]
        }
        Returns: boolean
      }
      job_title_search_text: { Args: { title: string }; Returns: string }
      legacy_question_id: { Args: { p_index: number }; Returns: string }
      list_application_notes: {
        Args: { p_application_id: string }
        Returns: {
          application_id: string
          author_name: string
          author_user_id: string
          body: string
          candidate_user_id: string
          company_id: string
          created_at: string
          id: string
          rating: Database["public"]["Enums"]["candidate_rating"]
          rating_hidden: boolean
          updated_at: string
        }[]
      }
      list_candidate_notes: {
        Args: {
          p_application_id?: string
          p_candidate_user_id?: string
          p_note_id?: string
        }
        Returns: {
          application_id: string
          author_name: string
          author_user_id: string
          body: string
          candidate_user_id: string
          company_id: string
          created_at: string
          id: string
          rating: Database["public"]["Enums"]["candidate_rating"]
          rating_hidden: boolean
          updated_at: string
        }[]
      }
      list_company_audit: {
        Args: {
          p_action?: string
          p_actor?: string
          p_before?: number
          p_limit?: number
          p_since?: string
          p_until?: string
        }
        Returns: Json
      }
      list_company_hiring_teams: { Args: never; Returns: Json }
      list_company_roles: { Args: never; Returns: Json }
      list_company_team: { Args: never; Returns: Json }
      list_interview_scorecards: {
        Args: { p_application_id: string }
        Returns: {
          author_name: string
          author_user_id: string
          content_visible: boolean
          interview_id: string
          locked_at: string
          overall: Database["public"]["Enums"]["candidate_rating"]
          overall_note: string
          ratings: Json
          response: Database["public"]["Enums"]["interview_panel_response"]
          scorecard_id: string
          status: string
          submitted_at: string
        }[]
      }
      list_interviewer_options: {
        Args: never
        Returns: {
          name: string
          user_id: string
        }[]
      }
      list_job_hiring_team: { Args: { p_job_post_id: string }; Returns: Json }
      list_job_note_ratings: {
        Args: { p_job_post_id: string }
        Returns: {
          application_id: string
          rating: Database["public"]["Enums"]["candidate_rating"]
          rating_hidden: boolean
        }[]
      }
      list_mentionable_members: {
        Args: never
        Returns: {
          name: string
          user_id: string
        }[]
      }
      list_my_interviews: {
        Args: never
        Returns: {
          application_id: string
          candidate_name: string
          ends_at: string
          interview_id: string
          job_post_id: string
          job_title: string
          kit_open: boolean
          meeting_url: string
          name: string
          scorecard_status: string
          starts_at: string
          status: Database["public"]["Enums"]["scheduled_interview_status"]
        }[]
      }
      lock_my_screening_interview: {
        Args: { p_id: string }
        Returns: {
          accommodation_request: string | null
          applicant_user_id: string | null
          application_id: string
          attempt_granted: boolean
          attempts_used: number
          company_candidate_id: string | null
          company_id: string
          completed_at: string | null
          config_snapshot: Json
          consent_version: string | null
          consented_at: string | null
          created_at: string
          credits_charged: boolean
          credits_cost: number
          deadline_at: string
          deadline_extensions: number
          id: string
          interview_id: string | null
          invited_by: string | null
          invited_via: string
          job_post_id: string
          max_attempts: number
          paused_at: string | null
          reminder_sent_at: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "application_interviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      log_meeting_event: {
        Args: {
          p_actor: string
          p_interview: Database["public"]["Tables"]["scheduled_interviews"]["Row"]
          p_payload?: Json
          p_type: string
        }
        Returns: undefined
      }
      log_screening_event: {
        Args: {
          p_actor: string
          p_interview: Database["public"]["Tables"]["application_interviews"]["Row"]
          p_payload?: Json
          p_type: string
        }
        Returns: undefined
      }
      make_primary_owner: {
        Args: { p_actor_kind?: string; p_user_id: string }
        Returns: Json
      }
      mark_screening_interview_reviewed: {
        Args: { p_id: string }
        Returns: Json
      }
      manage_screening_interview: {
        Args: { p_action: string; p_days?: number; p_id: string }
        Returns: Json
      }
      managed_interview: {
        Args: { p_id: string }
        Returns: {
          application_id: string
          booking_link_sent_at: string | null
          booking_token_expires_at: string | null
          booking_token_hash: string | null
          candidate_is_attendee: boolean
          company_id: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          ends_at: string | null
          id: string
          job_post_id: string
          meeting_url: string | null
          name: string
          organizer_user_id: string | null
          plan_item_id: string | null
          plan_snapshot: Json
          provider_event_id: string | null
          slots_cache: Json | null
          slots_cached_at: string | null
          source: Database["public"]["Enums"]["scheduled_interview_source"]
          stage_id: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["scheduled_interview_status"]
          time_zone: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "scheduled_interviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_interview: {
        Args: { p_id: string; p_status: string }
        Returns: Json
      }
      mark_usage_notified: {
        Args: {
          p_company_id: string
          p_key: string
          p_period_start: string
          p_threshold: number
        }
        Returns: undefined
      }
      match_all_companies: {
        Args: {
          match_count: number
          match_threshold: number
          query_embedding: string
        }
        Returns: {
          id: string
        }[]
      }
      match_all_jobs_test: {
        Args: {
          embedding: string
          match_count: number
          match_threshold: number
          min_created_at: string
        }
        Returns: {
          distance_score: number
          id: string
        }[]
      }
      match_company_candidates: {
        Args: { p_job_id: string; p_limit?: number; p_min_similarity?: number }
        Returns: Json
      }
      match_jobs_for_company_candidate: {
        Args: {
          p_candidate_id: string
          p_limit?: number
          p_min_similarity?: number
        }
        Returns: Json
      }
      match_known_applicants: {
        Args: { p_emails: string[] }
        Returns: {
          email: string
          full_name: string
          user_id: string
        }[]
      }
      match_user_profiles: {
        Args: {
          job_embedding: string
          match_count: number
          match_threshold: number
        }
        Returns: {
          desired_roles: string[]
          experience_years: number
          full_name: string
          similarity_score: number
          top_skills: string[]
          user_id: string
        }[]
      }
      mcp_confirmation_state: {
        Args: { c: Database["public"]["Tables"]["mcp_confirmations"]["Row"] }
        Returns: string
      }
      member_can_view_notes: {
        Args: { p_company_id: string; p_job_post_id: string; p_user_id: string }
        Returns: boolean
      }
      member_display_name: { Args: { p_user_id: string }; Returns: string }
      member_limit_state: {
        Args: { p_actor: string; p_company_id: string; p_key: string }
        Returns: Json
      }
      member_usage: { Args: { p_period_start?: string }; Returns: Json }
      merge_imported_application: {
        Args: { p_direct: string; p_imported: string }
        Returns: string
      }
      move_interview_from_calendar: {
        Args: { p_ends_at: string; p_id: string; p_starts_at: string }
        Returns: Json
      }
      move_keeps_interviews: { Args: never; Returns: boolean }
      my_company_access: { Args: never; Returns: Json }
      my_company_id: { Args: never; Returns: string }
      my_job_ids_with: { Args: { p_key: string }; Returns: string[] }
      my_scheduled_interviews: {
        Args: never
        Returns: {
          application_id: string
          can_reschedule: boolean
          company_name: string
          duration_minutes: number
          ends_at: string
          id: string
          interview_name: string
          job_title: string
          meeting_url: string
          starts_at: string
          status: Database["public"]["Enums"]["scheduled_interview_status"]
        }[]
      }
      my_screening_interviews: {
        Args: never
        Returns: {
          application_id: string
          attempts_used: number
          company_name: string
          competency_names: string[]
          completed_at: string
          consent_version: string
          consented_at: string
          created_at: string
          deadline_at: string
          dismissed: boolean
          duration_minutes: number
          id: string
          interview_id: string
          job_post_id: string
          job_title: string
          max_attempts: number
          paused_at: string | null
          status: string
        }[]
      }
      normalize_all_job_locations_test: {
        Args: { target_ids?: string[] }
        Returns: undefined
      }
      normalize_scorecard_ratings: {
        Args: { p_ratings: Json; p_snapshot: Json }
        Returns: Json
      }
      panel_calendar_status: {
        Args: { p_job_post_id: string; p_user_ids: string[] }
        Returns: {
          status: string
          user_id: string
        }[]
      }
      panel_interview: {
        Args: { p_interview_id: string }
        Returns: {
          application_id: string
          booking_link_sent_at: string | null
          booking_token_expires_at: string | null
          booking_token_hash: string | null
          candidate_is_attendee: boolean
          company_id: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          ends_at: string | null
          id: string
          job_post_id: string
          meeting_url: string | null
          name: string
          organizer_user_id: string | null
          plan_item_id: string | null
          plan_snapshot: Json
          provider_event_id: string | null
          slots_cache: Json | null
          slots_cached_at: string | null
          source: Database["public"]["Enums"]["scheduled_interview_source"]
          stage_id: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["scheduled_interview_status"]
          time_zone: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "scheduled_interviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pipeline_emails_pending: {
        Args: { p_company_id: string }
        Returns: number
      }
      pipeline_kind_for_status: {
        Args: { p_status: Database["public"]["Enums"]["application_status"] }
        Returns: Database["public"]["Enums"]["pipeline_stage_kind"]
      }
      pipeline_switch_in_progress: { Args: never; Returns: boolean }
      plan_item_snapshot: { Args: { p_plan_item_id: string }; Returns: Json }
      queue_interview_calendar_op: {
        Args: { p_event_id?: string; p_interview_id: string; p_op: string }
        Returns: undefined
      }
      queue_profile_refresh: {
        Args: { p_stale_seconds?: number; p_user_id: string }
        Returns: Json
      }
      record_interview: {
        Args: {
          p_application_id: string
          p_duration_minutes?: number
          p_meeting_url?: string
          p_name?: string
          p_panel: string[]
          p_plan_item_id?: string
          p_starts_at: string
        }
        Returns: Json
      }
      record_profile_view: { Args: { p_candidate: string }; Returns: undefined }
      record_screening_consent: {
        Args: { p_id: string; p_version: string }
        Returns: Json
      }
      redact_pii: { Args: { p_text: string }; Returns: string }
      release_free_onboarding_parse: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      release_hold: {
        Args: {
          p_company_id: string
          p_key: string
          p_ref_id: string
          p_ref_type: string
        }
        Returns: boolean
      }
      release_interview_feedback_email: {
        Args: {
          p_claimed_at: string
          p_interview_id: string
          p_kind: string
          p_user_id: string
        }
        Returns: boolean
      }
      release_interview_session: {
        Args: { p_interview_id: string; p_session_id: string }
        Returns: boolean
      }
      release_interviewer_reminder: {
        Args: {
          p_claimed_at: string
          p_interview_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      release_screening_hold: {
        Args: {
          p_interview: Database["public"]["Tables"]["application_interviews"]["Row"]
        }
        Returns: undefined
      }
      remove_company_member: {
        Args: { p_actor_kind?: string; p_user_id: string }
        Returns: Json
      }
      remove_import_row: { Args: { p_row_id: string }; Returns: Json }
      remove_job_post: { Args: { p_job_post_id: string }; Returns: Json }
      rename_pipeline: {
        Args: { p_name: string; p_pipeline_id: string }
        Returns: Json
      }
      renew_scheduling_link: {
        Args: { p_id: string; p_token_hash: string }
        Returns: Json
      }
      reorder_pipeline_stages: { Args: { p_ids: string[] }; Returns: undefined }
      request_screening_accommodation: {
        Args: { p_id: string; p_text: string }
        Returns: Json
      }
      reschedule_by_token: {
        Args: { p_starts_at: string; p_token: string }
        Returns: Json
      }
      reserve_interview_session: {
        Args: { p_interview_id: string; p_reservation_id: string }
        Returns: string
      }
      reserve_screening_attempt: {
        Args: { p_id: string; p_reservation_id: string }
        Returns: Json
      }
      resolve_scheduling_token: { Args: { p_token: string }; Returns: Json }
      restore_job_post: { Args: { p_job_post_id: string }; Returns: Json }
      respond_to_outreach: {
        Args: {
          p_block?: boolean
          p_contact?: string
          p_id: string
          p_note?: string
          p_reason?: string
          p_status: string
        }
        Returns: {
          candidate_contact: string | null
          candidate_note: string | null
          candidate_user_id: string
          company_id: string
          decline_reason: string | null
          expires_at: string
          id: string
          job_post_id: string | null
          message: string
          responded_at: string | null
          sender_name: string | null
          sender_user_id: string | null
          sent_at: string
          source: string
          status: string
          subject: string
        }
        SetofOptions: {
          from: "*"
          to: "candidate_outreach"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resume_batch_destination: {
        Args: {
          p_batch: Database["public"]["Tables"]["candidate_import_batches"]["Row"]
          p_options: Json
        }
        Returns: {
          job_id: string
          list_id: string
          reason: string
        }[]
      }
      resume_batch_for_update: {
        Args: { p_batch_id: string }
        Returns: {
          auto_invite: boolean
          company_id: string
          confirmed_at: string | null
          counts: Json
          created_at: string
          created_by: string | null
          duplicate_action: string
          expires_at: string
          file_name: string | null
          id: string
          job_post_id: string | null
          kind: string
          lawful_basis_attested_at: string | null
          lawful_basis_attested_by: string | null
          lawful_basis_note: string | null
          opened_from: string
          stage_id: string | null
          stage_map: Json | null
          status: string
          talent_list_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "candidate_import_batches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resume_batch_settle: { Args: { p_batch_id: string }; Returns: string }
      resume_sections_public: { Args: { p_content: Json }; Returns: Json }
      retry_import_row: { Args: { p_row_id: string }; Returns: Json }
      return_interview_to_link: {
        Args: { p_id: string; p_reason: string }
        Returns: Json
      }
      revoke_company_invite: {
        Args: { p_actor_kind?: string; p_invite_id: string }
        Returns: Json
      }
      role_grants_json: { Args: { p_role_id: string }; Returns: Json }
      role_limits_json: { Args: { p_role_id: string }; Returns: Json }
      role_snapshot: { Args: { p_role_id: string }; Returns: Json }
      role_within_caller_ceiling: {
        Args: { p_role_id: string }
        Returns: boolean
      }
      rollover_free_periods: { Args: never; Returns: Json }
      rotate_my_scheduling_link: {
        Args: { p_interview_id: string; p_token_hash: string }
        Returns: Json
      }
      run_in_progress: {
        Args: {
          p_started_at: string
          p_status: Database["public"]["Enums"]["job_posting_matching_status"]
          p_timeout_seconds: number
          p_updated_at: string
        }
        Returns: boolean
      }
      salary_text_currency: { Args: { p_text: string }; Returns: string }
      save_careers_page: {
        Args: {
          p_accent_color: string
          p_cover_url: string
          p_links: Json
          p_sections: Json
        }
        Returns: Json
      }
      save_feedback_summary: {
        Args: {
          p_application_id: string
          p_scorecard_ids: string[]
          p_summary: Json
          p_version: string
        }
        Returns: Json
      }
      save_interview_plan: {
        Args: { p_items: Json; p_job_post_id: string }
        Returns: Json
      }
      save_scheduling_slots: {
        Args: { p_id: string; p_slots: Json }
        Returns: undefined
      }
      save_scorecard_draft: {
        Args: {
          p_interview_id: string
          p_overall?: Database["public"]["Enums"]["candidate_rating"]
          p_overall_note?: string
          p_ratings: Json
        }
        Returns: Json
      }
      schedule_company_plan_change: {
        Args: { p_company_id: string; p_tier_slug: string }
        Returns: undefined
      }
      scheduling_link_context: { Args: { p_token: string }; Returns: Json }
      scheduling_link_cutoff: { Args: never; Returns: string }
      scheduling_link_row: {
        Args: { p_lock?: boolean; p_token: string }
        Returns: {
          application_id: string
          booking_link_sent_at: string | null
          booking_token_expires_at: string | null
          booking_token_hash: string | null
          candidate_is_attendee: boolean
          company_id: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          ends_at: string | null
          id: string
          job_post_id: string
          meeting_url: string | null
          name: string
          organizer_user_id: string | null
          plan_item_id: string | null
          plan_snapshot: Json
          provider_event_id: string | null
          slots_cache: Json | null
          slots_cached_at: string | null
          source: Database["public"]["Enums"]["scheduled_interview_source"]
          stage_id: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["scheduled_interview_status"]
          time_zone: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "scheduled_interviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scheduling_link_ttl: { Args: never; Returns: string }
      scheduling_rebook_grace: { Args: never; Returns: string }
      scheduling_slots_ttl: { Args: never; Returns: string }
      scheduling_time_ok: { Args: { p_starts_at: string }; Returns: boolean }
      scheduling_token_hash: { Args: { p_token: string }; Returns: string }
      scorecard_blind_window: { Args: never; Returns: string }
      scorecard_note_edit_window: { Args: never; Returns: string }
      screening_start_refusal: {
        Args: {
          p_row: Database["public"]["Tables"]["application_interviews"]["Row"]
        }
        Returns: string
      }
      screening_turn_counts: {
        Args: { p_turns: Json }
        Returns: Record<string, unknown>
      }
      search_job_companies: {
        Args: { p_limit?: number; p_query?: string }
        Returns: {
          company_name: string
        }[]
      }
      seed_company_roles: { Args: { p_company_id: string }; Returns: undefined }
      seed_default_pipeline: {
        Args: { p_company_id: string }
        Returns: undefined
      }
      seed_default_templates: {
        Args: { p_company_id: string }
        Returns: undefined
      }
      seed_pipeline_stages: {
        Args: { p_pipeline_id: string }
        Returns: undefined
      }
      send_candidate_outreach: {
        Args: {
          p_candidate: string
          p_id: string
          p_job_post: string
          p_message: string
          p_source?: string
          p_subject: string
        }
        Returns: {
          candidate_contact: string | null
          candidate_note: string | null
          candidate_user_id: string
          company_id: string
          decline_reason: string | null
          expires_at: string
          id: string
          job_post_id: string | null
          message: string
          responded_at: string | null
          sender_name: string | null
          sender_user_id: string | null
          sent_at: string
          source: string
          status: string
          subject: string
        }
        SetofOptions: {
          from: "*"
          to: "candidate_outreach"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_job_embedding: {
        Args: { job_row: Database["public"]["Tables"]["all_jobs"]["Row"] }
        Returns: Json
      }
      set_careers_published: { Args: { p_published: boolean }; Returns: Json }
      set_company_cancel_at_period_end: {
        Args: { p_cancel: boolean; p_company_id: string }
        Returns: undefined
      }
      set_company_candidate_resume: {
        Args: {
          p_candidate_id: string
          p_content: Json
          p_fields?: Json
          p_path: string
        }
        Returns: Json
      }
      set_company_member_role: {
        Args: { p_actor_kind?: string; p_role_id: string; p_user_id: string }
        Returns: Json
      }
      set_company_owner: {
        Args: {
          p_actor_kind?: string
          p_is_owner: boolean
          p_role_id?: string
          p_user_id: string
        }
        Returns: Json
      }
      set_company_plan: {
        Args: {
          p_actor?: string
          p_company_id: string
          p_note?: string
          p_tier_slug: string
          p_until: string
        }
        Returns: undefined
      }
      set_default_company_role: {
        Args: { p_actor_kind?: string; p_role_id: string }
        Returns: Json
      }
      set_default_pipeline: { Args: { p_pipeline_id: string }; Returns: Json }
      set_job_pipeline: {
        Args: { p_job_post_id: string; p_mapping?: Json; p_pipeline_id: string }
        Returns: Json
      }
      set_job_post_state: {
        Args: {
          p_actor_kind?: string
          p_job_post_id: string
          p_note?: string
          p_reason?: Database["public"]["Enums"]["job_close_reason"]
          p_to: Database["public"]["Enums"]["job_post_state"]
        }
        Returns: Json
      }
      set_job_post_status: {
        Args: {
          p_job_post_id: string
          p_status: Database["public"]["Enums"]["job_posting_status"]
        }
        Returns: Json
      }
      set_my_display_name: { Args: { p_name: string }; Returns: Json }
      set_primary_resume: {
        Args: { p_resume_id: string; p_user_id: string }
        Returns: Json
      }
      sign: {
        Args: { algorithm?: string; payload: Json; secret: string }
        Returns: string
      }
      slugify_company_name: { Args: { p_name: string }; Returns: string }
      stage_spreadsheet_import: {
        Args: { p_batch_id: string; p_job_id: string; p_rows: Json }
        Returns: Json
      }
      start_candidate_import: {
        Args: { p_file_name?: string; p_kind: string }
        Returns: Json
      }
      start_matching: {
        Args: { p_job_id: string; p_timeout_seconds: number }
        Returns: Json
      }
      start_relevance: {
        Args: { p_timeout_seconds: number; p_user_id: string }
        Returns: Json
      }
      start_resume_import: {
        Args: { p_files: Json; p_job_id: string }
        Returns: Json
      }
      start_screening_attempt: {
        Args: {
          p_id: string
          p_reservation_id: string
          p_voice_session_id: string
        }
        Returns: Json
      }
      submit_resume_batch: {
        Args: { p_batch_id: string; p_options?: Json; p_row_ids: string[] }
        Returns: Json
      }
      submit_scorecard: { Args: { p_interview_id: string }; Returns: Json }
      take_scheduling_link_hit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      talent_list_company: { Args: { p_list_id: string }; Returns: string }
      team_invite_hash: { Args: { p_token: string }; Returns: string }
      top_skills_search: {
        Args: { "": Database["public"]["Tables"]["user_info"]["Row"] }
        Returns: {
          error: true
        } & "the function public.top_skills_search with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      touch_company_membership: { Args: never; Returns: undefined }
      try_cast_double: { Args: { inp: string }; Returns: number }
      try_uuid: { Args: { p_value: string }; Returns: string }
      unassign_job: {
        Args: {
          p_actor_kind?: string
          p_job_post_id: string
          p_user_id: string
        }
        Returns: Json
      }
      unique_careers_slug: {
        Args: { p_base: string; p_company: string }
        Returns: string
      }
      upcoming_interview_count: {
        Args: { p_application_ids: string[] }
        Returns: number
      }
      update_company_candidate: {
        Args: { p_candidate_id: string; p_fields: Json }
        Returns: Json
      }
      update_company_role: {
        Args: {
          p_actor_kind?: string
          p_color?: string
          p_description?: string
          p_grants?: Json
          p_limits?: Json
          p_name?: string
          p_role_id: string
        }
        Returns: Json
      }
      update_company_settings: { Args: { p_settings: Json }; Returns: Json }
      update_import_row: {
        Args: { p_duplicate_action?: string; p_edited: Json; p_row_id: string }
        Returns: Json
      }
      update_interview: {
        Args: {
          p_clear_meeting_url?: boolean
          p_id: string
          p_meeting_url?: string
          p_panel?: string[]
          p_starts_at?: string
        }
        Returns: Json
      }
      url_decode: { Args: { data: string }; Returns: string }
      url_encode: { Args: { data: string }; Returns: string }
      url_host: { Args: { p_url: string }; Returns: string }
      valid_interview_panel: {
        Args: { p_company: string; p_panel: string[] }
        Returns: string[]
      }
      valid_role_limits: { Args: { p_limits: Json }; Returns: boolean }
      verify: {
        Args: { algorithm?: string; secret: string; token: string }
        Returns: {
          header: Json
          payload: Json
          valid: boolean
        }[]
      }
      within_caller_ceiling: {
        Args: { p_company_id: string; p_grants: Json; p_limits: Json }
        Returns: boolean
      }
      work_style_preferences_search: {
        Args: { "": Database["public"]["Tables"]["user_info"]["Row"] }
        Returns: {
          error: true
        } & "the function public.work_style_preferences_search with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      write_company_audit: {
        Args: {
          p_action: string
          p_actor?: string
          p_actor_kind?: string
          p_after: Json
          p_before: Json
          p_company_id: string
          p_target_id: string
          p_target_label: string
          p_target_type: string
        }
        Returns: undefined
      }
      write_role_grants: {
        Args: { p_grants: Json; p_limits: Json; p_role_id: string }
        Returns: undefined
      }
    }
    Enums: {
      application_status:
        | "submitted"
        | "reviewed"
        | "selected"
        | "stand_by"
        | "rejected"
      candidate_rating: "strong_no" | "no" | "yes" | "strong_yes"
      interview_panel_response:
        | "needs_action"
        | "accepted"
        | "declined"
        | "tentative"
      job_close_reason:
        | "cancelled"
        | "deadline"
        | "on_hold_indefinitely"
        | "other"
      job_feedback_vote: "upvote" | "downvote"
      job_post_state:
        | "draft"
        | "pending_approval"
        | "open"
        | "paused"
        | "closed"
        | "filled"
      job_post_visibility: "public" | "link_only"
      job_posting_matching_status:
        | "pending"
        | "progress"
        | "failed"
        | "completed"
      job_posting_status: "active" | "inactive"
      job_type_enum: "Fulltime" | "Intern" | "Contract"
      payment_status: "complete" | "failed" | "pending" | "cancelled"
      permission_scope: "all" | "assigned"
      pipeline_stage_kind:
        | "applied"
        | "screening"
        | "interview"
        | "offer"
        | "hired"
        | "rejected"
        | "on_hold"
      scheduled_interview_source: "booked" | "link" | "manual"
      scheduled_interview_status:
        | "awaiting_candidate"
        | "scheduled"
        | "completed"
        | "cancelled"
        | "no_show"
      screening_recommendation: "strong_yes" | "yes" | "maybe" | "no"
      tracked_application_status:
        | "saved"
        | "applied"
        | "in_review"
        | "interviewing"
        | "offer"
        | "accepted"
        | "rejected"
        | "withdrawn"
        | "ghosted"
      visa_job_postings: "Will Sponsor" | "Not Required" | "Required"
      workplace_type: "onsite" | "hybrid" | "remote"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  pgmq_public: {
    Enums: {},
  },
  public: {
    Enums: {
      application_status: [
        "submitted",
        "reviewed",
        "selected",
        "stand_by",
        "rejected",
      ],
      candidate_rating: ["strong_no", "no", "yes", "strong_yes"],
      interview_panel_response: [
        "needs_action",
        "accepted",
        "declined",
        "tentative",
      ],
      job_close_reason: [
        "cancelled",
        "deadline",
        "on_hold_indefinitely",
        "other",
      ],
      job_feedback_vote: ["upvote", "downvote"],
      job_post_state: [
        "draft",
        "pending_approval",
        "open",
        "paused",
        "closed",
        "filled",
      ],
      job_post_visibility: ["public", "link_only"],
      job_posting_matching_status: [
        "pending",
        "progress",
        "failed",
        "completed",
      ],
      job_posting_status: ["active", "inactive"],
      job_type_enum: ["Fulltime", "Intern", "Contract"],
      payment_status: ["complete", "failed", "pending", "cancelled"],
      permission_scope: ["all", "assigned"],
      pipeline_stage_kind: [
        "applied",
        "screening",
        "interview",
        "offer",
        "hired",
        "rejected",
        "on_hold",
      ],
      scheduled_interview_source: ["booked", "link", "manual"],
      scheduled_interview_status: [
        "awaiting_candidate",
        "scheduled",
        "completed",
        "cancelled",
        "no_show",
      ],
      screening_recommendation: ["strong_yes", "yes", "maybe", "no"],
      tracked_application_status: [
        "saved",
        "applied",
        "in_review",
        "interviewing",
        "offer",
        "accepted",
        "rejected",
        "withdrawn",
        "ghosted",
      ],
      visa_job_postings: ["Will Sponsor", "Not Required", "Required"],
      workplace_type: ["onsite", "hybrid", "remote"],
    },
  },
} as const
