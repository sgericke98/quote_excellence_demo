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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      account_executives: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          is_active: boolean | null
          name: string
          region: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          region?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          region?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["message_role"]
          session_id: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["message_role"]
          session_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["message_role"]
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string | null
          id: string
          session_name: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          session_name?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          session_name?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      companies: {
        Row: {
          created_at: string | null
          id: string
          industry: string | null
          name: string
          region: string | null
          segment: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          industry?: string | null
          name: string
          region?: string | null
          segment?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          industry?: string | null
          name?: string
          region?: string | null
          segment?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      quote_validations: {
        Row: {
          created_at: string | null
          id: string
          message: string | null
          quote_id: string | null
          status: Database["public"]["Enums"]["validation_status"]
          updated_at: string | null
          validation_rule_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          message?: string | null
          quote_id?: string | null
          status: Database["public"]["Enums"]["validation_status"]
          updated_at?: string | null
          validation_rule_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          message?: string | null
          quote_id?: string | null
          status?: Database["public"]["Enums"]["validation_status"]
          updated_at?: string | null
          validation_rule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_validations_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_validations_validation_rule_id_fkey"
            columns: ["validation_rule_id"]
            isOneToOne: false
            referencedRelation: "validation_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          ai_chain_of_thought: Json | null
          account_executive_id: string | null
          billing_cadence: string | null
          channel: string | null
          close_date: string | null
          company_id: string | null
          competitor: string | null
          creation_status: Database["public"]["Enums"]["quote_creation_status"]
          created_at: string | null
          currency: string | null
          data_residency: string | null
          discount_percentage: number | null
          dpa_flag: string | null
          id: string
          industry: string | null
          list_price: number | null
          master_terms: string | null
          net_price: number | null
          opportunity_type: Database["public"]["Enums"]["opportunity_type"]
          approved_by_deal_desk: boolean
          price_book: string | null
          primary_sku: string | null
          probability: number | null
          product_family: string | null
          promo_eligibility: string | null
          quantity: number | null
          region: string | null
          segment: string | null
          status: Database["public"]["Enums"]["quote_status"]
          term_end: string | null
          term_length: string | null
          term_start: string | null
          total_validations: number | null
          total_value: number
          unit_of_measure: string | null
          updated_at: string | null
          validations_passed: number | null
        }
        Insert: {
          ai_chain_of_thought?: Json | null
          account_executive_id?: string | null
          billing_cadence?: string | null
          channel?: string | null
          close_date?: string | null
          company_id?: string | null
          competitor?: string | null
          creation_status?: Database["public"]["Enums"]["quote_creation_status"]
          created_at?: string | null
          currency?: string | null
          data_residency?: string | null
          discount_percentage?: number | null
          dpa_flag?: string | null
          id: string
          industry?: string | null
          list_price?: number | null
          master_terms?: string | null
          net_price?: number | null
          opportunity_type: Database["public"]["Enums"]["opportunity_type"]
          price_book?: string | null
          primary_sku?: string | null
          probability?: number | null
          product_family?: string | null
          promo_eligibility?: string | null
          quantity?: number | null
          region?: string | null
          segment?: string | null
          status: Database["public"]["Enums"]["quote_status"]
          term_end?: string | null
          term_length?: string | null
          term_start?: string | null
          total_validations?: number | null
          total_value: number
          unit_of_measure?: string | null
          updated_at?: string | null
          validations_passed?: number | null
          approved_by_deal_desk?: boolean
        }
        Update: {
          ai_chain_of_thought?: Json | null
          account_executive_id?: string | null
          billing_cadence?: string | null
          channel?: string | null
          close_date?: string | null
          company_id?: string | null
          competitor?: string | null
          creation_status?: Database["public"]["Enums"]["quote_creation_status"]
          created_at?: string | null
          currency?: string | null
          data_residency?: string | null
          discount_percentage?: number | null
          dpa_flag?: string | null
          id?: string
          industry?: string | null
          list_price?: number | null
          master_terms?: string | null
          net_price?: number | null
          opportunity_type?: Database["public"]["Enums"]["opportunity_type"]
          price_book?: string | null
          primary_sku?: string | null
          probability?: number | null
          product_family?: string | null
          promo_eligibility?: string | null
          quantity?: number | null
          region?: string | null
          segment?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          term_end?: string | null
          term_length?: string | null
          term_start?: string | null
          total_validations?: number | null
          total_value?: number
          unit_of_measure?: string | null
          updated_at?: string | null
          validations_passed?: number | null
          approved_by_deal_desk?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "quotes_account_executive_id_fkey"
            columns: ["account_executive_id"]
            isOneToOne: false
            referencedRelation: "account_executives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      validation_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      validation_rules: {
        Row: {
          category_id: string
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean | null
          metadata: Json
          name: string
          rule_config: Json
          rule_type: string
          status: Database["public"]["Enums"]["validation_rule_status"]
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          category_id: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          metadata?: Json
          name: string
          rule_config?: Json
          rule_type?: string
          status?: Database["public"]["Enums"]["validation_rule_status"]
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          category_id?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          metadata?: Json
          name?: string
          rule_config?: Json
          rule_type?: string
          status?: Database["public"]["Enums"]["validation_rule_status"]
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "validation_rules_category_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "validation_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_operations: {
        Row: {
          id: string
          user_id: string | null
          organization_id: string | null
          operation_type: Database["public"]["Enums"]["ai_operation_type"]
          input_hash: string
          output_hash: string | null
          model: string
          input_tokens: number
          output_tokens: number
          total_tokens: number
          estimated_cost: number
          success: boolean
          error_message: string | null
          correlation_id: string
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          organization_id?: string | null
          operation_type: Database["public"]["Enums"]["ai_operation_type"]
          input_hash: string
          output_hash?: string | null
          model: string
          input_tokens?: number
          output_tokens?: number
          total_tokens?: number
          estimated_cost?: number
          success?: boolean
          error_message?: string | null
          correlation_id: string
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          organization_id?: string | null
          operation_type?: Database["public"]["Enums"]["ai_operation_type"]
          input_hash?: string
          output_hash?: string | null
          model?: string
          input_tokens?: number
          output_tokens?: number
          total_tokens?: number
          estimated_cost?: number
          success?: boolean
          error_message?: string | null
          correlation_id?: string
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
      ai_usage_metrics: {
        Row: {
          id: string
          user_id: string | null
          organization_id: string | null
          operation_type: string
          model: string
          input_tokens: number
          output_tokens: number
          total_tokens: number
          estimated_cost: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          organization_id?: string | null
          operation_type: string
          model: string
          input_tokens?: number
          output_tokens?: number
          total_tokens?: number
          estimated_cost?: number
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          organization_id?: string | null
          operation_type?: string
          model?: string
          input_tokens?: number
          output_tokens?: number
          total_tokens?: number
          estimated_cost?: number
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_quote_statistics: {
        Args: never
        Returns: {
          auto_accept_count: number
          auto_accept_percentage: number
          auto_fail_count: number
          auto_fail_percentage: number
          flag_review_count: number
          flag_review_percentage: number
          total_quotes: number
        }[]
      }
      get_quote_validation_results: {
        Args: { quote_id_param: string }
        Returns: {
          category: string
          message: string
          status: Database["public"]["Enums"]["validation_status"]
          validation_name: string
        }[]
      }
      get_quotes_by_account_executive: {
        Args: never
        Returns: {
          account_executive: string
          auto_accept_count: number
          auto_fail_count: number
          flag_review_count: number
          quote_count: number
        }[]
      }
    }
    Enums: {
      message_role: "user" | "assistant"
      opportunity_type: "New Business" | "Expansion" | "Renewal"
      quote_creation_status: "approved" | "to_be_reviewed" | "discarded"
      quote_status: "auto-accept" | "auto-fail" | "flag-review" | "draft"
      validation_rule_status: "draft" | "active" | "archived"
      validation_status: "passed" | "failed" | "warning"
      ai_operation_type: "quote_processing" | "rule_authoring" | "validation" | "other"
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
      message_role: ["user", "assistant"],
      opportunity_type: ["New Business", "Expansion", "Renewal"],
      quote_creation_status: ["approved", "to_be_reviewed", "discarded"],
      quote_status: ["auto-accept", "auto-fail", "flag-review", "draft"],
      validation_rule_status: ["draft", "active", "archived"],
      validation_status: ["passed", "failed", "warning"],
      ai_operation_type: ["quote_processing", "rule_authoring", "validation", "other"],
    },
  },
} as const