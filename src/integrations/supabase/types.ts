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
      advance_recoveries: {
        Row: {
          advance_id: string
          amount_paise: number
          created_at: string
          employee_id: string
          id: string
          payroll_record_id: string | null
          period_month: number
          period_year: number
          recovered_from: string
        }
        Insert: {
          advance_id: string
          amount_paise: number
          created_at?: string
          employee_id: string
          id?: string
          payroll_record_id?: string | null
          period_month: number
          period_year: number
          recovered_from?: string
        }
        Update: {
          advance_id?: string
          amount_paise?: number
          created_at?: string
          employee_id?: string
          id?: string
          payroll_record_id?: string | null
          period_month?: number
          period_year?: number
          recovered_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "advance_recoveries_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "salary_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advance_recoveries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advance_recoveries_payroll_record_id_fkey"
            columns: ["payroll_record_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
        ]
      }
      annual_appraisals: {
        Row: {
          active_months: number
          appraisal_year: number
          created_at: string
          created_by: string | null
          effective_date: string | null
          eligible: boolean
          employee_id: string
          employment_type_snapshot: string | null
          hr_recorded_at: string | null
          id: string
          increment_amount_paise: number | null
          increment_pct_final: number | null
          kra_summary: Json | null
          leader_approved_at: string | null
          leave_days: number
          manager_submitted_at: string | null
          manager_summary: string | null
          md_override: boolean
          new_ctc_paise: number | null
          previous_ctc_paise: number | null
          recommended_pct: number | null
          rejection_reason: string | null
          self_assessment: string | null
          status: Database["public"]["Enums"]["annual_appraisal_status"]
          tier: Database["public"]["Enums"]["annual_appraisal_tier"] | null
          total_score: number
          updated_at: string
          working_days: number
          yearly_average: number | null
        }
        Insert: {
          active_months?: number
          appraisal_year: number
          created_at?: string
          created_by?: string | null
          effective_date?: string | null
          eligible?: boolean
          employee_id: string
          employment_type_snapshot?: string | null
          hr_recorded_at?: string | null
          id?: string
          increment_amount_paise?: number | null
          increment_pct_final?: number | null
          kra_summary?: Json | null
          leader_approved_at?: string | null
          leave_days?: number
          manager_submitted_at?: string | null
          manager_summary?: string | null
          md_override?: boolean
          new_ctc_paise?: number | null
          previous_ctc_paise?: number | null
          recommended_pct?: number | null
          rejection_reason?: string | null
          self_assessment?: string | null
          status?: Database["public"]["Enums"]["annual_appraisal_status"]
          tier?: Database["public"]["Enums"]["annual_appraisal_tier"] | null
          total_score?: number
          updated_at?: string
          working_days?: number
          yearly_average?: number | null
        }
        Update: {
          active_months?: number
          appraisal_year?: number
          created_at?: string
          created_by?: string | null
          effective_date?: string | null
          eligible?: boolean
          employee_id?: string
          employment_type_snapshot?: string | null
          hr_recorded_at?: string | null
          id?: string
          increment_amount_paise?: number | null
          increment_pct_final?: number | null
          kra_summary?: Json | null
          leader_approved_at?: string | null
          leave_days?: number
          manager_submitted_at?: string | null
          manager_summary?: string | null
          md_override?: boolean
          new_ctc_paise?: number | null
          previous_ctc_paise?: number | null
          recommended_pct?: number | null
          rejection_reason?: string | null
          self_assessment?: string | null
          status?: Database["public"]["Enums"]["annual_appraisal_status"]
          tier?: Database["public"]["Enums"]["annual_appraisal_tier"] | null
          total_score?: number
          updated_at?: string
          working_days?: number
          yearly_average?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "annual_appraisals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      appraisal_badges: {
        Row: {
          code: string
          created_at: string
          description: string
          name: string
          sort_order: number
          unlock_rule: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string
          name: string
          sort_order?: number
          unlock_rule?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          name?: string
          sort_order?: number
          unlock_rule?: string
          updated_at?: string
        }
        Relationships: []
      }
      appraisal_kra_templates: {
        Row: {
          config_json: Json
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          kra_name: string
          role: string
          updated_at: string
          weight: number
        }
        Insert: {
          config_json?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          kra_name: string
          role: string
          updated_at?: string
          weight?: number
        }
        Update: {
          config_json?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          kra_name?: string
          role?: string
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      appraisal_settings: {
        Row: {
          created_at: string
          directive_banner: string
          hike_budget_pct_default: number
          id: boolean
          md_chairman_exempt: boolean
          min_score_full_unlock: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          directive_banner?: string
          hike_budget_pct_default?: number
          id?: boolean
          md_chairman_exempt?: boolean
          min_score_full_unlock?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          directive_banner?: string
          hike_budget_pct_default?: number
          id?: boolean
          md_chairman_exempt?: boolean
          min_score_full_unlock?: number
          updated_at?: string
        }
        Relationships: []
      }
      appraisals: {
        Row: {
          attitude_score: number | null
          created_at: string
          created_by: string | null
          cycle: string
          employee_id: string
          goals: Json
          id: string
          kra_score: number | null
          rating: number | null
          reviewer_id: string | null
          skills_score: number | null
          status: Database["public"]["Enums"]["request_status"]
          summary: string | null
          updated_at: string
        }
        Insert: {
          attitude_score?: number | null
          created_at?: string
          created_by?: string | null
          cycle: string
          employee_id: string
          goals?: Json
          id?: string
          kra_score?: number | null
          rating?: number | null
          reviewer_id?: string | null
          skills_score?: number | null
          status?: Database["public"]["Enums"]["request_status"]
          summary?: string | null
          updated_at?: string
        }
        Update: {
          attitude_score?: number | null
          created_at?: string
          created_by?: string | null
          cycle?: string
          employee_id?: string
          goals?: Json
          id?: string
          kra_score?: number | null
          rating?: number | null
          reviewer_id?: string | null
          skills_score?: number | null
          status?: Database["public"]["Enums"]["request_status"]
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appraisals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appraisals_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      appreciations: {
        Row: {
          approver1_at: string | null
          approver1_user_id: string | null
          approver2_at: string | null
          approver2_user_id: string | null
          category: string
          created_at: string
          created_by: string | null
          employee_id: string
          event_type: string
          id: string
          manager_approval_at: string | null
          manager_approval_user_id: string | null
          nominator_id: string | null
          points: number
          reason: string
          rejected_reason: string | null
          requires_dual_approval: boolean
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        Insert: {
          approver1_at?: string | null
          approver1_user_id?: string | null
          approver2_at?: string | null
          approver2_user_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          event_type?: string
          id?: string
          manager_approval_at?: string | null
          manager_approval_user_id?: string | null
          nominator_id?: string | null
          points: number
          reason: string
          rejected_reason?: string | null
          requires_dual_approval?: boolean
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Update: {
          approver1_at?: string | null
          approver1_user_id?: string | null
          approver2_at?: string | null
          approver2_user_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          event_type?: string
          id?: string
          manager_approval_at?: string | null
          manager_approval_user_id?: string | null
          nominator_id?: string | null
          points?: number
          reason?: string
          rejected_reason?: string | null
          requires_dual_approval?: boolean
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appreciations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appreciations_nominator_id_fkey"
            columns: ["nominator_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_fine_state: {
        Row: {
          created_at: string
          current_fine_level: number
          employee_id: string
          full_day_lop_count: number
          half_day_lop_count: number
          id: string
          last_computed_date: string | null
          late_count: number
          lwi_count: number
          lwi_fine_paise: number
          period_month: number
          period_year: number
          permission_uncomp_count: number
          short_work_count: number
          total_fine_paise: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_fine_level?: number
          employee_id: string
          full_day_lop_count?: number
          half_day_lop_count?: number
          id?: string
          last_computed_date?: string | null
          late_count?: number
          lwi_count?: number
          lwi_fine_paise?: number
          period_month: number
          period_year: number
          permission_uncomp_count?: number
          short_work_count?: number
          total_fine_paise?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_fine_level?: number
          employee_id?: string
          full_day_lop_count?: number
          half_day_lop_count?: number
          id?: string
          last_computed_date?: string | null
          late_count?: number
          lwi_count?: number
          lwi_fine_paise?: number
          period_month?: number
          period_year?: number
          permission_uncomp_count?: number
          short_work_count?: number
          total_fine_paise?: number
          updated_at?: string
        }
        Relationships: []
      }
      attendance_logs: {
        Row: {
          break_minutes: number | null
          check_in: string | null
          check_out: string | null
          created_at: string
          created_by: string | null
          device_id: string | null
          employee_id: string
          id: string
          log_date: string
          notes: string | null
          raw_payload: Json | null
          source: Database["public"]["Enums"]["attendance_source"]
          status: Database["public"]["Enums"]["attendance_status"]
          updated_at: string
          worked_minutes: number | null
        }
        Insert: {
          break_minutes?: number | null
          check_in?: string | null
          check_out?: string | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          employee_id: string
          id?: string
          log_date: string
          notes?: string | null
          raw_payload?: Json | null
          source?: Database["public"]["Enums"]["attendance_source"]
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          worked_minutes?: number | null
        }
        Update: {
          break_minutes?: number | null
          check_in?: string | null
          check_out?: string | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          employee_id?: string
          id?: string
          log_date?: string
          notes?: string | null
          raw_payload?: Json | null
          source?: Database["public"]["Enums"]["attendance_source"]
          status?: Database["public"]["Enums"]["attendance_status"]
          updated_at?: string
          worked_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
        }
        Relationships: []
      }
      biometric_devices: {
        Row: {
          api_key_hash: string
          api_key_prefix: string
          created_at: string
          created_by: string | null
          id: string
          label: string
          last_seen_at: string | null
          last_seen_ip: string | null
          location_id: string | null
          notes: string | null
          serial_number: string
          status: Database["public"]["Enums"]["biometric_device_status"]
          updated_at: string
          vendor: string | null
        }
        Insert: {
          api_key_hash: string
          api_key_prefix: string
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          last_seen_at?: string | null
          last_seen_ip?: string | null
          location_id?: string | null
          notes?: string | null
          serial_number: string
          status?: Database["public"]["Enums"]["biometric_device_status"]
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          api_key_hash?: string
          api_key_prefix?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          last_seen_at?: string | null
          last_seen_ip?: string | null
          location_id?: string | null
          notes?: string | null
          serial_number?: string
          status?: Database["public"]["Enums"]["biometric_device_status"]
          updated_at?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "biometric_devices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      biometric_punches_raw: {
        Row: {
          device_id: string | null
          direction: Database["public"]["Enums"]["biometric_punch_direction"]
          employee_code: string
          employee_id: string | null
          id: string
          process_error: string | null
          processed: boolean
          punch_time: string
          raw_payload: Json | null
          received_at: string
          serial_number: string
        }
        Insert: {
          device_id?: string | null
          direction?: Database["public"]["Enums"]["biometric_punch_direction"]
          employee_code: string
          employee_id?: string | null
          id?: string
          process_error?: string | null
          processed?: boolean
          punch_time: string
          raw_payload?: Json | null
          received_at?: string
          serial_number: string
        }
        Update: {
          device_id?: string | null
          direction?: Database["public"]["Enums"]["biometric_punch_direction"]
          employee_code?: string
          employee_id?: string | null
          id?: string
          process_error?: string | null
          processed?: boolean
          punch_time?: string
          raw_payload?: Json | null
          received_at?: string
          serial_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "biometric_punches_raw_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "biometric_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "biometric_punches_raw_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      bonus_calculations: {
        Row: {
          approved_working_days: number
          confirmed: boolean
          created_at: string
          cycle_id: string
          dirty: boolean
          eligible_months: number
          employee_id: string
          extra_working_days: number
          final_bonus_paise: number
          id: string
          monthly_bonus_value_paise: number
          monthly_salary_paise: number
          recalculated_at: string | null
          status: Database["public"]["Enums"]["bonus_eligibility_status"]
          updated_at: string
        }
        Insert: {
          approved_working_days?: number
          confirmed?: boolean
          created_at?: string
          cycle_id: string
          dirty?: boolean
          eligible_months?: number
          employee_id: string
          extra_working_days?: number
          final_bonus_paise?: number
          id?: string
          monthly_bonus_value_paise?: number
          monthly_salary_paise?: number
          recalculated_at?: string | null
          status?: Database["public"]["Enums"]["bonus_eligibility_status"]
          updated_at?: string
        }
        Update: {
          approved_working_days?: number
          confirmed?: boolean
          created_at?: string
          cycle_id?: string
          dirty?: boolean
          eligible_months?: number
          employee_id?: string
          extra_working_days?: number
          final_bonus_paise?: number
          id?: string
          monthly_bonus_value_paise?: number
          monthly_salary_paise?: number
          recalculated_at?: string | null
          status?: Database["public"]["Enums"]["bonus_eligibility_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bonus_calculations_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "bonus_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonus_calculations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      bonus_cycles: {
        Row: {
          created_at: string
          cycle_end: string
          cycle_start: string
          diwali_date: string
          id: string
          locked_at: string | null
          name: string
          notes: string | null
          status: Database["public"]["Enums"]["bonus_cycle_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          cycle_end: string
          cycle_start: string
          diwali_date: string
          id?: string
          locked_at?: string | null
          name: string
          notes?: string | null
          status?: Database["public"]["Enums"]["bonus_cycle_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          cycle_end?: string
          cycle_start?: string
          diwali_date?: string
          id?: string
          locked_at?: string | null
          name?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["bonus_cycle_status"]
          updated_at?: string
        }
        Relationships: []
      }
      bonus_payouts: {
        Row: {
          amount_paise: number
          created_at: string
          cycle_id: string
          employee_id: string
          id: string
          notes: string | null
          released_at: string
          released_by: string | null
        }
        Insert: {
          amount_paise: number
          created_at?: string
          cycle_id: string
          employee_id: string
          id?: string
          notes?: string | null
          released_at?: string
          released_by?: string | null
        }
        Update: {
          amount_paise?: number
          created_at?: string
          cycle_id?: string
          employee_id?: string
          id?: string
          notes?: string | null
          released_at?: string
          released_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bonus_payouts_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "bonus_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonus_payouts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      bonuses: {
        Row: {
          amount_paise: number
          approver_id: string | null
          awarded_on: string
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          reason: string | null
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        Insert: {
          amount_paise: number
          approver_id?: string | null
          awarded_on?: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          reason?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Update: {
          amount_paise?: number
          approver_id?: string | null
          awarded_on?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          reason?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bonuses_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonuses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      business_functions: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      chat_channels: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string | null
          type: Database["public"]["Enums"]["chat_channel_type"]
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string | null
          type: Database["public"]["Enums"]["chat_channel_type"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string | null
          type?: Database["public"]["Enums"]["chat_channel_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_channels_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_members: {
        Row: {
          channel_id: string
          delivered_at: string
          employee_id: string | null
          id: string
          joined_at: string
          last_read_at: string
          role: Database["public"]["Enums"]["chat_member_role"]
          user_id: string
        }
        Insert: {
          channel_id: string
          delivered_at?: string
          employee_id?: string | null
          id?: string
          joined_at?: string
          last_read_at?: string
          role?: Database["public"]["Enums"]["chat_member_role"]
          user_id: string
        }
        Update: {
          channel_id?: string
          delivered_at?: string
          employee_id?: string | null
          id?: string
          joined_at?: string
          last_read_at?: string
          role?: Database["public"]["Enums"]["chat_member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_members_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_members_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          channel_id: string
          content: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          file_name: string | null
          file_size: number | null
          file_url: string | null
          id: string
          mentions: Json | null
          mime_type: string | null
          reply_to_id: string | null
          sender_employee_id: string | null
          sender_user_id: string
        }
        Insert: {
          channel_id: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          id?: string
          mentions?: Json | null
          mime_type?: string | null
          reply_to_id?: string | null
          sender_employee_id?: string | null
          sender_user_id: string
        }
        Update: {
          channel_id?: string
          content?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          id?: string
          mentions?: Json | null
          mime_type?: string | null
          reply_to_id?: string | null
          sender_employee_id?: string | null
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_employee_id_fkey"
            columns: ["sender_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_27_ledger: {
        Row: {
          created_at: string
          earned_for_month: number
          earned_for_year: number
          employee_id: string
          expires_at: string
          id: string
          updated_at: string
          used_at: string | null
          used_request_id: string | null
        }
        Insert: {
          created_at?: string
          earned_for_month: number
          earned_for_year: number
          employee_id: string
          expires_at: string
          id?: string
          updated_at?: string
          used_at?: string | null
          used_request_id?: string | null
        }
        Update: {
          created_at?: string
          earned_for_month?: number
          earned_for_year?: number
          employee_id?: string
          expires_at?: string
          id?: string
          updated_at?: string
          used_at?: string | null
          used_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_27_ledger_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_27_ledger_used_request_id_fkey"
            columns: ["used_request_id"]
            isOneToOne: false
            referencedRelation: "leave_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      disciplinary_logs: {
        Row: {
          action_taken: string | null
          created_at: string
          created_by: string | null
          description: string
          employee_id: string
          fine_paid: boolean
          fine_paid_at: string | null
          fine_paid_by: string | null
          fine_paise: number
          fine_payment_notes: string | null
          fnf_settlement_id: string | null
          hr_notified_at: string | null
          id: string
          incident_date: string
          is_deleted: boolean
          issued_by: string | null
          level: Database["public"]["Enums"]["disciplinary_level"] | null
          recommended_by: string | null
          severity: Database["public"]["Enums"]["disciplinary_severity"]
          updated_at: string
        }
        Insert: {
          action_taken?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          employee_id: string
          fine_paid?: boolean
          fine_paid_at?: string | null
          fine_paid_by?: string | null
          fine_paise?: number
          fine_payment_notes?: string | null
          fnf_settlement_id?: string | null
          hr_notified_at?: string | null
          id?: string
          incident_date: string
          is_deleted?: boolean
          issued_by?: string | null
          level?: Database["public"]["Enums"]["disciplinary_level"] | null
          recommended_by?: string | null
          severity: Database["public"]["Enums"]["disciplinary_severity"]
          updated_at?: string
        }
        Update: {
          action_taken?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          employee_id?: string
          fine_paid?: boolean
          fine_paid_at?: string | null
          fine_paid_by?: string | null
          fine_paise?: number
          fine_payment_notes?: string | null
          fnf_settlement_id?: string | null
          hr_notified_at?: string | null
          id?: string
          incident_date?: string
          is_deleted?: boolean
          issued_by?: string | null
          level?: Database["public"]["Enums"]["disciplinary_level"] | null
          recommended_by?: string | null
          severity?: Database["public"]["Enums"]["disciplinary_severity"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "disciplinary_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_logs_fnf_settlement_id_fkey"
            columns: ["fnf_settlement_id"]
            isOneToOne: false
            referencedRelation: "salary_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_logs_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_logs_recommended_by_fkey"
            columns: ["recommended_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      duty_roster: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          leave_dates: string[]
          month: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["roster_leave_status"]
          submitted_at: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          leave_dates: string[]
          month: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["roster_leave_status"]
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          leave_dates?: string[]
          month?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["roster_leave_status"]
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "duty_roster_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duty_roster_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_appraisal_badges: {
        Row: {
          awarded_by: string | null
          badge_code: string
          earned_at: string
          employee_id: string
        }
        Insert: {
          awarded_by?: string | null
          badge_code: string
          earned_at?: string
          employee_id: string
        }
        Update: {
          awarded_by?: string | null
          badge_code?: string
          earned_at?: string
          employee_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_appraisal_badges_badge_code_fkey"
            columns: ["badge_code"]
            isOneToOne: false
            referencedRelation: "appraisal_badges"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "employee_appraisal_badges_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_appraisal_state: {
        Row: {
          attitude_score: number
          created_at: string
          employee_id: string
          exempt_flag: boolean
          exempt_reason: string | null
          hike_budget_pct: number | null
          kra_score: number
          last_computed_at: string | null
          overall_score: number
          skills_score: number
          updated_at: string
        }
        Insert: {
          attitude_score?: number
          created_at?: string
          employee_id: string
          exempt_flag?: boolean
          exempt_reason?: string | null
          hike_budget_pct?: number | null
          kra_score?: number
          last_computed_at?: string | null
          overall_score?: number
          skills_score?: number
          updated_at?: string
        }
        Update: {
          attitude_score?: number
          created_at?: string
          employee_id?: string
          exempt_flag?: boolean
          exempt_reason?: string | null
          hike_budget_pct?: number | null
          kra_score?: number
          last_computed_at?: string | null
          overall_score?: number
          skills_score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_appraisal_state_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_badges: {
        Row: {
          badge_code: string
          count: number
          created_at: string
          earned_at: string
          employee_id: string
          id: string
          lost_at: string | null
          meta: Json
          updated_at: string
        }
        Insert: {
          badge_code: string
          count?: number
          created_at?: string
          earned_at?: string
          employee_id: string
          id?: string
          lost_at?: string | null
          meta?: Json
          updated_at?: string
        }
        Update: {
          badge_code?: string
          count?: number
          created_at?: string
          earned_at?: string
          employee_id?: string
          id?: string
          lost_at?: string | null
          meta?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_badges_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_credentials: {
        Row: {
          employee_id: string
          login_password_encrypted: string | null
          pin_encrypted: string | null
          updated_at: string
        }
        Insert: {
          employee_id: string
          login_password_encrypted?: string | null
          pin_encrypted?: string | null
          updated_at?: string
        }
        Update: {
          employee_id?: string
          login_password_encrypted?: string | null
          pin_encrypted?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_credentials_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_payroll_settings: {
        Row: {
          abscond: boolean
          abscond_date: string | null
          account_holder_name: string | null
          account_number_enc: string | null
          bank_amount_paise: number
          bank_branch: string | null
          bank_name: string | null
          cash_amount_paise: number
          created_at: string
          created_by: string | null
          employee_id: string
          esi_auto_calc: boolean
          esi_effective_from: string | null
          esi_effective_to: string | null
          esi_eligibility_override: boolean | null
          esi_employee_pct: number | null
          esi_employer_pct: number | null
          esi_enabled: boolean
          esi_number: string | null
          esi_registration_date: string | null
          esi_remarks: string | null
          id: string
          ifsc_code: string | null
          lock_reason: string | null
          notes: string | null
          payment_mode: Database["public"]["Enums"]["salary_payment_mode"]
          payment_mode_effective_from: string | null
          payment_mode_notes: string | null
          payroll_locked: boolean
          pension_applicable: boolean
          pf_auto_calc: boolean
          pf_effective_from: string | null
          pf_employee_pct: number | null
          pf_employer_pct: number | null
          pf_enabled: boolean
          pf_joining_date: string | null
          pf_number: string | null
          pf_remarks: string | null
          uan_number: string | null
          updated_at: string
          vpf_enabled: boolean
          vpf_pct: number | null
        }
        Insert: {
          abscond?: boolean
          abscond_date?: string | null
          account_holder_name?: string | null
          account_number_enc?: string | null
          bank_amount_paise?: number
          bank_branch?: string | null
          bank_name?: string | null
          cash_amount_paise?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          esi_auto_calc?: boolean
          esi_effective_from?: string | null
          esi_effective_to?: string | null
          esi_eligibility_override?: boolean | null
          esi_employee_pct?: number | null
          esi_employer_pct?: number | null
          esi_enabled?: boolean
          esi_number?: string | null
          esi_registration_date?: string | null
          esi_remarks?: string | null
          id?: string
          ifsc_code?: string | null
          lock_reason?: string | null
          notes?: string | null
          payment_mode?: Database["public"]["Enums"]["salary_payment_mode"]
          payment_mode_effective_from?: string | null
          payment_mode_notes?: string | null
          payroll_locked?: boolean
          pension_applicable?: boolean
          pf_auto_calc?: boolean
          pf_effective_from?: string | null
          pf_employee_pct?: number | null
          pf_employer_pct?: number | null
          pf_enabled?: boolean
          pf_joining_date?: string | null
          pf_number?: string | null
          pf_remarks?: string | null
          uan_number?: string | null
          updated_at?: string
          vpf_enabled?: boolean
          vpf_pct?: number | null
        }
        Update: {
          abscond?: boolean
          abscond_date?: string | null
          account_holder_name?: string | null
          account_number_enc?: string | null
          bank_amount_paise?: number
          bank_branch?: string | null
          bank_name?: string | null
          cash_amount_paise?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          esi_auto_calc?: boolean
          esi_effective_from?: string | null
          esi_effective_to?: string | null
          esi_eligibility_override?: boolean | null
          esi_employee_pct?: number | null
          esi_employer_pct?: number | null
          esi_enabled?: boolean
          esi_number?: string | null
          esi_registration_date?: string | null
          esi_remarks?: string | null
          id?: string
          ifsc_code?: string | null
          lock_reason?: string | null
          notes?: string | null
          payment_mode?: Database["public"]["Enums"]["salary_payment_mode"]
          payment_mode_effective_from?: string | null
          payment_mode_notes?: string | null
          payroll_locked?: boolean
          pension_applicable?: boolean
          pf_auto_calc?: boolean
          pf_effective_from?: string | null
          pf_employee_pct?: number | null
          pf_employer_pct?: number | null
          pf_enabled?: boolean
          pf_joining_date?: string | null
          pf_number?: string | null
          pf_remarks?: string | null
          uan_number?: string | null
          updated_at?: string
          vpf_enabled?: boolean
          vpf_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_payroll_settings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_shifts: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          employee_id: string
          id: string
          shift_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from: string
          effective_to?: string | null
          employee_id: string
          id?: string
          shift_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          employee_id?: string
          id?: string
          shift_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_shifts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_shifts_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          biometric_user_id: string | null
          business_function_id: string | null
          code_login_enabled: boolean
          code_login_user_id: string | null
          created_at: string
          created_by: string | null
          ctc_paise: number | null
          date_of_birth: string | null
          date_of_exit: string | null
          date_of_joining: string
          designation: string | null
          email: string | null
          employee_code: string
          employee_segment: Database["public"]["Enums"]["employee_segment"]
          employment_type: Database["public"]["Enums"]["employment_type"]
          first_name: string
          id: string
          intended_role: Database["public"]["Enums"]["app_role"] | null
          is_deleted: boolean
          is_legacy_employee: boolean
          last_name: string
          lifecycle_stage: Database["public"]["Enums"]["employee_lifecycle_stage"]
          location_id: string | null
          login_password_set_at: string | null
          login_password_set_by: string | null
          metadata: Json
          must_change_password: boolean
          observation_status: Database["public"]["Enums"]["observation_status"]
          observation_until: string | null
          off_preference: Database["public"]["Enums"]["off_preference"] | null
          phone: string | null
          pin_set_at: string | null
          pin_set_by: string | null
          policy_type: Database["public"]["Enums"]["policy_type"]
          probation_end_date: string | null
          rejected_at: string | null
          rejection_reason_text: string | null
          religion: Database["public"]["Enums"]["religion"] | null
          reporting_manager_id: string | null
          scheduled_deletion_at: string | null
          status: Database["public"]["Enums"]["employment_status"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          biometric_user_id?: string | null
          business_function_id?: string | null
          code_login_enabled?: boolean
          code_login_user_id?: string | null
          created_at?: string
          created_by?: string | null
          ctc_paise?: number | null
          date_of_birth?: string | null
          date_of_exit?: string | null
          date_of_joining: string
          designation?: string | null
          email?: string | null
          employee_code: string
          employee_segment?: Database["public"]["Enums"]["employee_segment"]
          employment_type?: Database["public"]["Enums"]["employment_type"]
          first_name: string
          id?: string
          intended_role?: Database["public"]["Enums"]["app_role"] | null
          is_deleted?: boolean
          is_legacy_employee?: boolean
          last_name: string
          lifecycle_stage?: Database["public"]["Enums"]["employee_lifecycle_stage"]
          location_id?: string | null
          login_password_set_at?: string | null
          login_password_set_by?: string | null
          metadata?: Json
          must_change_password?: boolean
          observation_status?: Database["public"]["Enums"]["observation_status"]
          observation_until?: string | null
          off_preference?: Database["public"]["Enums"]["off_preference"] | null
          phone?: string | null
          pin_set_at?: string | null
          pin_set_by?: string | null
          policy_type?: Database["public"]["Enums"]["policy_type"]
          probation_end_date?: string | null
          rejected_at?: string | null
          rejection_reason_text?: string | null
          religion?: Database["public"]["Enums"]["religion"] | null
          reporting_manager_id?: string | null
          scheduled_deletion_at?: string | null
          status?: Database["public"]["Enums"]["employment_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          biometric_user_id?: string | null
          business_function_id?: string | null
          code_login_enabled?: boolean
          code_login_user_id?: string | null
          created_at?: string
          created_by?: string | null
          ctc_paise?: number | null
          date_of_birth?: string | null
          date_of_exit?: string | null
          date_of_joining?: string
          designation?: string | null
          email?: string | null
          employee_code?: string
          employee_segment?: Database["public"]["Enums"]["employee_segment"]
          employment_type?: Database["public"]["Enums"]["employment_type"]
          first_name?: string
          id?: string
          intended_role?: Database["public"]["Enums"]["app_role"] | null
          is_deleted?: boolean
          is_legacy_employee?: boolean
          last_name?: string
          lifecycle_stage?: Database["public"]["Enums"]["employee_lifecycle_stage"]
          location_id?: string | null
          login_password_set_at?: string | null
          login_password_set_by?: string | null
          metadata?: Json
          must_change_password?: boolean
          observation_status?: Database["public"]["Enums"]["observation_status"]
          observation_until?: string | null
          off_preference?: Database["public"]["Enums"]["off_preference"] | null
          phone?: string | null
          pin_set_at?: string | null
          pin_set_by?: string | null
          policy_type?: Database["public"]["Enums"]["policy_type"]
          probation_end_date?: string | null
          rejected_at?: string | null
          rejection_reason_text?: string | null
          religion?: Database["public"]["Enums"]["religion"] | null
          reporting_manager_id?: string | null
          scheduled_deletion_at?: string | null
          status?: Database["public"]["Enums"]["employment_status"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_business_function_id_fkey"
            columns: ["business_function_id"]
            isOneToOne: false
            referencedRelation: "business_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_reporting_manager_id_fkey"
            columns: ["reporting_manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_approvals: {
        Row: {
          approver_user_id: string | null
          comments: string | null
          decided_at: string
          decision: Database["public"]["Enums"]["exit_approval_decision"]
          exit_id: string
          id: string
          stage: string
        }
        Insert: {
          approver_user_id?: string | null
          comments?: string | null
          decided_at?: string
          decision: Database["public"]["Enums"]["exit_approval_decision"]
          exit_id: string
          id?: string
          stage: string
        }
        Update: {
          approver_user_id?: string | null
          comments?: string | null
          decided_at?: string
          decision?: Database["public"]["Enums"]["exit_approval_decision"]
          exit_id?: string
          id?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_approvals_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_assets: {
        Row: {
          added_by: string | null
          asset_type: string
          condition: Database["public"]["Enums"]["asset_condition"]
          created_at: string
          damage_notes: string | null
          description: string | null
          exit_id: string
          expected_return_date: string | null
          id: string
          issued_date: string | null
          recovery_amount_paise: number
          returned_date: string | null
          updated_at: string
          waived: boolean
        }
        Insert: {
          added_by?: string | null
          asset_type: string
          condition?: Database["public"]["Enums"]["asset_condition"]
          created_at?: string
          damage_notes?: string | null
          description?: string | null
          exit_id: string
          expected_return_date?: string | null
          id?: string
          issued_date?: string | null
          recovery_amount_paise?: number
          returned_date?: string | null
          updated_at?: string
          waived?: boolean
        }
        Update: {
          added_by?: string | null
          asset_type?: string
          condition?: Database["public"]["Enums"]["asset_condition"]
          created_at?: string
          damage_notes?: string | null
          description?: string | null
          exit_id?: string
          expected_return_date?: string | null
          id?: string
          issued_date?: string | null
          recovery_amount_paise?: number
          returned_date?: string | null
          updated_at?: string
          waived?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "exit_assets_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_audit_log: {
        Row: {
          action: string
          actor: string | null
          after_val: Json | null
          before_val: Json | null
          created_at: string
          exit_id: string | null
          id: string
          ip: string | null
          reason: string | null
        }
        Insert: {
          action: string
          actor?: string | null
          after_val?: Json | null
          before_val?: Json | null
          created_at?: string
          exit_id?: string | null
          id?: string
          ip?: string | null
          reason?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          after_val?: Json | null
          before_val?: Json | null
          created_at?: string
          exit_id?: string | null
          id?: string
          ip?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exit_audit_log_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_checklist_items: {
        Row: {
          code: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          exit_id: string
          id: string
          label: string
          notes: string | null
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          exit_id: string
          id?: string
          label: string
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          exit_id?: string
          id?: string
          label?: string
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_checklist_items_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_clearances: {
        Row: {
          cleared_at: string | null
          cleared_by: string | null
          created_at: string
          dept: Database["public"]["Enums"]["clearance_dept"]
          exit_id: string
          id: string
          notes: string | null
          owner_user_id: string | null
          status: Database["public"]["Enums"]["clearance_status"]
          updated_at: string
        }
        Insert: {
          cleared_at?: string | null
          cleared_by?: string | null
          created_at?: string
          dept: Database["public"]["Enums"]["clearance_dept"]
          exit_id: string
          id?: string
          notes?: string | null
          owner_user_id?: string | null
          status?: Database["public"]["Enums"]["clearance_status"]
          updated_at?: string
        }
        Update: {
          cleared_at?: string | null
          cleared_by?: string | null
          created_at?: string
          dept?: Database["public"]["Enums"]["clearance_dept"]
          exit_id?: string
          id?: string
          notes?: string | null
          owner_user_id?: string | null
          status?: Database["public"]["Enums"]["clearance_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_clearances_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_documents_uploaded: {
        Row: {
          exit_id: string
          id: string
          kind: string
          storage_path: string
          uploaded_at: string
          uploaded_by: string | null
        }
        Insert: {
          exit_id: string
          id?: string
          kind: string
          storage_path: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          exit_id?: string
          id?: string
          kind?: string
          storage_path?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exit_documents_uploaded_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_fnf: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          computed_at: string | null
          computed_by: string | null
          created_at: string
          exit_id: string
          id: string
          net_paise: number
          paid_at: string | null
          payment_ref: string | null
          snapshot: Json | null
          status: Database["public"]["Enums"]["fnf_status"]
          total_earnings_paise: number
          total_recoveries_paise: number
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          computed_at?: string | null
          computed_by?: string | null
          created_at?: string
          exit_id: string
          id?: string
          net_paise?: number
          paid_at?: string | null
          payment_ref?: string | null
          snapshot?: Json | null
          status?: Database["public"]["Enums"]["fnf_status"]
          total_earnings_paise?: number
          total_recoveries_paise?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          computed_at?: string | null
          computed_by?: string | null
          created_at?: string
          exit_id?: string
          id?: string
          net_paise?: number
          paid_at?: string | null
          payment_ref?: string | null
          snapshot?: Json | null
          status?: Database["public"]["Enums"]["fnf_status"]
          total_earnings_paise?: number
          total_recoveries_paise?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_fnf_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: true
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_fnf_lines: {
        Row: {
          amount_paise: number
          code: string
          created_at: string
          editable_by_hr: boolean
          fnf_id: string
          id: string
          kind: Database["public"]["Enums"]["fnf_line_kind"]
          label: string
          source: string | null
          source_ref_id: string | null
        }
        Insert: {
          amount_paise?: number
          code: string
          created_at?: string
          editable_by_hr?: boolean
          fnf_id: string
          id?: string
          kind: Database["public"]["Enums"]["fnf_line_kind"]
          label: string
          source?: string | null
          source_ref_id?: string | null
        }
        Update: {
          amount_paise?: number
          code?: string
          created_at?: string
          editable_by_hr?: boolean
          fnf_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["fnf_line_kind"]
          label?: string
          source?: string | null
          source_ref_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exit_fnf_lines_fnf_id_fkey"
            columns: ["fnf_id"]
            isOneToOne: false
            referencedRelation: "exit_fnf"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_interviews: {
        Row: {
          created_at: string
          exit_id: string
          id: string
          responses: Json
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          exit_id: string
          id?: string
          responses?: Json
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          exit_id?: string
          id?: string
          responses?: Json
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_interviews_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: true
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_letters: {
        Row: {
          exit_id: string
          generated_at: string
          generated_by: string | null
          html_content: string | null
          id: string
          letter_kind: Database["public"]["Enums"]["exit_letter_kind"]
          signed_at: string | null
          storage_path: string | null
          version: number
        }
        Insert: {
          exit_id: string
          generated_at?: string
          generated_by?: string | null
          html_content?: string | null
          id?: string
          letter_kind: Database["public"]["Enums"]["exit_letter_kind"]
          signed_at?: string | null
          storage_path?: string | null
          version?: number
        }
        Update: {
          exit_id?: string
          generated_at?: string
          generated_by?: string | null
          html_content?: string | null
          id?: string
          letter_kind?: Database["public"]["Enums"]["exit_letter_kind"]
          signed_at?: string | null
          storage_path?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "exit_letters_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_requests: {
        Row: {
          actual_lwd: string | null
          caution_deposit_forfeited: boolean
          checklist_completed_at: string | null
          created_at: string
          current_stage: string | null
          eligibility_override_reason: string | null
          employee_id: string
          exit_type: Database["public"]["Enums"]["exit_type"]
          experience_letter_blocked_reason: string | null
          experience_letter_eligible: boolean | null
          gate1_approver_id: string | null
          gate1_confirmed_lwd: string | null
          gate1_decided_at: string | null
          gate1_decided_by: string | null
          gate1_note: string | null
          gate1_status: string
          gate2_completed_at: string | null
          gate2_hr_user_id: string | null
          gate2_started_at: string | null
          id: string
          initiated_by_role: string | null
          initiated_by_user_id: string | null
          is_probation: boolean
          notice_days_required: number
          notice_days_served: number
          reason: string | null
          remarks: string | null
          requested_lwd: string | null
          resignation_date: string | null
          status: Database["public"]["Enums"]["exit_status"]
          updated_at: string
        }
        Insert: {
          actual_lwd?: string | null
          caution_deposit_forfeited?: boolean
          checklist_completed_at?: string | null
          created_at?: string
          current_stage?: string | null
          eligibility_override_reason?: string | null
          employee_id: string
          exit_type: Database["public"]["Enums"]["exit_type"]
          experience_letter_blocked_reason?: string | null
          experience_letter_eligible?: boolean | null
          gate1_approver_id?: string | null
          gate1_confirmed_lwd?: string | null
          gate1_decided_at?: string | null
          gate1_decided_by?: string | null
          gate1_note?: string | null
          gate1_status?: string
          gate2_completed_at?: string | null
          gate2_hr_user_id?: string | null
          gate2_started_at?: string | null
          id?: string
          initiated_by_role?: string | null
          initiated_by_user_id?: string | null
          is_probation?: boolean
          notice_days_required?: number
          notice_days_served?: number
          reason?: string | null
          remarks?: string | null
          requested_lwd?: string | null
          resignation_date?: string | null
          status?: Database["public"]["Enums"]["exit_status"]
          updated_at?: string
        }
        Update: {
          actual_lwd?: string | null
          caution_deposit_forfeited?: boolean
          checklist_completed_at?: string | null
          created_at?: string
          current_stage?: string | null
          eligibility_override_reason?: string | null
          employee_id?: string
          exit_type?: Database["public"]["Enums"]["exit_type"]
          experience_letter_blocked_reason?: string | null
          experience_letter_eligible?: boolean | null
          gate1_approver_id?: string | null
          gate1_confirmed_lwd?: string | null
          gate1_decided_at?: string | null
          gate1_decided_by?: string | null
          gate1_note?: string | null
          gate1_status?: string
          gate2_completed_at?: string | null
          gate2_hr_user_id?: string | null
          gate2_started_at?: string | null
          id?: string
          initiated_by_role?: string | null
          initiated_by_user_id?: string | null
          is_probation?: boolean
          notice_days_required?: number
          notice_days_served?: number
          reason?: string | null
          remarks?: string | null
          requested_lwd?: string | null
          resignation_date?: string | null
          status?: Database["public"]["Enums"]["exit_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exit_requests_gate1_approver_id_fkey"
            columns: ["gate1_approver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      face_attendance_logs: {
        Row: {
          confidence_score: number | null
          created_at: string
          device_info: string | null
          employee_id: string
          face_snapshot_path: string | null
          id: string
          latitude: number | null
          location_label: string | null
          longitude: number | null
          punch_type: string
          punched_at: string
        }
        Insert: {
          confidence_score?: number | null
          created_at?: string
          device_info?: string | null
          employee_id: string
          face_snapshot_path?: string | null
          id?: string
          latitude?: number | null
          location_label?: string | null
          longitude?: number | null
          punch_type: string
          punched_at?: string
        }
        Update: {
          confidence_score?: number | null
          created_at?: string
          device_info?: string | null
          employee_id?: string
          face_snapshot_path?: string | null
          id?: string
          latitude?: number | null
          location_label?: string | null
          longitude?: number | null
          punch_type?: string
          punched_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "face_attendance_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      face_descriptors: {
        Row: {
          created_at: string
          descriptor: number[]
          employee_id: string
          id: string
          photo_path: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          descriptor: number[]
          employee_id: string
          id?: string
          photo_path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descriptor?: number[]
          employee_id?: string
          id?: string
          photo_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "face_descriptors_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      festival_catalog: {
        Row: {
          created_at: string
          created_by: string | null
          festival_date: string
          id: string
          name: string
          notes: string | null
          religion: Database["public"]["Enums"]["religion"]
          updated_at: string
          year: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          festival_date: string
          id?: string
          name: string
          notes?: string | null
          religion: Database["public"]["Enums"]["religion"]
          updated_at?: string
          year?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          festival_date?: string
          id?: string
          name?: string
          notes?: string | null
          religion?: Database["public"]["Enums"]["religion"]
          updated_at?: string
          year?: number | null
        }
        Relationships: []
      }
      goals: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          progress_pct: number
          start_date: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          progress_pct?: number
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          progress_pct?: number
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      handbook_acknowledgements: {
        Row: {
          employee_id: string
          id: string
          ip_hash: string | null
          language: Database["public"]["Enums"]["handbook_language"]
          signature_svg: string | null
          signed_at: string
          signed_name: string
          user_agent: string | null
          version_id: string
        }
        Insert: {
          employee_id: string
          id?: string
          ip_hash?: string | null
          language: Database["public"]["Enums"]["handbook_language"]
          signature_svg?: string | null
          signed_at?: string
          signed_name: string
          user_agent?: string | null
          version_id: string
        }
        Update: {
          employee_id?: string
          id?: string
          ip_hash?: string | null
          language?: Database["public"]["Enums"]["handbook_language"]
          signature_svg?: string | null
          signed_at?: string
          signed_name?: string
          user_agent?: string | null
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "handbook_acknowledgements_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handbook_acknowledgements_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "handbook_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      handbook_versions: {
        Row: {
          change_summary: string | null
          created_at: string
          created_by: string | null
          html_path: string | null
          id: string
          language: Database["public"]["Enums"]["handbook_language"]
          page_count: number | null
          published_at: string | null
          source_kind: Database["public"]["Enums"]["handbook_source_kind"]
          status: Database["public"]["Enums"]["handbook_status"]
          storage_path: string
          updated_at: string
          version_label: string
        }
        Insert: {
          change_summary?: string | null
          created_at?: string
          created_by?: string | null
          html_path?: string | null
          id?: string
          language?: Database["public"]["Enums"]["handbook_language"]
          page_count?: number | null
          published_at?: string | null
          source_kind: Database["public"]["Enums"]["handbook_source_kind"]
          status?: Database["public"]["Enums"]["handbook_status"]
          storage_path: string
          updated_at?: string
          version_label: string
        }
        Update: {
          change_summary?: string | null
          created_at?: string
          created_by?: string | null
          html_path?: string | null
          id?: string
          language?: Database["public"]["Enums"]["handbook_language"]
          page_count?: number | null
          published_at?: string | null
          source_kind?: Database["public"]["Enums"]["handbook_source_kind"]
          status?: Database["public"]["Enums"]["handbook_status"]
          storage_path?: string
          updated_at?: string
          version_label?: string
        }
        Relationships: []
      }
      helpdesk_approvals: {
        Row: {
          approver_user_id: string | null
          created_at: string
          decided_at: string | null
          gate: Database["public"]["Enums"]["helpdesk_approval_gate"]
          id: string
          remarks: string | null
          sort_order: number
          status: Database["public"]["Enums"]["helpdesk_approval_status"]
          ticket_id: string
        }
        Insert: {
          approver_user_id?: string | null
          created_at?: string
          decided_at?: string | null
          gate: Database["public"]["Enums"]["helpdesk_approval_gate"]
          id?: string
          remarks?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["helpdesk_approval_status"]
          ticket_id: string
        }
        Update: {
          approver_user_id?: string | null
          created_at?: string
          decided_at?: string | null
          gate?: Database["public"]["Enums"]["helpdesk_approval_gate"]
          id?: string
          remarks?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["helpdesk_approval_status"]
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_approvals_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_attachments: {
        Row: {
          created_at: string
          filename: string
          id: string
          is_internal: boolean
          mime: string | null
          size_bytes: number | null
          storage_path: string
          ticket_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          filename: string
          id?: string
          is_internal?: boolean
          mime?: string | null
          size_bytes?: number | null
          storage_path: string
          ticket_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          filename?: string
          id?: string
          is_internal?: boolean
          mime?: string | null
          size_bytes?: number | null
          storage_path?: string
          ticket_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_categories: {
        Row: {
          active: boolean
          created_at: string
          default_assignee_role: Database["public"]["Enums"]["app_role"] | null
          default_priority: Database["public"]["Enums"]["helpdesk_priority"]
          department: string | null
          id: string
          is_exit_category: boolean
          name: string
          parent_id: string | null
          requires_two_gate: boolean
          sla_escalation_min: number
          sla_resolution_min: number
          sla_response_min: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          default_assignee_role?: Database["public"]["Enums"]["app_role"] | null
          default_priority?: Database["public"]["Enums"]["helpdesk_priority"]
          department?: string | null
          id?: string
          is_exit_category?: boolean
          name: string
          parent_id?: string | null
          requires_two_gate?: boolean
          sla_escalation_min?: number
          sla_resolution_min?: number
          sla_response_min?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          default_assignee_role?: Database["public"]["Enums"]["app_role"] | null
          default_priority?: Database["public"]["Enums"]["helpdesk_priority"]
          department?: string | null
          id?: string
          is_exit_category?: boolean
          name?: string
          parent_id?: string | null
          requires_two_gate?: boolean
          sla_escalation_min?: number
          sla_resolution_min?: number
          sla_response_min?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_comments: {
        Row: {
          author_user_id: string | null
          body: string
          created_at: string
          id: string
          is_internal: boolean
          ticket_id: string
        }
        Insert: {
          author_user_id?: string | null
          body: string
          created_at?: string
          id?: string
          is_internal?: boolean
          ticket_id: string
        }
        Update: {
          author_user_id?: string | null
          body?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          event_type: Database["public"]["Enums"]["helpdesk_event_type"]
          from_value: string | null
          id: string
          ip: unknown
          note: string | null
          ticket_id: string
          to_value: string | null
          user_agent: string | null
        }
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          event_type: Database["public"]["Enums"]["helpdesk_event_type"]
          from_value?: string | null
          id?: string
          ip?: unknown
          note?: string | null
          ticket_id: string
          to_value?: string | null
          user_agent?: string | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          event_type?: Database["public"]["Enums"]["helpdesk_event_type"]
          from_value?: string | null
          id?: string
          ip?: unknown
          note?: string | null
          ticket_id?: string
          to_value?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_events_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_ratings: {
        Row: {
          created_at: string
          employee_id: string
          feedback: string | null
          id: string
          score: number
          ticket_id: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          feedback?: string | null
          id?: string
          score: number
          ticket_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          feedback?: string | null
          id?: string
          score?: number
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_ratings_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_ratings_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "helpdesk_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      helpdesk_sla_policies: {
        Row: {
          escalation_min: number
          priority: Database["public"]["Enums"]["helpdesk_priority"]
          resolution_min: number
          response_min: number
          updated_at: string
        }
        Insert: {
          escalation_min: number
          priority: Database["public"]["Enums"]["helpdesk_priority"]
          resolution_min: number
          response_min: number
          updated_at?: string
        }
        Update: {
          escalation_min?: number
          priority?: Database["public"]["Enums"]["helpdesk_priority"]
          resolution_min?: number
          response_min?: number
          updated_at?: string
        }
        Relationships: []
      }
      helpdesk_statuses: {
        Row: {
          active: boolean
          code: string
          color: string
          created_at: string
          is_terminal: boolean
          label: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          code: string
          color?: string
          created_at?: string
          is_terminal?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          code?: string
          color?: string
          created_at?: string
          is_terminal?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      helpdesk_tickets: {
        Row: {
          assigned_department: string | null
          assigned_to_employee_id: string | null
          assigned_to_user_id: string | null
          branch_location_id: string | null
          category: Database["public"]["Enums"]["ticket_category"]
          category_id: string | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          escalated_at: string | null
          escalation_level: number
          first_response_at: string | null
          id: string
          is_exit_ticket: boolean
          priority: Database["public"]["Enums"]["helpdesk_priority"]
          raised_by_employee_id: string
          rating: number | null
          rating_feedback: string | null
          reopened_count: number
          resolved_at: string | null
          sla_breached: boolean
          sla_first_response_by: string | null
          sla_resolution_by: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          status_code: string | null
          subcategory_id: string | null
          subject: string
          ticket_code: string | null
          updated_at: string
        }
        Insert: {
          assigned_department?: string | null
          assigned_to_employee_id?: string | null
          assigned_to_user_id?: string | null
          branch_location_id?: string | null
          category: Database["public"]["Enums"]["ticket_category"]
          category_id?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          escalated_at?: string | null
          escalation_level?: number
          first_response_at?: string | null
          id?: string
          is_exit_ticket?: boolean
          priority?: Database["public"]["Enums"]["helpdesk_priority"]
          raised_by_employee_id: string
          rating?: number | null
          rating_feedback?: string | null
          reopened_count?: number
          resolved_at?: string | null
          sla_breached?: boolean
          sla_first_response_by?: string | null
          sla_resolution_by?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          status_code?: string | null
          subcategory_id?: string | null
          subject: string
          ticket_code?: string | null
          updated_at?: string
        }
        Update: {
          assigned_department?: string | null
          assigned_to_employee_id?: string | null
          assigned_to_user_id?: string | null
          branch_location_id?: string | null
          category?: Database["public"]["Enums"]["ticket_category"]
          category_id?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          escalated_at?: string | null
          escalation_level?: number
          first_response_at?: string | null
          id?: string
          is_exit_ticket?: boolean
          priority?: Database["public"]["Enums"]["helpdesk_priority"]
          raised_by_employee_id?: string
          rating?: number | null
          rating_feedback?: string | null
          reopened_count?: number
          resolved_at?: string | null
          sla_breached?: boolean
          sla_first_response_by?: string | null
          sla_resolution_by?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          status_code?: string | null
          subcategory_id?: string | null
          subject?: string
          ticket_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "helpdesk_tickets_assigned_to_employee_id_fkey"
            columns: ["assigned_to_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_tickets_branch_location_id_fkey"
            columns: ["branch_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_tickets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_tickets_raised_by_employee_id_fkey"
            columns: ["raised_by_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helpdesk_tickets_status_code_fkey"
            columns: ["status_code"]
            isOneToOne: false
            referencedRelation: "helpdesk_statuses"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "helpdesk_tickets_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "helpdesk_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_exceptions: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          created_at: string
          days_flagged: number
          employee_id: string
          flag_type: string
          id: string
          metric: Json
          notes: string | null
          outlet_id: string | null
          period_end: string
          period_start: string
          status: string
          updated_at: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          days_flagged?: number
          employee_id: string
          flag_type: string
          id?: string
          metric?: Json
          notes?: string | null
          outlet_id?: string | null
          period_end: string
          period_start: string
          status?: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          days_flagged?: number
          employee_id?: string
          flag_type?: string
          id?: string
          metric?: Json
          notes?: string | null
          outlet_id?: string | null
          period_end?: string
          period_start?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_exceptions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_exceptions_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_letters: {
        Row: {
          body_html: string | null
          created_at: string
          employee_id: string
          generated_by: string | null
          id: string
          letter_number: string
          letter_type: Database["public"]["Enums"]["hr_letter_type"]
          linked_bond_id: string | null
          metadata: Json
          pdf_path: string | null
          qr_token: string | null
          signed_at: string | null
          signed_path: string | null
          status: Database["public"]["Enums"]["hr_letter_status"]
          title: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          body_html?: string | null
          created_at?: string
          employee_id: string
          generated_by?: string | null
          id?: string
          letter_number: string
          letter_type: Database["public"]["Enums"]["hr_letter_type"]
          linked_bond_id?: string | null
          metadata?: Json
          pdf_path?: string | null
          qr_token?: string | null
          signed_at?: string | null
          signed_path?: string | null
          status?: Database["public"]["Enums"]["hr_letter_status"]
          title: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          body_html?: string | null
          created_at?: string
          employee_id?: string
          generated_by?: string | null
          id?: string
          letter_number?: string
          letter_type?: Database["public"]["Enums"]["hr_letter_type"]
          linked_bond_id?: string | null
          metadata?: Json
          pdf_path?: string | null
          qr_token?: string | null
          signed_at?: string | null
          signed_path?: string | null
          status?: Database["public"]["Enums"]["hr_letter_status"]
          title?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_letters_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_letters_linked_bond_id_fkey"
            columns: ["linked_bond_id"]
            isOneToOne: false
            referencedRelation: "joining_bonds"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_config: {
        Row: {
          config_json: Json
          created_at: string
          created_by: string | null
          id: string
          instance_label: string | null
          is_active: boolean
          last_sync_at: string | null
          last_sync_error: string | null
          last_sync_status: string | null
          location_id: string | null
          service_name: Database["public"]["Enums"]["integration_service"]
          updated_at: string
        }
        Insert: {
          config_json?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          instance_label?: string | null
          is_active?: boolean
          last_sync_at?: string | null
          last_sync_error?: string | null
          last_sync_status?: string | null
          location_id?: string | null
          service_name: Database["public"]["Enums"]["integration_service"]
          updated_at?: string
        }
        Update: {
          config_json?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          instance_label?: string | null
          is_active?: boolean
          last_sync_at?: string | null
          last_sync_error?: string | null
          last_sync_status?: string | null
          location_id?: string | null
          service_name?: Database["public"]["Enums"]["integration_service"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_config_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      joining_bond_events: {
        Row: {
          actor: string | null
          bond_id: string
          created_at: string
          device: string | null
          employee_id: string
          event_type: Database["public"]["Enums"]["joining_bond_event_type"]
          id: string
          ip: string | null
          new_status: string | null
          old_status: string | null
          payload: Json
          reason: string | null
        }
        Insert: {
          actor?: string | null
          bond_id: string
          created_at?: string
          device?: string | null
          employee_id: string
          event_type: Database["public"]["Enums"]["joining_bond_event_type"]
          id?: string
          ip?: string | null
          new_status?: string | null
          old_status?: string | null
          payload?: Json
          reason?: string | null
        }
        Update: {
          actor?: string | null
          bond_id?: string
          created_at?: string
          device?: string | null
          employee_id?: string
          event_type?: Database["public"]["Enums"]["joining_bond_event_type"]
          id?: string
          ip?: string | null
          new_status?: string | null
          old_status?: string | null
          payload?: Json
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "joining_bond_events_bond_id_fkey"
            columns: ["bond_id"]
            isOneToOne: false
            referencedRelation: "joining_bonds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "joining_bond_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      joining_bonds: {
        Row: {
          agreement_number: string
          agreement_status: Database["public"]["Enums"]["joining_bond_agreement_status"]
          bond_amount_paise: number
          created_at: string
          created_by: string | null
          daily_rate_paise: number
          employee_id: string
          employee_type: string | null
          end_date: string | null
          forfeit_reason: string | null
          forfeited_at: string | null
          forfeited_by: string | null
          forfeiture_conditions: Json
          id: string
          monthly_salary_paise: number
          multiplier_days: number
          multiplier_factor: number
          notes: string | null
          policy_type: string | null
          refund_amount_paise: number
          refund_conditions: Json
          refund_paid_at: string | null
          refund_paid_by: string | null
          release_conditions: Json
          release_reason: string | null
          released_at: string | null
          released_by: string | null
          signed_date: string | null
          signed_doc_path: string | null
          start_date: string
          status: Database["public"]["Enums"]["joining_bond_status"]
          updated_at: string
          witness_name: string | null
        }
        Insert: {
          agreement_number: string
          agreement_status?: Database["public"]["Enums"]["joining_bond_agreement_status"]
          bond_amount_paise: number
          created_at?: string
          created_by?: string | null
          daily_rate_paise: number
          employee_id: string
          employee_type?: string | null
          end_date?: string | null
          forfeit_reason?: string | null
          forfeited_at?: string | null
          forfeited_by?: string | null
          forfeiture_conditions?: Json
          id?: string
          monthly_salary_paise: number
          multiplier_days?: number
          multiplier_factor?: number
          notes?: string | null
          policy_type?: string | null
          refund_amount_paise?: number
          refund_conditions?: Json
          refund_paid_at?: string | null
          refund_paid_by?: string | null
          release_conditions?: Json
          release_reason?: string | null
          released_at?: string | null
          released_by?: string | null
          signed_date?: string | null
          signed_doc_path?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["joining_bond_status"]
          updated_at?: string
          witness_name?: string | null
        }
        Update: {
          agreement_number?: string
          agreement_status?: Database["public"]["Enums"]["joining_bond_agreement_status"]
          bond_amount_paise?: number
          created_at?: string
          created_by?: string | null
          daily_rate_paise?: number
          employee_id?: string
          employee_type?: string | null
          end_date?: string | null
          forfeit_reason?: string | null
          forfeited_at?: string | null
          forfeited_by?: string | null
          forfeiture_conditions?: Json
          id?: string
          monthly_salary_paise?: number
          multiplier_days?: number
          multiplier_factor?: number
          notes?: string | null
          policy_type?: string | null
          refund_amount_paise?: number
          refund_conditions?: Json
          refund_paid_at?: string | null
          refund_paid_by?: string | null
          release_conditions?: Json
          release_reason?: string | null
          released_at?: string | null
          released_by?: string | null
          signed_date?: string | null
          signed_doc_path?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["joining_bond_status"]
          updated_at?: string
          witness_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "joining_bonds_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      kra_assignments: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          id: string
          is_active: boolean
          kra_id: string
          scope: Database["public"]["Enums"]["perf_assignment_scope"]
          scope_department_id: string | null
          scope_employee_id: string | null
          scope_location_id: string | null
          scope_ref: string | null
          updated_at: string
          weightage_override: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          is_active?: boolean
          kra_id: string
          scope: Database["public"]["Enums"]["perf_assignment_scope"]
          scope_department_id?: string | null
          scope_employee_id?: string | null
          scope_location_id?: string | null
          scope_ref?: string | null
          updated_at?: string
          weightage_override?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          is_active?: boolean
          kra_id?: string
          scope?: Database["public"]["Enums"]["perf_assignment_scope"]
          scope_department_id?: string | null
          scope_employee_id?: string | null
          scope_location_id?: string | null
          scope_ref?: string | null
          updated_at?: string
          weightage_override?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "kra_assignments_kra_id_fkey"
            columns: ["kra_id"]
            isOneToOne: false
            referencedRelation: "kra_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_assignments_scope_department_id_fkey"
            columns: ["scope_department_id"]
            isOneToOne: false
            referencedRelation: "business_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_assignments_scope_employee_id_fkey"
            columns: ["scope_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_assignments_scope_location_id_fkey"
            columns: ["scope_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      kra_cadre_templates: {
        Row: {
          cadre: Database["public"]["Enums"]["app_role"]
          created_at: string
          created_by: string | null
          default_target: number | null
          fiscal_year: number
          id: string
          kra_name: string
          measurement_method: string | null
          quarter: number
          unit: string | null
          updated_at: string
          weight_pct: number
        }
        Insert: {
          cadre: Database["public"]["Enums"]["app_role"]
          created_at?: string
          created_by?: string | null
          default_target?: number | null
          fiscal_year: number
          id?: string
          kra_name: string
          measurement_method?: string | null
          quarter: number
          unit?: string | null
          updated_at?: string
          weight_pct?: number
        }
        Update: {
          cadre?: Database["public"]["Enums"]["app_role"]
          created_at?: string
          created_by?: string | null
          default_target?: number | null
          fiscal_year?: number
          id?: string
          kra_name?: string
          measurement_method?: string | null
          quarter?: number
          unit?: string | null
          updated_at?: string
          weight_pct?: number
        }
        Relationships: []
      }
      kra_definitions: {
        Row: {
          created_at: string
          created_by: string | null
          department_id: string | null
          description: string | null
          designation: string | null
          effective_from: string
          effective_to: string | null
          formula: string | null
          frequency: Database["public"]["Enums"]["perf_frequency"]
          goal_type: Database["public"]["Enums"]["perf_goal_type"]
          id: string
          max_target: number | null
          metadata: Json
          min_target: number | null
          name: string
          revision_of: string | null
          role: Database["public"]["Enums"]["app_role"] | null
          status: Database["public"]["Enums"]["perf_kra_status"]
          target: number | null
          unit: string | null
          updated_at: string
          weightage: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          description?: string | null
          designation?: string | null
          effective_from?: string
          effective_to?: string | null
          formula?: string | null
          frequency?: Database["public"]["Enums"]["perf_frequency"]
          goal_type?: Database["public"]["Enums"]["perf_goal_type"]
          id?: string
          max_target?: number | null
          metadata?: Json
          min_target?: number | null
          name: string
          revision_of?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          status?: Database["public"]["Enums"]["perf_kra_status"]
          target?: number | null
          unit?: string | null
          updated_at?: string
          weightage?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          description?: string | null
          designation?: string | null
          effective_from?: string
          effective_to?: string | null
          formula?: string | null
          frequency?: Database["public"]["Enums"]["perf_frequency"]
          goal_type?: Database["public"]["Enums"]["perf_goal_type"]
          id?: string
          max_target?: number | null
          metadata?: Json
          min_target?: number | null
          name?: string
          revision_of?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          status?: Database["public"]["Enums"]["perf_kra_status"]
          target?: number | null
          unit?: string | null
          updated_at?: string
          weightage?: number
        }
        Relationships: [
          {
            foreignKeyName: "kra_definitions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "business_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_definitions_revision_of_fkey"
            columns: ["revision_of"]
            isOneToOne: false
            referencedRelation: "kra_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      kra_quarterly_goals: {
        Row: {
          cadre: Database["public"]["Enums"]["app_role"] | null
          employee_id: string
          fiscal_year: number
          id: string
          kra_name: string
          measurement_method: string | null
          quarter: number
          revision_id: string | null
          set_at: string
          set_by: string | null
          source_template_id: string | null
          target_value: number | null
          unit: string | null
          updated_at: string
          weight_pct: number
        }
        Insert: {
          cadre?: Database["public"]["Enums"]["app_role"] | null
          employee_id: string
          fiscal_year: number
          id?: string
          kra_name: string
          measurement_method?: string | null
          quarter: number
          revision_id?: string | null
          set_at?: string
          set_by?: string | null
          source_template_id?: string | null
          target_value?: number | null
          unit?: string | null
          updated_at?: string
          weight_pct?: number
        }
        Update: {
          cadre?: Database["public"]["Enums"]["app_role"] | null
          employee_id?: string
          fiscal_year?: number
          id?: string
          kra_name?: string
          measurement_method?: string | null
          quarter?: number
          revision_id?: string | null
          set_at?: string
          set_by?: string | null
          source_template_id?: string | null
          target_value?: number | null
          unit?: string | null
          updated_at?: string
          weight_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "kra_quarterly_goals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_quarterly_goals_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "kra_revision_log"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_quarterly_goals_source_template_id_fkey"
            columns: ["source_template_id"]
            isOneToOne: false
            referencedRelation: "kra_cadre_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      kra_revision_log: {
        Row: {
          created_at: string
          employee_id: string
          fiscal_year: number
          id: string
          justification: string
          md_comment: string | null
          md_decision_at: string | null
          md_decision_by: string | null
          new_targets: Json
          old_targets: Json
          quarter: number
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["kra_revision_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          fiscal_year: number
          id?: string
          justification: string
          md_comment?: string | null
          md_decision_at?: string | null
          md_decision_by?: string | null
          new_targets?: Json
          old_targets?: Json
          quarter: number
          requested_at?: string
          requested_by: string
          status?: Database["public"]["Enums"]["kra_revision_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          fiscal_year?: number
          id?: string
          justification?: string
          md_comment?: string | null
          md_decision_at?: string | null
          md_decision_by?: string | null
          new_targets?: Json
          old_targets?: Json
          quarter?: number
          requested_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["kra_revision_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kra_revision_log_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      kra_revision_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          effective_from: string | null
          employee_id: string | null
          id: string
          kra_id: string
          new_target: number | null
          old_target: number | null
          reason: string
          requested_by: string | null
          status: Database["public"]["Enums"]["perf_revision_status"]
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          effective_from?: string | null
          employee_id?: string | null
          id?: string
          kra_id: string
          new_target?: number | null
          old_target?: number | null
          reason: string
          requested_by?: string | null
          status?: Database["public"]["Enums"]["perf_revision_status"]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          effective_from?: string | null
          employee_id?: string | null
          id?: string
          kra_id?: string
          new_target?: number | null
          old_target?: number | null
          reason?: string
          requested_by?: string | null
          status?: Database["public"]["Enums"]["perf_revision_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kra_revision_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kra_revision_requests_kra_id_fkey"
            columns: ["kra_id"]
            isOneToOne: false
            referencedRelation: "kra_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      late_fine_state: {
        Row: {
          created_at: string
          current_fine_paise: number
          current_step: number
          employee_id: string
          id: string
          last_late_date: string | null
          period_month: number
          period_year: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_fine_paise?: number
          current_step?: number
          employee_id: string
          id?: string
          last_late_date?: string | null
          period_month: number
          period_year: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_fine_paise?: number
          current_step?: number
          employee_id?: string
          id?: string
          last_late_date?: string | null
          period_month?: number
          period_year?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "late_fine_state_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      late_permissions: {
        Row: {
          approver_comment: string | null
          approver_id: string | null
          compensated: boolean
          compensated_on: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          late_minutes: number
          log_date: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        Insert: {
          approver_comment?: string | null
          approver_id?: string | null
          compensated?: boolean
          compensated_on?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          late_minutes: number
          log_date: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Update: {
          approver_comment?: string | null
          approver_id?: string | null
          compensated?: boolean
          compensated_on?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          late_minutes?: number
          log_date?: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Relationships: []
      }
      leaderboard_scores: {
        Row: {
          breakdown: Json
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          period_month: number
          period_year: number
          score: number
          updated_at: string
        }
        Insert: {
          breakdown?: Json
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          period_month: number
          period_year: number
          score?: number
          updated_at?: string
        }
        Update: {
          breakdown?: Json
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          period_month?: number
          period_year?: number
          score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leaderboard_scores_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_balances: {
        Row: {
          allocated: number
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          updated_at: string
          used: number
          year: number
        }
        Insert: {
          allocated?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          updated_at?: string
          used?: number
          year: number
        }
        Update: {
          allocated?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          leave_type?: Database["public"]["Enums"]["leave_type"]
          updated_at?: string
          used?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_policies: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          eligibility_days: number
          id: string
          is_active: boolean
          leave_type: Database["public"]["Enums"]["leave_type"]
          policy_name: string
          rules_json: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          eligibility_days?: number
          id?: string
          is_active?: boolean
          leave_type: Database["public"]["Enums"]["leave_type"]
          policy_name: string
          rules_json?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          eligibility_days?: number
          id?: string
          is_active?: boolean
          leave_type?: Database["public"]["Enums"]["leave_type"]
          policy_name?: string
          rules_json?: Json
          updated_at?: string
        }
        Relationships: []
      }
      leave_requests: {
        Row: {
          appeal_deadline: string | null
          appeal_reason: string | null
          appealed_at: string | null
          approved_at: string | null
          approver_comment: string | null
          approver_id: string | null
          created_at: string
          created_by: string | null
          days: number
          employee_id: string
          end_date: string
          escalated_to_id: string | null
          escalation_level: number
          id: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          metadata: Json
          reason: string | null
          rejected_at: string | null
          secondary_approved_at: string | null
          secondary_approver_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        Insert: {
          appeal_deadline?: string | null
          appeal_reason?: string | null
          appealed_at?: string | null
          approved_at?: string | null
          approver_comment?: string | null
          approver_id?: string | null
          created_at?: string
          created_by?: string | null
          days: number
          employee_id: string
          end_date: string
          escalated_to_id?: string | null
          escalation_level?: number
          id?: string
          leave_type: Database["public"]["Enums"]["leave_type"]
          metadata?: Json
          reason?: string | null
          rejected_at?: string | null
          secondary_approved_at?: string | null
          secondary_approver_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Update: {
          appeal_deadline?: string | null
          appeal_reason?: string | null
          appealed_at?: string | null
          approved_at?: string | null
          approver_comment?: string | null
          approver_id?: string | null
          created_at?: string
          created_by?: string | null
          days?: number
          employee_id?: string
          end_date?: string
          escalated_to_id?: string | null
          escalation_level?: number
          id?: string
          leave_type?: Database["public"]["Enums"]["leave_type"]
          metadata?: Json
          reason?: string | null
          rejected_at?: string | null
          secondary_approved_at?: string | null
          secondary_approver_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_escalated_to_id_fkey"
            columns: ["escalated_to_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_secondary_approver_id_fkey"
            columns: ["secondary_approver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          city: string | null
          code: string
          country: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          state: string | null
          timezone: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          code: string
          country?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          state?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          code?: string
          country?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          state?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_reviews: {
        Row: {
          attitude_score: number | null
          comments: string | null
          created_at: string
          final_score: number | null
          id: string
          results_score: number | null
          review_month: string
          reviewee_id: string
          reviewee_tier: Database["public"]["Enums"]["app_role"]
          reviewer_id: string
          skills_score: number | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          attitude_score?: number | null
          comments?: string | null
          created_at?: string
          final_score?: number | null
          id?: string
          results_score?: number | null
          review_month: string
          reviewee_id: string
          reviewee_tier: Database["public"]["Enums"]["app_role"]
          reviewer_id: string
          skills_score?: number | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          attitude_score?: number | null
          comments?: string | null
          created_at?: string
          final_score?: number | null
          id?: string
          results_score?: number | null
          review_month?: string
          reviewee_id?: string
          reviewee_tier?: Database["public"]["Enums"]["app_role"]
          reviewer_id?: string
          skills_score?: number | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "monthly_reviews_reviewee_id_fkey"
            columns: ["reviewee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          category: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          recipient_user_id: string
          title: string
        }
        Insert: {
          body?: string | null
          category: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          recipient_user_id: string
          title: string
        }
        Update: {
          body?: string | null
          category?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          recipient_user_id?: string
          title?: string
        }
        Relationships: []
      }
      nr_leave_cycles: {
        Row: {
          actual_return_date: string | null
          appraisal_delayed: boolean
          breathing_days: number
          breathing_used: number
          created_at: string
          created_by: string | null
          eligibility_date: string
          employee_id: string
          entitlement_days: number
          expected_return_date: string | null
          id: string
          leave_end_date: string | null
          leave_start_date: string | null
          notes: string | null
          state: Database["public"]["Enums"]["nr_cycle_state"]
          tier: number
          updated_at: string
        }
        Insert: {
          actual_return_date?: string | null
          appraisal_delayed?: boolean
          breathing_days: number
          breathing_used?: number
          created_at?: string
          created_by?: string | null
          eligibility_date: string
          employee_id: string
          entitlement_days: number
          expected_return_date?: string | null
          id?: string
          leave_end_date?: string | null
          leave_start_date?: string | null
          notes?: string | null
          state?: Database["public"]["Enums"]["nr_cycle_state"]
          tier: number
          updated_at?: string
        }
        Update: {
          actual_return_date?: string | null
          appraisal_delayed?: boolean
          breathing_days?: number
          breathing_used?: number
          created_at?: string
          created_by?: string | null
          eligibility_date?: string
          employee_id?: string
          entitlement_days?: number
          expected_return_date?: string | null
          id?: string
          leave_end_date?: string | null
          leave_start_date?: string | null
          notes?: string | null
          state?: Database["public"]["Enums"]["nr_cycle_state"]
          tier?: number
          updated_at?: string
        }
        Relationships: []
      }
      nr_return_bonuses: {
        Row: {
          bonus_days: number
          cancelled_reason: string | null
          created_at: string
          cycle_id: string
          due_date: string
          employee_id: string
          id: string
          milestone_days: number
          paid_at: string | null
          status: Database["public"]["Enums"]["nr_bonus_status"]
          updated_at: string
        }
        Insert: {
          bonus_days: number
          cancelled_reason?: string | null
          created_at?: string
          cycle_id: string
          due_date: string
          employee_id: string
          id?: string
          milestone_days: number
          paid_at?: string | null
          status?: Database["public"]["Enums"]["nr_bonus_status"]
          updated_at?: string
        }
        Update: {
          bonus_days?: number
          cancelled_reason?: string | null
          created_at?: string
          cycle_id?: string
          due_date?: string
          employee_id?: string
          id?: string
          milestone_days?: number
          paid_at?: string | null
          status?: Database["public"]["Enums"]["nr_bonus_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nr_return_bonuses_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "nr_leave_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          notes: string | null
          rejection_reason: string | null
          status: Database["public"]["Enums"]["onboarding_status"]
          training_decided_at: string | null
          training_decided_by: string | null
          training_decision: string | null
          updated_at: string
          videos_waived: boolean
          videos_waived_at: string | null
          videos_waived_by: string | null
          videos_waived_reason: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          notes?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["onboarding_status"]
          training_decided_at?: string | null
          training_decided_by?: string | null
          training_decision?: string | null
          updated_at?: string
          videos_waived?: boolean
          videos_waived_at?: string | null
          videos_waived_by?: string | null
          videos_waived_reason?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          notes?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["onboarding_status"]
          training_decided_at?: string | null
          training_decided_by?: string | null
          training_decision?: string | null
          updated_at?: string
          videos_waived?: boolean
          videos_waived_at?: string | null
          videos_waived_by?: string | null
          videos_waived_reason?: string | null
        }
        Relationships: []
      }
      onboarding_documents: {
        Row: {
          created_at: string
          created_by: string | null
          doc_key: string
          employee_id: string
          file_path: string | null
          id: string
          mime_type: string | null
          original_name: string | null
          review_comment: string | null
          reviewed_at: string | null
          reviewer_id: string | null
          size_bytes: number | null
          status: Database["public"]["Enums"]["onboarding_doc_status"]
          updated_at: string
          uploaded_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          doc_key: string
          employee_id: string
          file_path?: string | null
          id?: string
          mime_type?: string | null
          original_name?: string | null
          review_comment?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          size_bytes?: number | null
          status?: Database["public"]["Enums"]["onboarding_doc_status"]
          updated_at?: string
          uploaded_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          doc_key?: string
          employee_id?: string
          file_path?: string | null
          id?: string
          mime_type?: string | null
          original_name?: string | null
          review_comment?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          size_bytes?: number | null
          status?: Database["public"]["Enums"]["onboarding_doc_status"]
          updated_at?: string
          uploaded_at?: string
        }
        Relationships: []
      }
      onboarding_essentials: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          issued: boolean
          issued_by: string | null
          issued_on: string | null
          item_key: string
          item_label: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          issued?: boolean
          issued_by?: string | null
          issued_on?: string | null
          item_key: string
          item_label: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          issued?: boolean
          issued_by?: string | null
          issued_on?: string | null
          item_key?: string
          item_label?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      onboarding_video_progress: {
        Row: {
          answers: Json | null
          attempts: number
          completed_at: string | null
          created_at: string
          employee_id: string
          id: string
          passed: boolean
          score: number | null
          updated_at: string
          video_id: string
          watched: boolean
          watched_seconds: number
        }
        Insert: {
          answers?: Json | null
          attempts?: number
          completed_at?: string | null
          created_at?: string
          employee_id: string
          id?: string
          passed?: boolean
          score?: number | null
          updated_at?: string
          video_id: string
          watched?: boolean
          watched_seconds?: number
        }
        Update: {
          answers?: Json | null
          attempts?: number
          completed_at?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          passed?: boolean
          score?: number | null
          updated_at?: string
          video_id?: string
          watched?: boolean
          watched_seconds?: number
        }
        Relationships: []
      }
      onboarding_videos: {
        Row: {
          content_summary: string | null
          created_at: string
          created_by: string | null
          description: string | null
          duration_seconds: number | null
          id: string
          is_active: boolean
          language: string
          min_watch_ratio: number
          pass_score: number
          quiz: Json
          sort_order: number
          storage_path: string | null
          summary_status: string
          title: string
          topic_key: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          content_summary?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_active?: boolean
          language?: string
          min_watch_ratio?: number
          pass_score?: number
          quiz?: Json
          sort_order?: number
          storage_path?: string | null
          summary_status?: string
          title: string
          topic_key?: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          content_summary?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_active?: boolean
          language?: string
          min_watch_ratio?: number
          pass_score?: number
          quiz?: Json
          sort_order?: number
          storage_path?: string | null
          summary_status?: string
          title?: string
          topic_key?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      payroll_additional_wages: {
        Row: {
          amount_paise: number
          computed_at: string
          created_at: string
          daily_wage_paise: number
          employee_id: string
          extra_days: number
          id: string
          payroll_record_id: string | null
          period_month: number
          period_year: number
          updated_at: string
        }
        Insert: {
          amount_paise?: number
          computed_at?: string
          created_at?: string
          daily_wage_paise?: number
          employee_id: string
          extra_days?: number
          id?: string
          payroll_record_id?: string | null
          period_month: number
          period_year: number
          updated_at?: string
        }
        Update: {
          amount_paise?: number
          computed_at?: string
          created_at?: string
          daily_wage_paise?: number
          employee_id?: string
          extra_days?: number
          id?: string
          payroll_record_id?: string | null
          period_month?: number
          period_year?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_additional_wages_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_additional_wages_payroll_record_id_fkey"
            columns: ["payroll_record_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_audit_log: {
        Row: {
          action: string
          actor: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          ip: string | null
          reason: string | null
        }
        Insert: {
          action: string
          actor?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          ip?: string | null
          reason?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          ip?: string | null
          reason?: string | null
        }
        Relationships: []
      }
      payroll_components: {
        Row: {
          calculation_type: Database["public"]["Enums"]["payroll_calculation_type"]
          code: string
          config_json: Json
          created_at: string
          created_by: string | null
          display_order: number
          id: string
          is_active: boolean
          is_taxable: boolean
          name: string
          type: Database["public"]["Enums"]["payroll_component_type"]
          updated_at: string
        }
        Insert: {
          calculation_type: Database["public"]["Enums"]["payroll_calculation_type"]
          code: string
          config_json?: Json
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          is_taxable?: boolean
          name: string
          type: Database["public"]["Enums"]["payroll_component_type"]
          updated_at?: string
        }
        Update: {
          calculation_type?: Database["public"]["Enums"]["payroll_calculation_type"]
          code?: string
          config_json?: Json
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          is_taxable?: boolean
          name?: string
          type?: Database["public"]["Enums"]["payroll_component_type"]
          updated_at?: string
        }
        Relationships: []
      }
      payroll_records: {
        Row: {
          components: Json
          created_at: string
          created_by: string | null
          deductions_paise: number
          employee_id: string
          extra_weekoff_days: number
          extra_weekoff_paise: number
          gross_paise: number
          id: string
          net_paise: number
          paid_at: string | null
          period_month: number
          period_year: number
          processed_at: string | null
          status: Database["public"]["Enums"]["payroll_status"]
          updated_at: string
        }
        Insert: {
          components?: Json
          created_at?: string
          created_by?: string | null
          deductions_paise?: number
          employee_id: string
          extra_weekoff_days?: number
          extra_weekoff_paise?: number
          gross_paise?: number
          id?: string
          net_paise?: number
          paid_at?: string | null
          period_month: number
          period_year: number
          processed_at?: string | null
          status?: Database["public"]["Enums"]["payroll_status"]
          updated_at?: string
        }
        Update: {
          components?: Json
          created_at?: string
          created_by?: string | null
          deductions_paise?: number
          employee_id?: string
          extra_weekoff_days?: number
          extra_weekoff_paise?: number
          gross_paise?: number
          id?: string
          net_paise?: number
          paid_at?: string | null
          period_month?: number
          period_year?: number
          processed_at?: string | null
          status?: Database["public"]["Enums"]["payroll_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      perf_audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          entity: string
          entity_id: string | null
          id: string
          new_json: Json | null
          old_json: Json | null
          reason: string | null
          ts: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          entity: string
          entity_id?: string | null
          id?: string
          new_json?: Json | null
          old_json?: Json | null
          reason?: string | null
          ts?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          entity?: string
          entity_id?: string | null
          id?: string
          new_json?: Json | null
          old_json?: Json | null
          reason?: string | null
          ts?: string
        }
        Relationships: []
      }
      perf_config: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      perf_review_approvals: {
        Row: {
          acted_at: string
          action: Database["public"]["Enums"]["perf_approval_action"]
          actor_employee_id: string | null
          actor_user_id: string | null
          id: string
          remarks: string | null
          review_id: string
          stage: Database["public"]["Enums"]["perf_stage"]
        }
        Insert: {
          acted_at?: string
          action: Database["public"]["Enums"]["perf_approval_action"]
          actor_employee_id?: string | null
          actor_user_id?: string | null
          id?: string
          remarks?: string | null
          review_id: string
          stage: Database["public"]["Enums"]["perf_stage"]
        }
        Update: {
          acted_at?: string
          action?: Database["public"]["Enums"]["perf_approval_action"]
          actor_employee_id?: string | null
          actor_user_id?: string | null
          id?: string
          remarks?: string | null
          review_id?: string
          stage?: Database["public"]["Enums"]["perf_stage"]
        }
        Relationships: [
          {
            foreignKeyName: "perf_review_approvals_actor_employee_id_fkey"
            columns: ["actor_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perf_review_approvals_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "perf_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      perf_review_cycles: {
        Row: {
          budget_pct: number | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          cutoff_day: number
          cycle_type: Database["public"]["Enums"]["perf_cycle_type"]
          id: string
          locked_at: string | null
          metadata: Json
          name: string
          opened_at: string | null
          period_month: number | null
          period_quarter: number | null
          period_year: number
          status: Database["public"]["Enums"]["perf_cycle_status"]
          updated_at: string
        }
        Insert: {
          budget_pct?: number | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          cutoff_day?: number
          cycle_type?: Database["public"]["Enums"]["perf_cycle_type"]
          id?: string
          locked_at?: string | null
          metadata?: Json
          name: string
          opened_at?: string | null
          period_month?: number | null
          period_quarter?: number | null
          period_year: number
          status?: Database["public"]["Enums"]["perf_cycle_status"]
          updated_at?: string
        }
        Update: {
          budget_pct?: number | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          cutoff_day?: number
          cycle_type?: Database["public"]["Enums"]["perf_cycle_type"]
          id?: string
          locked_at?: string | null
          metadata?: Json
          name?: string
          opened_at?: string | null
          period_month?: number | null
          period_quarter?: number | null
          period_year?: number
          status?: Database["public"]["Enums"]["perf_cycle_status"]
          updated_at?: string
        }
        Relationships: []
      }
      perf_review_kra_scores: {
        Row: {
          achievement_pct: number | null
          actual: number | null
          colour_band: string | null
          created_at: string
          goal: number | null
          id: string
          kra_id: string
          remarks: string | null
          review_id: string
          updated_at: string
          weightage: number
        }
        Insert: {
          achievement_pct?: number | null
          actual?: number | null
          colour_band?: string | null
          created_at?: string
          goal?: number | null
          id?: string
          kra_id: string
          remarks?: string | null
          review_id: string
          updated_at?: string
          weightage?: number
        }
        Update: {
          achievement_pct?: number | null
          actual?: number | null
          colour_band?: string | null
          created_at?: string
          goal?: number | null
          id?: string
          kra_id?: string
          remarks?: string | null
          review_id?: string
          updated_at?: string
          weightage?: number
        }
        Relationships: [
          {
            foreignKeyName: "perf_review_kra_scores_kra_id_fkey"
            columns: ["kra_id"]
            isOneToOne: false
            referencedRelation: "kra_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perf_review_kra_scores_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "perf_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      perf_review_skill_scores: {
        Row: {
          category: Database["public"]["Enums"]["perf_skill_category"]
          created_at: string
          id: string
          max_score: number
          remarks: string | null
          review_id: string
          score: number
          skill_id: string
          updated_at: string
          weight: number
        }
        Insert: {
          category?: Database["public"]["Enums"]["perf_skill_category"]
          created_at?: string
          id?: string
          max_score?: number
          remarks?: string | null
          review_id: string
          score?: number
          skill_id: string
          updated_at?: string
          weight?: number
        }
        Update: {
          category?: Database["public"]["Enums"]["perf_skill_category"]
          created_at?: string
          id?: string
          max_score?: number
          remarks?: string | null
          review_id?: string
          score?: number
          skill_id?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "perf_review_skill_scores_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "perf_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perf_review_skill_scores_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills_library"
            referencedColumns: ["id"]
          },
        ]
      }
      perf_reviews: {
        Row: {
          approved_at: string | null
          attendance_score: number | null
          computed_at: string | null
          created_at: string
          culture_score: number | null
          current_stage: Database["public"]["Enums"]["perf_stage"]
          cycle_id: string
          discipline_penalty: number | null
          employee_id: string
          final_score: number | null
          hr_remarks: string | null
          id: string
          knowledge_score: number | null
          kra_score: number | null
          manager_remarks: string | null
          rating_band: string | null
          section_breakdown: Json
          self_remarks: string | null
          skills_score: number | null
          status: Database["public"]["Enums"]["perf_review_status"]
          submitted_at: string | null
          tier: string
          updated_at: string
          weight_profile: Json
        }
        Insert: {
          approved_at?: string | null
          attendance_score?: number | null
          computed_at?: string | null
          created_at?: string
          culture_score?: number | null
          current_stage?: Database["public"]["Enums"]["perf_stage"]
          cycle_id: string
          discipline_penalty?: number | null
          employee_id: string
          final_score?: number | null
          hr_remarks?: string | null
          id?: string
          knowledge_score?: number | null
          kra_score?: number | null
          manager_remarks?: string | null
          rating_band?: string | null
          section_breakdown?: Json
          self_remarks?: string | null
          skills_score?: number | null
          status?: Database["public"]["Enums"]["perf_review_status"]
          submitted_at?: string | null
          tier?: string
          updated_at?: string
          weight_profile?: Json
        }
        Update: {
          approved_at?: string | null
          attendance_score?: number | null
          computed_at?: string | null
          created_at?: string
          culture_score?: number | null
          current_stage?: Database["public"]["Enums"]["perf_stage"]
          cycle_id?: string
          discipline_penalty?: number | null
          employee_id?: string
          final_score?: number | null
          hr_remarks?: string | null
          id?: string
          knowledge_score?: number | null
          kra_score?: number | null
          manager_remarks?: string | null
          rating_band?: string | null
          section_breakdown?: Json
          self_remarks?: string | null
          skills_score?: number | null
          status?: Database["public"]["Enums"]["perf_review_status"]
          submitted_at?: string | null
          tier?: string
          updated_at?: string
          weight_profile?: Json
        }
        Relationships: [
          {
            foreignKeyName: "perf_reviews_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "perf_review_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perf_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      permission_requests: {
        Row: {
          approved_at: string | null
          approver_comment: string | null
          approver_id: string | null
          auto_converted: boolean
          compensated_at: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          exit_time: string
          hours: number
          id: string
          planned_comp_date: string | null
          reason: string | null
          request_date: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approver_comment?: string | null
          approver_id?: string | null
          auto_converted?: boolean
          compensated_at?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          exit_time: string
          hours: number
          id?: string
          planned_comp_date?: string | null
          reason?: string | null
          request_date: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approver_comment?: string | null
          approver_id?: string | null
          auto_converted?: boolean
          compensated_at?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          exit_time?: string
          hours?: number
          id?: string
          planned_comp_date?: string | null
          reason?: string | null
          request_date?: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permission_requests_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permission_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      points_ledger: {
        Row: {
          created_at: string
          delta: number
          employee_id: string
          id: string
          period_month: string
          reason: string
          source: string
        }
        Insert: {
          created_at?: string
          delta: number
          employee_id: string
          id?: string
          period_month: string
          reason: string
          source: string
        }
        Update: {
          created_at?: string
          delta?: number
          employee_id?: string
          id?: string
          period_month?: string
          reason?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "points_ledger_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          assigned_to: string | null
          completion: number
          created_at: string
          created_by: string | null
          department_id: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          start_date: string | null
          status: string
          title: string
          updated_at: string
          url: string | null
        }
        Insert: {
          assigned_to?: string | null
          completion?: number
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          assigned_to?: string | null
          completion?: number
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "business_functions"
            referencedColumns: ["id"]
          },
        ]
      }
      public_holidays: {
        Row: {
          applies_to: Database["public"]["Enums"]["holiday_scope"]
          created_at: string
          created_by: string | null
          holiday_date: string
          id: string
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          applies_to?: Database["public"]["Enums"]["holiday_scope"]
          created_at?: string
          created_by?: string | null
          holiday_date: string
          id?: string
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          applies_to?: Database["public"]["Enums"]["holiday_scope"]
          created_at?: string
          created_by?: string | null
          holiday_date?: string
          id?: string
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      referral_config: {
        Row: {
          auto_eligible_on_confirm: boolean
          id: number
          payout_mode: Database["public"]["Enums"]["referral_payout_mode"]
          probation_days: number
          reward_amount_paise: number
          stages: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          auto_eligible_on_confirm?: boolean
          id?: number
          payout_mode?: Database["public"]["Enums"]["referral_payout_mode"]
          probation_days?: number
          reward_amount_paise?: number
          stages?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_eligible_on_confirm?: boolean
          id?: number
          payout_mode?: Database["public"]["Enums"]["referral_payout_mode"]
          probation_days?: number
          reward_amount_paise?: number
          stages?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      referral_events: {
        Row: {
          actor: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["referral_lifecycle"] | null
          id: string
          meta: Json
          notes: string | null
          referral_id: string
          to_status: Database["public"]["Enums"]["referral_lifecycle"]
        }
        Insert: {
          actor?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["referral_lifecycle"] | null
          id?: string
          meta?: Json
          notes?: string | null
          referral_id: string
          to_status: Database["public"]["Enums"]["referral_lifecycle"]
        }
        Update: {
          actor?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["referral_lifecycle"] | null
          id?: string
          meta?: Json
          notes?: string | null
          referral_id?: string
          to_status?: Database["public"]["Enums"]["referral_lifecycle"]
        }
        Relationships: [
          {
            foreignKeyName: "referral_events_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_rewards: {
        Row: {
          amount_paise: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payroll_period: string | null
          referral_id: string
          state: Database["public"]["Enums"]["referral_reward_state"]
          updated_at: string
        }
        Insert: {
          amount_paise: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payroll_period?: string | null
          referral_id: string
          state?: Database["public"]["Enums"]["referral_reward_state"]
          updated_at?: string
        }
        Update: {
          amount_paise?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payroll_period?: string | null
          referral_id?: string
          state?: Database["public"]["Enums"]["referral_reward_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_rewards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_rewards_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: true
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          candidate_email: string | null
          candidate_name: string
          candidate_phone: string | null
          confirmed_on: string | null
          created_at: string
          created_by: string | null
          current_company: string | null
          current_designation: string | null
          expected_salary_paise: number | null
          experience_years: number | null
          id: string
          joined_employee_id: string | null
          joined_on: string | null
          lifecycle_status: Database["public"]["Enums"]["referral_lifecycle"]
          notes: string | null
          notice_period_days: number | null
          position: string | null
          preferred_location_id: string | null
          preferred_position: string | null
          probation_end_date: string | null
          referral_code: string | null
          referrer_employee_id: string
          rejection_reason: string | null
          relationship: string | null
          remarks: string | null
          resume_path: string | null
          reward_amount_paise: number | null
          reward_paid_on: string | null
          reward_payroll_period: string | null
          reward_state: Database["public"]["Enums"]["referral_reward_state"]
          skills: string[] | null
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          candidate_email?: string | null
          candidate_name: string
          candidate_phone?: string | null
          confirmed_on?: string | null
          created_at?: string
          created_by?: string | null
          current_company?: string | null
          current_designation?: string | null
          expected_salary_paise?: number | null
          experience_years?: number | null
          id?: string
          joined_employee_id?: string | null
          joined_on?: string | null
          lifecycle_status?: Database["public"]["Enums"]["referral_lifecycle"]
          notes?: string | null
          notice_period_days?: number | null
          position?: string | null
          preferred_location_id?: string | null
          preferred_position?: string | null
          probation_end_date?: string | null
          referral_code?: string | null
          referrer_employee_id: string
          rejection_reason?: string | null
          relationship?: string | null
          remarks?: string | null
          resume_path?: string | null
          reward_amount_paise?: number | null
          reward_paid_on?: string | null
          reward_payroll_period?: string | null
          reward_state?: Database["public"]["Enums"]["referral_reward_state"]
          skills?: string[] | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          candidate_email?: string | null
          candidate_name?: string
          candidate_phone?: string | null
          confirmed_on?: string | null
          created_at?: string
          created_by?: string | null
          current_company?: string | null
          current_designation?: string | null
          expected_salary_paise?: number | null
          experience_years?: number | null
          id?: string
          joined_employee_id?: string | null
          joined_on?: string | null
          lifecycle_status?: Database["public"]["Enums"]["referral_lifecycle"]
          notes?: string | null
          notice_period_days?: number | null
          position?: string | null
          preferred_location_id?: string | null
          preferred_position?: string | null
          probation_end_date?: string | null
          referral_code?: string | null
          referrer_employee_id?: string
          rejection_reason?: string | null
          relationship?: string | null
          remarks?: string | null
          resume_path?: string | null
          reward_amount_paise?: number | null
          reward_paid_on?: string | null
          reward_payroll_period?: string | null
          reward_state?: Database["public"]["Enums"]["referral_reward_state"]
          skills?: string[] | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_joined_employee_id_fkey"
            columns: ["joined_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_preferred_location_id_fkey"
            columns: ["preferred_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_employee_id_fkey"
            columns: ["referrer_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          module_name: string
          permissions: Json
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          module_name: string
          permissions?: Json
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          module_name?: string
          permissions?: Json
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      roster_periods: {
        Row: {
          created_at: string
          grace_hours: number
          id: string
          individual_deadline: string
          leader_deadline: string
          manager_deadline: string
          month: string
          settled_levels: string[]
          supervisor_deadline: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          grace_hours?: number
          id?: string
          individual_deadline: string
          leader_deadline: string
          manager_deadline: string
          month: string
          settled_levels?: string[]
          supervisor_deadline: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          grace_hours?: number
          id?: string
          individual_deadline?: string
          leader_deadline?: string
          manager_deadline?: string
          month?: string
          settled_levels?: string[]
          supervisor_deadline?: string
          updated_at?: string
        }
        Relationships: []
      }
      salary_advances: {
        Row: {
          admin_approved_at: string | null
          admin_approved_by: string | null
          amount_paise: number
          attester_approved_at: string | null
          attester_employee_id: string | null
          created_at: string
          created_by: string | null
          disbursed_at: string | null
          employee_id: string
          fallback_to_attester: boolean
          id: string
          monthly_deduction_amount: number | null
          nominee_id: string | null
          notes: string | null
          per_month_paise: number
          reason: string
          recovered_paise: number
          recovery_months: number
          rejected_reason: string | null
          repayment_months: number | null
          status: Database["public"]["Enums"]["advance_status"]
          updated_at: string
        }
        Insert: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          amount_paise: number
          attester_approved_at?: string | null
          attester_employee_id?: string | null
          created_at?: string
          created_by?: string | null
          disbursed_at?: string | null
          employee_id: string
          fallback_to_attester?: boolean
          id?: string
          monthly_deduction_amount?: number | null
          nominee_id?: string | null
          notes?: string | null
          per_month_paise?: number
          reason: string
          recovered_paise?: number
          recovery_months?: number
          rejected_reason?: string | null
          repayment_months?: number | null
          status?: Database["public"]["Enums"]["advance_status"]
          updated_at?: string
        }
        Update: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          amount_paise?: number
          attester_approved_at?: string | null
          attester_employee_id?: string | null
          created_at?: string
          created_by?: string | null
          disbursed_at?: string | null
          employee_id?: string
          fallback_to_attester?: boolean
          id?: string
          monthly_deduction_amount?: number | null
          nominee_id?: string | null
          notes?: string | null
          per_month_paise?: number
          reason?: string
          recovered_paise?: number
          recovery_months?: number
          rejected_reason?: string | null
          repayment_months?: number | null
          status?: Database["public"]["Enums"]["advance_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_advances_attester_employee_id_fkey"
            columns: ["attester_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_advances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_payment_audit: {
        Row: {
          actor: string | null
          approval_id: string | null
          created_at: string
          employee_id: string
          field: string
          id: string
          ip: string | null
          new_value: Json | null
          old_value: Json | null
          reason: string | null
          user_agent: string | null
        }
        Insert: {
          actor?: string | null
          approval_id?: string | null
          created_at?: string
          employee_id: string
          field: string
          id?: string
          ip?: string | null
          new_value?: Json | null
          old_value?: Json | null
          reason?: string | null
          user_agent?: string | null
        }
        Update: {
          actor?: string | null
          approval_id?: string | null
          created_at?: string
          employee_id?: string
          field?: string
          id?: string
          ip?: string | null
          new_value?: Json | null
          old_value?: Json | null
          reason?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_payment_audit_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_payment_change_requests: {
        Row: {
          created_at: string
          effective_from: string | null
          employee_id: string
          id: string
          proposed: Json
          requested_by: string | null
          review_notes: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["salary_change_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          effective_from?: string | null
          employee_id: string
          id?: string
          proposed: Json
          requested_by?: string | null
          review_notes?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["salary_change_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          effective_from?: string | null
          employee_id?: string
          id?: string
          proposed?: Json
          requested_by?: string | null
          review_notes?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["salary_change_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_payment_change_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_payment_history: {
        Row: {
          actor: string | null
          bank_paise: number
          cash_paise: number
          created_at: string
          employee_id: string
          gross_paise: number
          id: string
          mode: Database["public"]["Enums"]["salary_payment_mode"]
          net_paise: number
          paid_at: string | null
          payroll_record_id: string | null
          period_month: number
          period_year: number
          remarks: string | null
          status: Database["public"]["Enums"]["salary_payment_status"]
          txn_ref: string | null
          updated_at: string
        }
        Insert: {
          actor?: string | null
          bank_paise?: number
          cash_paise?: number
          created_at?: string
          employee_id: string
          gross_paise?: number
          id?: string
          mode: Database["public"]["Enums"]["salary_payment_mode"]
          net_paise?: number
          paid_at?: string | null
          payroll_record_id?: string | null
          period_month: number
          period_year: number
          remarks?: string | null
          status?: Database["public"]["Enums"]["salary_payment_status"]
          txn_ref?: string | null
          updated_at?: string
        }
        Update: {
          actor?: string | null
          bank_paise?: number
          cash_paise?: number
          created_at?: string
          employee_id?: string
          gross_paise?: number
          id?: string
          mode?: Database["public"]["Enums"]["salary_payment_mode"]
          net_paise?: number
          paid_at?: string | null
          payroll_record_id?: string | null
          period_month?: number
          period_year?: number
          remarks?: string | null
          status?: Database["public"]["Enums"]["salary_payment_status"]
          txn_ref?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_payment_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_payment_history_payroll_record_id_fkey"
            columns: ["payroll_record_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_settlements: {
        Row: {
          acted_by: string | null
          action_type: string
          amount_paise: number
          asset_recovery_paise: number
          bond_amount_paise: number
          bond_outcome: Database["public"]["Enums"]["bond_outcome"]
          created_at: string
          employee_id: string
          exit_id: string | null
          id: string
          joining_bond_id: string | null
          new_status: string | null
          notes: string | null
          notice_pay_recovery_paise: number
          prior_status: string | null
        }
        Insert: {
          acted_by?: string | null
          action_type: string
          amount_paise?: number
          asset_recovery_paise?: number
          bond_amount_paise?: number
          bond_outcome?: Database["public"]["Enums"]["bond_outcome"]
          created_at?: string
          employee_id: string
          exit_id?: string | null
          id?: string
          joining_bond_id?: string | null
          new_status?: string | null
          notes?: string | null
          notice_pay_recovery_paise?: number
          prior_status?: string | null
        }
        Update: {
          acted_by?: string | null
          action_type?: string
          amount_paise?: number
          asset_recovery_paise?: number
          bond_amount_paise?: number
          bond_outcome?: Database["public"]["Enums"]["bond_outcome"]
          created_at?: string
          employee_id?: string
          exit_id?: string | null
          id?: string
          joining_bond_id?: string | null
          new_status?: string | null
          notes?: string | null
          notice_pay_recovery_paise?: number
          prior_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_settlements_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_settlements_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "exit_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_settlements_joining_bond_id_fkey"
            columns: ["joining_bond_id"]
            isOneToOne: false
            referencedRelation: "joining_bonds"
            referencedColumns: ["id"]
          },
        ]
      }
      score_events: {
        Row: {
          created_at: string
          employee_id: string
          event_type: string
          id: string
          occurred_on: string
          period_month: number
          period_year: number
          points: number
          reason: string | null
          source_id: string | null
          source_table: string | null
          visibility: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          event_type: string
          id?: string
          occurred_on?: string
          period_month: number
          period_year: number
          points?: number
          reason?: string | null
          source_id?: string | null
          source_table?: string | null
          visibility?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          event_type?: string
          id?: string
          occurred_on?: string
          period_month?: number
          period_year?: number
          points?: number
          reason?: string | null
          source_id?: string | null
          source_table?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "score_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      score_streaks: {
        Row: {
          current_streak: number
          employee_id: string
          highest_milestone: number
          last_present_date: string | null
          updated_at: string
        }
        Insert: {
          current_streak?: number
          employee_id: string
          highest_milestone?: number
          last_present_date?: string | null
          updated_at?: string
        }
        Update: {
          current_streak?: number
          employee_id?: string
          highest_milestone?: number
          last_present_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "score_streaks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          employee_id: string
          end_time: string
          id: string
          notes: string | null
          period_end: string
          period_start: string
          period_type: string
          start_time: string
          updated_at: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          employee_id: string
          end_time: string
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          period_type: string
          start_time: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          employee_id?: string
          end_time?: string
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          period_type?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_templates: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          rules_json: Json
          shift_type: Database["public"]["Enums"]["shift_template_type"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          rules_json?: Json
          shift_type: Database["public"]["Enums"]["shift_template_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          rules_json?: Json
          shift_type?: Database["public"]["Enums"]["shift_template_type"]
          updated_at?: string
        }
        Relationships: []
      }
      shifts: {
        Row: {
          break_minutes: number
          code: string
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          is_active: boolean
          name: string
          start_time: string
          updated_at: string
        }
        Insert: {
          break_minutes?: number
          code: string
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          is_active?: boolean
          name: string
          start_time: string
          updated_at?: string
        }
        Update: {
          break_minutes?: number
          code?: string
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          is_active?: boolean
          name?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      signup_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          note: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          note?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          note?: string | null
        }
        Relationships: []
      }
      skills_library: {
        Row: {
          category: Database["public"]["Enums"]["perf_skill_category"]
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          max_score: number
          name: string
          updated_at: string
          weight: number
        }
        Insert: {
          category?: Database["public"]["Enums"]["perf_skill_category"]
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          max_score?: number
          name: string
          updated_at?: string
          weight?: number
        }
        Update: {
          category?: Database["public"]["Enums"]["perf_skill_category"]
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          max_score?: number
          name?: string
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      statutory_compliance_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          effective_date: string | null
          employee_id: string
          field: string
          id: string
          ip_address: string | null
          new_value: Json | null
          old_value: Json | null
          reason: string | null
          scheme: string
          user_agent: string | null
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          effective_date?: string | null
          employee_id: string
          field: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          old_value?: Json | null
          reason?: string | null
          scheme: string
          user_agent?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          effective_date?: string | null
          employee_id?: string
          field?: string
          id?: string
          ip_address?: string | null
          new_value?: Json | null
          old_value?: Json | null
          reason?: string | null
          scheme?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "statutory_compliance_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      statutory_config_versions: {
        Row: {
          config_json: Json
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          id: string
          is_active: boolean
          notes: string | null
          scheme: string
          updated_at: string
          version: number
        }
        Insert: {
          config_json?: Json
          created_at?: string
          created_by?: string | null
          effective_from: string
          effective_to?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          scheme: string
          updated_at?: string
          version: number
        }
        Update: {
          config_json?: Json
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          scheme?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      statutory_ledger: {
        Row: {
          computed_at: string
          config_version_id: string | null
          employee_id: string
          employee_paise: number
          employer_paise: number
          id: string
          payroll_record_id: string | null
          pension_paise: number
          period_month: number
          period_year: number
          scheme: string
          vpf_paise: number
          wage_base_paise: number
        }
        Insert: {
          computed_at?: string
          config_version_id?: string | null
          employee_id: string
          employee_paise?: number
          employer_paise?: number
          id?: string
          payroll_record_id?: string | null
          pension_paise?: number
          period_month: number
          period_year: number
          scheme: string
          vpf_paise?: number
          wage_base_paise?: number
        }
        Update: {
          computed_at?: string
          config_version_id?: string | null
          employee_id?: string
          employee_paise?: number
          employer_paise?: number
          id?: string
          payroll_record_id?: string | null
          pension_paise?: number
          period_month?: number
          period_year?: number
          scheme?: string
          vpf_paise?: number
          wage_base_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "statutory_ledger_config_version_id_fkey"
            columns: ["config_version_id"]
            isOneToOne: false
            referencedRelation: "statutory_config_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "statutory_ledger_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "statutory_ledger_payroll_record_id_fkey"
            columns: ["payroll_record_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
        ]
      }
      system_config: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          key: string
          scope: Database["public"]["Enums"]["config_scope"]
          scope_id: string | null
          updated_at: string
          value: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          key: string
          scope?: Database["public"]["Enums"]["config_scope"]
          scope_id?: string | null
          updated_at?: string
          value?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          key?: string
          scope?: Database["public"]["Enums"]["config_scope"]
          scope_id?: string | null
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_to: string | null
          attachments: Json
          completed_at: string | null
          created_at: string
          created_by: string | null
          department_id: string | null
          description: string | null
          due_date: string | null
          id: string
          is_collaboration: boolean
          parent_task_id: string | null
          priority: string
          project_id: string | null
          start_date: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          attachments?: Json
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_collaboration?: boolean
          parent_task_id?: string | null
          priority?: string
          project_id?: string | null
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          attachments?: Json
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_collaboration?: boolean
          parent_task_id?: string | null
          priority?: string
          project_id?: string | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "business_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          location_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      weekoff_work_requests: {
        Row: {
          approval_type: string | null
          created_at: string
          decided_at: string | null
          decision_note: string | null
          employee_id: string
          hr_flagged: boolean
          id: string
          manager_id: string | null
          payroll_processed_at: string | null
          pre_approved: boolean
          reason: string | null
          requested_at: string
          status: string
          updated_at: string
          work_date: string
        }
        Insert: {
          approval_type?: string | null
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          employee_id: string
          hr_flagged?: boolean
          id?: string
          manager_id?: string | null
          payroll_processed_at?: string | null
          pre_approved?: boolean
          reason?: string | null
          requested_at?: string
          status?: string
          updated_at?: string
          work_date: string
        }
        Update: {
          approval_type?: string | null
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          employee_id?: string
          hr_flagged?: boolean
          id?: string
          manager_id?: string | null
          payroll_processed_at?: string | null
          pre_approved?: boolean
          reason?: string | null
          requested_at?: string
          status?: string
          updated_at?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekoff_work_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekoff_work_requests_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      welfare_fund_entries: {
        Row: {
          amount_paise: number
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          payroll_record_id: string | null
          period_month: number
          period_year: number
          reference_id: string | null
          reference_table: string | null
          source: Database["public"]["Enums"]["welfare_source"]
        }
        Insert: {
          amount_paise: number
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          payroll_record_id?: string | null
          period_month: number
          period_year: number
          reference_id?: string | null
          reference_table?: string | null
          source: Database["public"]["Enums"]["welfare_source"]
        }
        Update: {
          amount_paise?: number
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          payroll_record_id?: string | null
          period_month?: number
          period_year?: number
          reference_id?: string | null
          reference_table?: string | null
          source?: Database["public"]["Enums"]["welfare_source"]
        }
        Relationships: [
          {
            foreignKeyName: "welfare_fund_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "welfare_fund_entries_payroll_record_id_fkey"
            columns: ["payroll_record_id"]
            isOneToOne: false
            referencedRelation: "payroll_records"
            referencedColumns: ["id"]
          },
        ]
      }
      welfare_fund_payouts: {
        Row: {
          amount_paise: number
          beneficiary_employee_id: string | null
          beneficiary_name: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          payout_date: string
          purpose: string
          updated_at: string
        }
        Insert: {
          amount_paise: number
          beneficiary_employee_id?: string | null
          beneficiary_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payout_date?: string
          purpose: string
          updated_at?: string
        }
        Update: {
          amount_paise?: number
          beneficiary_employee_id?: string | null
          beneficiary_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          payout_date?: string
          purpose?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "welfare_fund_payouts_beneficiary_employee_id_fkey"
            columns: ["beneficiary_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_monthly_attendance_counters: {
        Row: {
          approved_working_days: number | null
          employee_id: string | null
          extra_working_days: number | null
          month: number | null
          year: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      appraisal_cycle_month: {
        Args: { _cycle: string; _fallback: string }
        Returns: string
      }
      appraisal_points_for_rating: {
        Args: { _rating: number }
        Returns: number
      }
      calc_joining_bond_paise: {
        Args: { _days?: number; _factor?: number; _monthly_paise: number }
        Returns: number
      }
      can_access_helpdesk_ticket: {
        Args: { _ticket: string; _user: string }
        Returns: boolean
      }
      can_review: {
        Args: { _reviewee_user: string; _reviewer_user: string }
        Returns: boolean
      }
      can_see_task: { Args: { _task_id: string }; Returns: boolean }
      chat_add_members: {
        Args: { _channel: string; _users: string[] }
        Returns: undefined
      }
      chat_channel_info: {
        Args: { _channel: string }
        Returns: {
          channel_id: string
          created_at: string
          creator_employee_code: string
          creator_name: string
          description: string
          member_count: number
          my_role: Database["public"]["Enums"]["chat_member_role"]
          name: string
          type: Database["public"]["Enums"]["chat_channel_type"]
        }[]
      }
      chat_employee_directory: {
        Args: never
        Returns: {
          designation: string
          employee_code: string
          employee_id: string
          full_name: string
          user_id: string
        }[]
      }
      chat_list_channel_members: {
        Args: { _channel: string }
        Returns: {
          designation: string
          employee_code: string
          employee_id: string
          full_name: string
          joined_at: string
          role: Database["public"]["Enums"]["chat_member_role"]
          user_id: string
        }[]
      }
      chat_list_messages: {
        Args: { _channel: string; _limit?: number }
        Returns: {
          channel_id: string
          content: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          file_name: string | null
          file_size: number | null
          file_url: string | null
          id: string
          mentions: Json | null
          mime_type: string | null
          reply_to_id: string | null
          sender_employee_id: string | null
          sender_user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "chat_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      chat_list_my_channels: {
        Args: never
        Returns: {
          channel_id: string
          description: string
          last_message_at: string
          last_message_content: string
          last_message_id: string
          last_sender_user_id: string
          member_count: number
          my_last_read: string
          my_role: Database["public"]["Enums"]["chat_member_role"]
          name: string
          other_employee_code: string
          other_full_name: string
          other_user_id: string
          type: Database["public"]["Enums"]["chat_channel_type"]
          unread_count: number
          updated_at: string
        }[]
      }
      chat_list_reactions: {
        Args: { _channel: string }
        Returns: {
          emoji: string
          message_id: string
          user_id: string
        }[]
      }
      chat_list_receipts: {
        Args: { _channel: string }
        Returns: {
          delivered_at: string
          last_read_at: string
          user_id: string
        }[]
      }
      chat_peer_profile: {
        Args: { _user: string }
        Returns: {
          date_of_joining: string
          department: string
          designation: string
          email: string
          employee_code: string
          employee_id: string
          full_name: string
          location: string
          manager_name: string
          phone: string
          user_id: string
        }[]
      }
      chat_remove_member: {
        Args: { _channel: string; _user: string }
        Returns: undefined
      }
      chat_set_member_role: {
        Args: {
          _channel: string
          _role: Database["public"]["Enums"]["chat_member_role"]
          _user: string
        }
        Returns: undefined
      }
      chat_toggle_reaction: {
        Args: { _emoji: string; _message: string }
        Returns: boolean
      }
      chat_update_channel: {
        Args: { _channel: string; _description: string; _name: string }
        Returns: undefined
      }
      clear_my_must_change_password: { Args: never; Returns: undefined }
      count_md: { Args: never; Returns: number }
      current_employee_id: { Args: never; Returns: string }
      decide_kra_revision: {
        Args: { _comment?: string; _decision: string; _id: string }
        Returns: {
          created_at: string
          employee_id: string
          fiscal_year: number
          id: string
          justification: string
          md_comment: string | null
          md_decision_at: string | null
          md_decision_by: string | null
          new_targets: Json
          old_targets: Json
          quarter: number
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["kra_revision_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "kra_revision_log"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      employee_id_of_user: { Args: { _user: string }; Returns: string }
      face_descriptor_distance: {
        Args: { _a: number[]; _b: number[] }
        Returns: number
      }
      find_duplicate_face: {
        Args: {
          _descriptor: number[]
          _employee_id: string
          _threshold?: number
        }
        Returns: {
          distance: number
          employee_code: string
          employee_id: string
          full_name: string
        }[]
      }
      fn_annual_eligibility: {
        Args: { _emp: string; _year: number }
        Returns: {
          eligible: boolean
          employment_type: string
          leave_days: number
          working_days: number
        }[]
      }
      fn_annual_score: {
        Args: { _emp: string; _year: number }
        Returns: {
          active_months: number
          average: number
          total: number
        }[]
      }
      fn_annual_tier: {
        Args: { _avg: number }
        Returns: Database["public"]["Enums"]["annual_appraisal_tier"]
      }
      fn_apply_annual_increment: {
        Args: { _appraisal_id: string; _effective_date: string }
        Returns: {
          active_months: number
          appraisal_year: number
          created_at: string
          created_by: string | null
          effective_date: string | null
          eligible: boolean
          employee_id: string
          employment_type_snapshot: string | null
          hr_recorded_at: string | null
          id: string
          increment_amount_paise: number | null
          increment_pct_final: number | null
          kra_summary: Json | null
          leader_approved_at: string | null
          leave_days: number
          manager_submitted_at: string | null
          manager_summary: string | null
          md_override: boolean
          new_ctc_paise: number | null
          previous_ctc_paise: number | null
          recommended_pct: number | null
          rejection_reason: string | null
          self_assessment: string | null
          status: Database["public"]["Enums"]["annual_appraisal_status"]
          tier: Database["public"]["Enums"]["annual_appraisal_tier"] | null
          total_score: number
          updated_at: string
          working_days: number
          yearly_average: number | null
        }
        SetofOptions: {
          from: "*"
          to: "annual_appraisals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_appraisal_increment_paise: {
        Args: {
          _budget_pct: number
          _ctc_paise: number
          _min_full: number
          _score: number
        }
        Returns: number
      }
      fn_assign_exit_gate1: { Args: { _exit_id: string }; Returns: undefined }
      fn_bonus_paise: {
        Args: { _approved_days: number; _confirmed: boolean; _monthly: number }
        Returns: number
      }
      fn_current_fy_quarter: {
        Args: { _at?: string }
        Returns: {
          fiscal_year: number
          quarter: number
          quarter_start: string
          revision_window_end: string
        }[]
      }
      fn_daily_wage_paise: { Args: { _monthly: number }; Returns: number }
      fn_eligible_months: { Args: { _approved_days: number }; Returns: number }
      fn_exit_clearance_pct: { Args: { _exit_id: string }; Returns: number }
      fn_exit_earned_salary_paise: {
        Args: {
          _employee_id: string
          _from_date: string
          _monthly_paise: number
          _to_date: string
        }
        Returns: number
      }
      fn_exit_notice_recovery_paise: {
        Args: {
          _monthly_paise: number
          _required_days: number
          _served_days: number
        }
        Returns: number
      }
      fn_monthly_weighted_score: {
        Args: {
          _a: number
          _r: number
          _s: number
          _tier: Database["public"]["Enums"]["app_role"]
        }
        Returns: number
      }
      fn_quarter_start: { Args: { _fy: number; _q: number }; Returns: string }
      generate_monthly_reviews: {
        Args: { _review_month?: string }
        Returns: number
      }
      get_all_subordinates: {
        Args: { _manager_employee_id: string }
        Returns: {
          depth: number
          employee_id: string
        }[]
      }
      get_direct_reports: {
        Args: { _user: string }
        Returns: {
          employee_id: string
        }[]
      }
      get_effective_shift: {
        Args: { _employee_id: string; _on_date: string }
        Returns: {
          break_minutes: number
          end_time: string
          source: string
          start_time: string
        }[]
      }
      get_or_create_dm: { Args: { _other_user: string }; Returns: string }
      get_or_create_roster_period: {
        Args: { p_month: string }
        Returns: {
          created_at: string
          grace_hours: number
          id: string
          individual_deadline: string
          leader_deadline: string
          manager_deadline: string
          month: string
          settled_levels: string[]
          supervisor_deadline: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "roster_periods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_subtree: {
        Args: { _user: string }
        Returns: {
          employee_id: string
        }[]
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_credit_27: {
        Args: { _emp: string; _target_month: number; _target_year: number }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_task_in_project: { Args: { _project_id: string }; Returns: boolean }
      is_channel_admin: {
        Args: { _channel: string; _user: string }
        Returns: boolean
      }
      is_channel_member: {
        Args: { _channel: string; _user: string }
        Returns: boolean
      }
      is_collab_parent_visible: { Args: { _task_id: string }; Returns: boolean }
      is_in_my_subtree: {
        Args: { _emp: string; _user: string }
        Returns: boolean
      }
      is_in_probation: { Args: { _emp: string }; Returns: boolean }
      is_my_report: { Args: { _emp: string; _user: string }; Returns: boolean }
      is_project_creator: { Args: { _project_id: string }; Returns: boolean }
      manages_employee: {
        Args: { _employee_id: string; _manager_user: string }
        Returns: boolean
      }
      manages_employee_recursive: {
        Args: { _employee_id: string; _manager_user: string }
        Returns: boolean
      }
      manages_task_assignee_in_project: {
        Args: { _project_id: string }
        Returns: boolean
      }
      mark_leave_attendance: {
        Args: { _employee_id: string; _end_date: string; _start_date: string }
        Returns: number
      }
      message_channel: { Args: { _msg: string }; Returns: string }
      min_tier_for_user: { Args: { _user_id: string }; Returns: number }
      my_team_employee_ids: { Args: never; Returns: string[] }
      points_totals: {
        Args: { _from?: string; _to?: string }
        Returns: {
          employee_id: string
          total: number
        }[]
      }
      recompute_employee_appraisal_state: {
        Args: { _employee_id: string }
        Returns: undefined
      }
      roster_pending_for: {
        Args: { p_employee: string; p_month: string }
        Returns: Json
      }
      seed_exit_checklist: { Args: { _exit_id: string }; Returns: undefined }
      tier_of: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: number
      }
      vault_decrypt: {
        Args: { _cipher: string; _key: string }
        Returns: string
      }
      vault_encrypt: { Args: { _key: string; _plain: string }; Returns: string }
      weekoff_balance: {
        Args: { _emp: string; _month: number; _year: number }
        Returns: number
      }
      worked_days_in_month: {
        Args: { _emp: string; _month: number; _year: number }
        Returns: number
      }
      would_create_cycle: {
        Args: { _employee_id: string; _new_manager_id: string }
        Returns: boolean
      }
    }
    Enums: {
      advance_status:
        | "pending_nominee"
        | "pending_hr"
        | "approved"
        | "rejected"
        | "repaid"
      annual_appraisal_status:
        | "DRAFT"
        | "AWAITING_MANAGER"
        | "AWAITING_LEADER"
        | "AWAITING_HR"
        | "FINALIZED"
        | "REJECTED"
      annual_appraisal_tier: "OPTIMISTIC" | "MODERATE" | "CONSERVATIVE" | "PIP"
      app_role: "MD" | "LEADER" | "MANAGER" | "SUPERVISOR" | "IC" | "HR"
      asset_condition: "GOOD" | "DAMAGED" | "LOST" | "NOT_RETURNED"
      attendance_source: "BIOMETRIC" | "ESL" | "MANUAL" | "MOBILE" | "WEB"
      attendance_status:
        | "PRESENT"
        | "ABSENT"
        | "HALF_DAY"
        | "LATE"
        | "ON_LEAVE"
        | "HOLIDAY"
        | "WEEK_OFF"
      biometric_device_status: "ACTIVE" | "PAUSED" | "REVOKED"
      biometric_punch_direction: "IN" | "OUT" | "UNKNOWN"
      bond_outcome: "NONE" | "RELEASED" | "FORFEITED"
      bonus_cycle_status: "UPCOMING" | "ACTIVE" | "LOCKED" | "PAST"
      bonus_eligibility_status:
        | "NOT_ELIGIBLE"
        | "IN_PROGRESS"
        | "ELIGIBLE"
        | "MAX_ELIGIBLE"
        | "COMPLETED"
      chat_channel_type: "DM" | "GROUP" | "COMMUNITY"
      chat_member_role: "ADMIN" | "MEMBER"
      clearance_dept:
        | "MANAGER"
        | "HR"
        | "IT"
        | "FINANCE"
        | "ADMIN"
        | "ASSET"
        | "DOCS"
        | "ADVANCE"
        | "BOND"
        | "ATTENDANCE"
        | "LEAVE"
        | "WELFARE"
      clearance_status: "PENDING" | "CLEARED" | "BLOCKED" | "NA"
      config_scope: "GLOBAL" | "LOCATION" | "ROLE"
      disciplinary_level: "L1" | "L2" | "L3" | "L4"
      disciplinary_severity:
        | "VERBAL"
        | "WRITTEN"
        | "FINAL_WARNING"
        | "SUSPENSION"
        | "TERMINATION"
      employee_lifecycle_stage:
        | "TRAINING"
        | "ONBOARDING"
        | "ACTIVE"
        | "REJECTED"
      employee_segment: "OPERATIONS" | "CORPORATE"
      employment_status:
        | "ACTIVE"
        | "PROBATION"
        | "NOTICE"
        | "SUSPENDED"
        | "TERMINATED"
        | "EXITED"
      employment_type: "NR" | "R"
      exit_approval_decision: "APPROVED" | "REJECTED" | "RETURNED"
      exit_letter_kind:
        | "RESIGNATION_ACCEPT"
        | "RELIEVING"
        | "EXPERIENCE"
        | "FNF_STATEMENT"
        | "NO_DUES"
        | "BOND_RELEASE"
        | "ASSET_CLEARANCE"
        | "EXIT_INTERVIEW"
      exit_status:
        | "DRAFT"
        | "PENDING_MANAGER"
        | "PENDING_DEPT_HEAD"
        | "PENDING_HR"
        | "PENDING_PAYROLL"
        | "PENDING_FINANCE"
        | "PENDING_FINAL"
        | "CLEARANCE"
        | "FNF_READY"
        | "FNF_APPROVED"
        | "PAID"
        | "RELIEVED"
        | "REJECTED"
        | "WITHDRAWN"
      exit_type:
        | "RESIGNATION"
        | "PROBATION_RESIGNATION"
        | "RETIREMENT"
        | "TERMINATION"
        | "MISCONDUCT_TERMINATION"
        | "ABSCONDING"
        | "MUTUAL"
        | "CONTRACT_END"
        | "DEATH"
        | "MEDICAL"
      fnf_line_kind: "EARNING" | "RECOVERY"
      fnf_status: "DRAFT" | "APPROVED" | "PAID"
      handbook_language: "EN" | "HI" | "TA"
      handbook_source_kind: "PDF" | "DOCX"
      handbook_status: "DRAFT" | "PUBLISHED" | "ARCHIVED"
      helpdesk_approval_gate:
        | "MANAGER"
        | "HR"
        | "DEPT_HEAD"
        | "FINANCE"
        | "IT"
        | "ADMIN"
        | "PAYROLL"
        | "MD"
      helpdesk_approval_status: "PENDING" | "APPROVED" | "REJECTED" | "SKIPPED"
      helpdesk_event_type:
        | "CREATED"
        | "ASSIGNED"
        | "STATUS_CHANGED"
        | "COMMENT"
        | "INTERNAL_NOTE"
        | "ATTACHMENT"
        | "APPROVAL_REQUESTED"
        | "APPROVED"
        | "REJECTED"
        | "ESCALATED"
        | "REOPENED"
        | "RATED"
        | "SLA_BREACHED"
      helpdesk_priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
      holiday_scope: "ALL" | "OPS" | "CORP"
      hr_letter_status:
        | "DRAFT"
        | "GENERATED"
        | "PRINTED"
        | "SIGNED"
        | "UPLOADED"
        | "VERIFIED"
        | "ARCHIVED"
      hr_letter_type:
        | "JOINING_BOND_AGREEMENT"
        | "OFFER"
        | "APPOINTMENT"
        | "EXPERIENCE"
        | "RELIEVING"
        | "OTHER"
      integration_service:
        | "ESL"
        | "BIOMETRIC"
        | "PAYROLL_BANK"
        | "WHATSAPP"
        | "EMAIL"
        | "SMS"
        | "OTHER"
      joining_bond_agreement_status:
        | "PENDING"
        | "GENERATED"
        | "PRINTED"
        | "SIGNED"
        | "UPLOADED"
        | "VERIFIED"
      joining_bond_event_type:
        | "CREATED"
        | "AGREEMENT_GENERATED"
        | "PRINTED"
        | "SIGNED"
        | "UPLOADED"
        | "VERIFIED"
        | "RELEASED"
        | "FORFEITED"
        | "REFUNDED"
        | "AMENDED"
      joining_bond_status: "ACTIVE" | "RELEASED" | "FORFEITED"
      kra_revision_status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"
      leave_type:
        | "CASUAL"
        | "SICK"
        | "EARNED"
        | "UNPAID"
        | "MATERNITY"
        | "PATERNITY"
        | "COMP_OFF"
        | "OTHER"
        | "WEEK_OFF"
        | "FESTIVAL"
        | "CREDIT_27"
        | "PERMISSION"
        | "HOME_LEAVE"
        | "FLEX_OFF"
        | "DIWALI"
        | "LWI"
      nr_bonus_status: "PENDING" | "PAID" | "CANCELLED"
      nr_cycle_state:
        | "ELIGIBLE"
        | "ENTITLEMENT_LEAVE"
        | "BREATHING"
        | "RETURNED"
        | "UNAPPROVED"
        | "ABSCONDED"
      observation_status: "NONE" | "UNDER_OBSERVATION" | "HIGH_RISK"
      off_preference: "WEEKLY_OFF" | "MONTHLY_LEAVE"
      onboarding_doc_status: "PENDING" | "APPROVED" | "REJECTED"
      onboarding_status:
        | "NOT_STARTED"
        | "IN_PROGRESS"
        | "PENDING_APPROVAL"
        | "APPROVED"
        | "REJECTED"
      payroll_calculation_type: "FIXED" | "PERCENTAGE" | "FORMULA"
      payroll_component_type: "EARNING" | "DEDUCTION"
      payroll_status: "DRAFT" | "PROCESSED" | "PAID" | "FAILED" | "ON_HOLD"
      perf_approval_action:
        | "SUBMIT"
        | "APPROVE"
        | "REJECT"
        | "REVISE"
        | "REOPEN"
      perf_assignment_scope:
        | "EMPLOYEE"
        | "DEPARTMENT"
        | "ROLE"
        | "BRANCH"
        | "DESIGNATION"
        | "ORG"
      perf_cycle_status: "DRAFT" | "OPEN" | "LOCKED" | "CLOSED"
      perf_cycle_type: "MONTHLY" | "QUARTERLY" | "HALF_YEARLY" | "ANNUAL"
      perf_frequency: "MONTHLY" | "QUARTERLY" | "HALF_YEARLY" | "YEARLY"
      perf_goal_type: "NUMERIC" | "PERCENTAGE" | "CURRENCY" | "BOOLEAN" | "TEXT"
      perf_kra_status: "ACTIVE" | "INACTIVE" | "ARCHIVED"
      perf_review_status:
        | "PENDING"
        | "IN_PROGRESS"
        | "APPROVED"
        | "REJECTED"
        | "CANCELLED"
      perf_revision_status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"
      perf_skill_category: "SKILL" | "KNOWLEDGE" | "BEHAVIOUR"
      perf_stage:
        | "SELF"
        | "SUPERVISOR"
        | "MANAGER"
        | "LEADER"
        | "MD"
        | "HR"
        | "DONE"
      policy_type: "OUTLET" | "FACTORY" | "CORPORATE"
      referral_lifecycle:
        | "SUBMITTED"
        | "UNDER_REVIEW"
        | "SCREENING"
        | "INTERVIEW_SCHEDULED"
        | "INTERVIEW_COMPLETED"
        | "SELECTED"
        | "OFFER_RELEASED"
        | "OFFER_ACCEPTED"
        | "JOINED"
        | "PROBATION"
        | "CONFIRMED"
        | "REWARD_ELIGIBLE"
        | "REWARD_PAID"
        | "REJECTED"
        | "WITHDRAWN"
      referral_payout_mode: "SALARY" | "INCENTIVE" | "MANUAL"
      referral_reward_state:
        | "NONE"
        | "ELIGIBLE"
        | "APPROVED"
        | "PAID"
        | "CANCELLED"
      religion:
        | "HINDU"
        | "MUSLIM"
        | "CHRISTIAN"
        | "JAIN"
        | "SIKH"
        | "BUDDHIST"
        | "OTHER"
      request_status:
        | "PENDING"
        | "APPROVED"
        | "REJECTED"
        | "CANCELLED"
        | "WITHDRAWN"
      roster_leave_status: "PENDING" | "APPROVED" | "REJECTED"
      salary_change_status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"
      salary_payment_mode: "BANK" | "CASH" | "BOTH"
      salary_payment_status: "PENDING" | "PAID" | "FAILED"
      shift_template_type:
        | "FIXED"
        | "ROTATIONAL"
        | "FLEXIBLE"
        | "SPLIT"
        | "NIGHT"
      ticket_category: "HR" | "IT" | "PAYROLL" | "FACILITIES" | "EXIT" | "OTHER"
      ticket_status: "OPEN" | "IN_PROGRESS" | "ON_HOLD" | "RESOLVED" | "CLOSED"
      welfare_source:
        | "LATE"
        | "SHORT_WORK"
        | "DISCIPLINARY"
        | "ABSCOND_FORFEIT"
        | "OTHER"
        | "PAYOUT"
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
      advance_status: [
        "pending_nominee",
        "pending_hr",
        "approved",
        "rejected",
        "repaid",
      ],
      annual_appraisal_status: [
        "DRAFT",
        "AWAITING_MANAGER",
        "AWAITING_LEADER",
        "AWAITING_HR",
        "FINALIZED",
        "REJECTED",
      ],
      annual_appraisal_tier: ["OPTIMISTIC", "MODERATE", "CONSERVATIVE", "PIP"],
      app_role: ["MD", "LEADER", "MANAGER", "SUPERVISOR", "IC", "HR"],
      asset_condition: ["GOOD", "DAMAGED", "LOST", "NOT_RETURNED"],
      attendance_source: ["BIOMETRIC", "ESL", "MANUAL", "MOBILE", "WEB"],
      attendance_status: [
        "PRESENT",
        "ABSENT",
        "HALF_DAY",
        "LATE",
        "ON_LEAVE",
        "HOLIDAY",
        "WEEK_OFF",
      ],
      biometric_device_status: ["ACTIVE", "PAUSED", "REVOKED"],
      biometric_punch_direction: ["IN", "OUT", "UNKNOWN"],
      bond_outcome: ["NONE", "RELEASED", "FORFEITED"],
      bonus_cycle_status: ["UPCOMING", "ACTIVE", "LOCKED", "PAST"],
      bonus_eligibility_status: [
        "NOT_ELIGIBLE",
        "IN_PROGRESS",
        "ELIGIBLE",
        "MAX_ELIGIBLE",
        "COMPLETED",
      ],
      chat_channel_type: ["DM", "GROUP", "COMMUNITY"],
      chat_member_role: ["ADMIN", "MEMBER"],
      clearance_dept: [
        "MANAGER",
        "HR",
        "IT",
        "FINANCE",
        "ADMIN",
        "ASSET",
        "DOCS",
        "ADVANCE",
        "BOND",
        "ATTENDANCE",
        "LEAVE",
        "WELFARE",
      ],
      clearance_status: ["PENDING", "CLEARED", "BLOCKED", "NA"],
      config_scope: ["GLOBAL", "LOCATION", "ROLE"],
      disciplinary_level: ["L1", "L2", "L3", "L4"],
      disciplinary_severity: [
        "VERBAL",
        "WRITTEN",
        "FINAL_WARNING",
        "SUSPENSION",
        "TERMINATION",
      ],
      employee_lifecycle_stage: [
        "TRAINING",
        "ONBOARDING",
        "ACTIVE",
        "REJECTED",
      ],
      employee_segment: ["OPERATIONS", "CORPORATE"],
      employment_status: [
        "ACTIVE",
        "PROBATION",
        "NOTICE",
        "SUSPENDED",
        "TERMINATED",
        "EXITED",
      ],
      employment_type: ["NR", "R"],
      exit_approval_decision: ["APPROVED", "REJECTED", "RETURNED"],
      exit_letter_kind: [
        "RESIGNATION_ACCEPT",
        "RELIEVING",
        "EXPERIENCE",
        "FNF_STATEMENT",
        "NO_DUES",
        "BOND_RELEASE",
        "ASSET_CLEARANCE",
        "EXIT_INTERVIEW",
      ],
      exit_status: [
        "DRAFT",
        "PENDING_MANAGER",
        "PENDING_DEPT_HEAD",
        "PENDING_HR",
        "PENDING_PAYROLL",
        "PENDING_FINANCE",
        "PENDING_FINAL",
        "CLEARANCE",
        "FNF_READY",
        "FNF_APPROVED",
        "PAID",
        "RELIEVED",
        "REJECTED",
        "WITHDRAWN",
      ],
      exit_type: [
        "RESIGNATION",
        "PROBATION_RESIGNATION",
        "RETIREMENT",
        "TERMINATION",
        "MISCONDUCT_TERMINATION",
        "ABSCONDING",
        "MUTUAL",
        "CONTRACT_END",
        "DEATH",
        "MEDICAL",
      ],
      fnf_line_kind: ["EARNING", "RECOVERY"],
      fnf_status: ["DRAFT", "APPROVED", "PAID"],
      handbook_language: ["EN", "HI", "TA"],
      handbook_source_kind: ["PDF", "DOCX"],
      handbook_status: ["DRAFT", "PUBLISHED", "ARCHIVED"],
      helpdesk_approval_gate: [
        "MANAGER",
        "HR",
        "DEPT_HEAD",
        "FINANCE",
        "IT",
        "ADMIN",
        "PAYROLL",
        "MD",
      ],
      helpdesk_approval_status: ["PENDING", "APPROVED", "REJECTED", "SKIPPED"],
      helpdesk_event_type: [
        "CREATED",
        "ASSIGNED",
        "STATUS_CHANGED",
        "COMMENT",
        "INTERNAL_NOTE",
        "ATTACHMENT",
        "APPROVAL_REQUESTED",
        "APPROVED",
        "REJECTED",
        "ESCALATED",
        "REOPENED",
        "RATED",
        "SLA_BREACHED",
      ],
      helpdesk_priority: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      holiday_scope: ["ALL", "OPS", "CORP"],
      hr_letter_status: [
        "DRAFT",
        "GENERATED",
        "PRINTED",
        "SIGNED",
        "UPLOADED",
        "VERIFIED",
        "ARCHIVED",
      ],
      hr_letter_type: [
        "JOINING_BOND_AGREEMENT",
        "OFFER",
        "APPOINTMENT",
        "EXPERIENCE",
        "RELIEVING",
        "OTHER",
      ],
      integration_service: [
        "ESL",
        "BIOMETRIC",
        "PAYROLL_BANK",
        "WHATSAPP",
        "EMAIL",
        "SMS",
        "OTHER",
      ],
      joining_bond_agreement_status: [
        "PENDING",
        "GENERATED",
        "PRINTED",
        "SIGNED",
        "UPLOADED",
        "VERIFIED",
      ],
      joining_bond_event_type: [
        "CREATED",
        "AGREEMENT_GENERATED",
        "PRINTED",
        "SIGNED",
        "UPLOADED",
        "VERIFIED",
        "RELEASED",
        "FORFEITED",
        "REFUNDED",
        "AMENDED",
      ],
      joining_bond_status: ["ACTIVE", "RELEASED", "FORFEITED"],
      kra_revision_status: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      leave_type: [
        "CASUAL",
        "SICK",
        "EARNED",
        "UNPAID",
        "MATERNITY",
        "PATERNITY",
        "COMP_OFF",
        "OTHER",
        "WEEK_OFF",
        "FESTIVAL",
        "CREDIT_27",
        "PERMISSION",
        "HOME_LEAVE",
        "FLEX_OFF",
        "DIWALI",
        "LWI",
      ],
      nr_bonus_status: ["PENDING", "PAID", "CANCELLED"],
      nr_cycle_state: [
        "ELIGIBLE",
        "ENTITLEMENT_LEAVE",
        "BREATHING",
        "RETURNED",
        "UNAPPROVED",
        "ABSCONDED",
      ],
      observation_status: ["NONE", "UNDER_OBSERVATION", "HIGH_RISK"],
      off_preference: ["WEEKLY_OFF", "MONTHLY_LEAVE"],
      onboarding_doc_status: ["PENDING", "APPROVED", "REJECTED"],
      onboarding_status: [
        "NOT_STARTED",
        "IN_PROGRESS",
        "PENDING_APPROVAL",
        "APPROVED",
        "REJECTED",
      ],
      payroll_calculation_type: ["FIXED", "PERCENTAGE", "FORMULA"],
      payroll_component_type: ["EARNING", "DEDUCTION"],
      payroll_status: ["DRAFT", "PROCESSED", "PAID", "FAILED", "ON_HOLD"],
      perf_approval_action: ["SUBMIT", "APPROVE", "REJECT", "REVISE", "REOPEN"],
      perf_assignment_scope: [
        "EMPLOYEE",
        "DEPARTMENT",
        "ROLE",
        "BRANCH",
        "DESIGNATION",
        "ORG",
      ],
      perf_cycle_status: ["DRAFT", "OPEN", "LOCKED", "CLOSED"],
      perf_cycle_type: ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "ANNUAL"],
      perf_frequency: ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"],
      perf_goal_type: ["NUMERIC", "PERCENTAGE", "CURRENCY", "BOOLEAN", "TEXT"],
      perf_kra_status: ["ACTIVE", "INACTIVE", "ARCHIVED"],
      perf_review_status: [
        "PENDING",
        "IN_PROGRESS",
        "APPROVED",
        "REJECTED",
        "CANCELLED",
      ],
      perf_revision_status: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      perf_skill_category: ["SKILL", "KNOWLEDGE", "BEHAVIOUR"],
      perf_stage: [
        "SELF",
        "SUPERVISOR",
        "MANAGER",
        "LEADER",
        "MD",
        "HR",
        "DONE",
      ],
      policy_type: ["OUTLET", "FACTORY", "CORPORATE"],
      referral_lifecycle: [
        "SUBMITTED",
        "UNDER_REVIEW",
        "SCREENING",
        "INTERVIEW_SCHEDULED",
        "INTERVIEW_COMPLETED",
        "SELECTED",
        "OFFER_RELEASED",
        "OFFER_ACCEPTED",
        "JOINED",
        "PROBATION",
        "CONFIRMED",
        "REWARD_ELIGIBLE",
        "REWARD_PAID",
        "REJECTED",
        "WITHDRAWN",
      ],
      referral_payout_mode: ["SALARY", "INCENTIVE", "MANUAL"],
      referral_reward_state: [
        "NONE",
        "ELIGIBLE",
        "APPROVED",
        "PAID",
        "CANCELLED",
      ],
      religion: [
        "HINDU",
        "MUSLIM",
        "CHRISTIAN",
        "JAIN",
        "SIKH",
        "BUDDHIST",
        "OTHER",
      ],
      request_status: [
        "PENDING",
        "APPROVED",
        "REJECTED",
        "CANCELLED",
        "WITHDRAWN",
      ],
      roster_leave_status: ["PENDING", "APPROVED", "REJECTED"],
      salary_change_status: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      salary_payment_mode: ["BANK", "CASH", "BOTH"],
      salary_payment_status: ["PENDING", "PAID", "FAILED"],
      shift_template_type: [
        "FIXED",
        "ROTATIONAL",
        "FLEXIBLE",
        "SPLIT",
        "NIGHT",
      ],
      ticket_category: ["HR", "IT", "PAYROLL", "FACILITIES", "EXIT", "OTHER"],
      ticket_status: ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED"],
      welfare_source: [
        "LATE",
        "SHORT_WORK",
        "DISCIPLINARY",
        "ABSCOND_FORFEIT",
        "OTHER",
        "PAYOUT",
      ],
    },
  },
} as const
