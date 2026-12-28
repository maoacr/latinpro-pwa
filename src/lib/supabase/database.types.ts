// Generated from the local database: pnpm exec supabase gen types --lang typescript --local. Do not edit by hand.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"breb_keys": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"key": string,"label": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"key": string,"label"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"key"?: string,"label"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"disciplines": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"enrollments": {
                  Row: {
                    "athlete_id": string,"created_at": string,"discipline_id": string,"id": string,"level": number | null,"modality": Database["public"]['Enums']["modality"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"created_at"?: string,"discipline_id": string,"id"?: string,"level"?: number | null,"modality": Database["public"]['Enums']["modality"],"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"created_at"?: string,"discipline_id"?: string,"id"?: string,"level"?: number | null,"modality"?: Database["public"]['Enums']["modality"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_discipline_id_fkey"
      columns: ["discipline_id"]
isOneToOne: false
      referencedRelation: "disciplines"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "coach_id": string,"created_at": string,"discipline_id": string,"id": string,"level": number | null,"modality": Database["public"]['Enums']["modality"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id": string,"created_at"?: string,"discipline_id": string,"id"?: string,"level"?: number | null,"modality": Database["public"]['Enums']["modality"],"updated_at"?: string
                  }
                  Update: {
                    "coach_id"?: string,"created_at"?: string,"discipline_id"?: string,"id"?: string,"level"?: number | null,"modality"?: Database["public"]['Enums']["modality"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "groups_discipline_id_fkey"
      columns: ["discipline_id"]
isOneToOne: false
      referencedRelation: "disciplines"
      referencedColumns: ["id"]
    }
                  ]
                },"login_attempts": {
                  Row: {
                    "at": string,"id": number,"ip": unknown,"success": boolean,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: never,"ip"?: unknown,"success": boolean,"username": string
                  }
                  Update: {
                    "at"?: string,"id"?: never,"ip"?: unknown,"success"?: boolean,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"packages": {
                  Row: {
                    "active": boolean,"classes_per_month": number,"created_at": string,"discipline_id": string,"id": string,"level": number | null,"modality": Database["public"]['Enums']["modality"],"name": string,"price_cop": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"classes_per_month": number,"created_at"?: string,"discipline_id": string,"id"?: string,"level"?: number | null,"modality": Database["public"]['Enums']["modality"],"name": string,"price_cop": number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"classes_per_month"?: number,"created_at"?: string,"discipline_id"?: string,"id"?: string,"level"?: number | null,"modality"?: Database["public"]['Enums']["modality"],"name"?: string,"price_cop"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packages_discipline_id_fkey"
      columns: ["discipline_id"]
isOneToOne: false
      referencedRelation: "disciplines"
      referencedColumns: ["id"]
    }
                  ]
                },"personalized_tiers": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"price_cop": number,"quantity": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"price_cop": number,"quantity": number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"price_cop"?: number,"quantity"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"doc_number": string,"doc_type": Database["public"]['Enums']["doc_type"],"first_name": string,"first_surname": string,"id": string,"is_minor": boolean,"onboarding_completed_at": string | null,"role": Database["public"]['Enums']["app_role"],"second_name": string | null,"second_surname": string | null,"status": Database["public"]['Enums']["account_status"],"status_reason": string | null,"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"doc_number": string,"doc_type": Database["public"]['Enums']["doc_type"],"first_name": string,"first_surname": string,"id": string,"is_minor"?: boolean,"onboarding_completed_at"?: string | null,"role": Database["public"]['Enums']["app_role"],"second_name"?: string | null,"second_surname"?: string | null,"status"?: Database["public"]['Enums']["account_status"],"status_reason"?: string | null,"updated_at"?: string,"username": string
                  }
                  Update: {
                    "created_at"?: string,"doc_number"?: string,"doc_type"?: Database["public"]['Enums']["doc_type"],"first_name"?: string,"first_surname"?: string,"id"?: string,"is_minor"?: boolean,"onboarding_completed_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"second_name"?: string | null,"second_surname"?: string | null,"status"?: Database["public"]['Enums']["account_status"],"status_reason"?: string | null,"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"schedules": {
                  Row: {
                    "created_at": string,"ends_at": string,"group_id": string,"id": string,"starts_at": string,"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"group_id": string,"id"?: string,"starts_at": string,"updated_at"?: string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"group_id"?: string,"id"?: string,"starts_at"?: string,"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedules_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "is_public": boolean,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "is_public"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "is_public"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "assert_profile_role":
{ Args: { "p_context": string,"p_profile_id": string,"p_require_active": boolean,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"athlete_has_scope":
{ Args: { "p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"] }; Returns: boolean
                           },
"coach_has_scope":
{ Args: { "p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"] }; Returns: boolean
                           },
"coach_teaches_athlete":
{ Args: { "p_athlete_id": string }; Returns: boolean
                           },
"current_app_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            "account_status": "active"|"inactive"|"retired","app_role": "admin"|"coach"|"athlete","doc_type": "CC"|"TI","modality": "competitive"|"recreational"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_status": ["active", "inactive", "retired"],"app_role": ["admin", "coach", "athlete"],"doc_type": ["CC", "TI"],"modality": ["competitive", "recreational"]
          }
        }
} as const
