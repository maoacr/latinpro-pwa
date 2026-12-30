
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
            "athlete_group_memberships": {
                  Row: {
                    "athlete_id": string,"created_at": string,"created_by": string | null,"from_date": string,"group_id": string,"id": string,"to_date": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"created_at"?: string,"created_by"?: string | null,"from_date": string,"group_id": string,"id"?: string,"to_date"?: string | null
                  }
                  Update: {
                    "athlete_id"?: string,"created_at"?: string,"created_by"?: string | null,"from_date"?: string,"group_id"?: string,"id"?: string,"to_date"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "athlete_group_memberships_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "athlete_group_memberships_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "athlete_group_memberships_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance": {
                  Row: {
                    "athlete_id": string,"class_date": string,"created_at": string,"ends_at": string,"group_id": string | null,"group_name": string,"id": string,"mark_id": string,"marked_at": string,"marked_by": string | null,"starts_at": string,"status": Database["public"]['Enums']["attendance_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"class_date": string,"created_at"?: string,"ends_at": string,"group_id"?: string | null,"group_name": string,"id"?: string,"mark_id": string,"marked_at": string,"marked_by"?: string | null,"starts_at": string,"status": Database["public"]['Enums']["attendance_status"],"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"class_date"?: string,"created_at"?: string,"ends_at"?: string,"group_id"?: string | null,"group_name"?: string,"id"?: string,"mark_id"?: string,"marked_at"?: string,"marked_by"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["attendance_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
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
                    "account_holder": string | null,"active": boolean,"created_at": string,"id": string,"key": string,"label": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_holder"?: string | null,"active"?: boolean,"created_at"?: string,"id"?: string,"key": string,"label"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "account_holder"?: string | null,"active"?: boolean,"created_at"?: string,"id"?: string,"key"?: string,"label"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"charge_adjustments": {
                  Row: {
                    "actor_id": string | null,"at": string,"charge_id": string,"id": number,"new_classes": number,"new_total_cop": number,"previous_classes": number,"previous_total_cop": number,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"at"?: string,"charge_id": string,"id"?: never,"new_classes": number,"new_total_cop": number,"previous_classes": number,"previous_total_cop": number,"reason": string
                  }
                  Update: {
                    "actor_id"?: string | null,"at"?: string,"charge_id"?: string,"id"?: never,"new_classes"?: number,"new_total_cop"?: number,"previous_classes"?: number,"previous_total_cop"?: number,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "charge_adjustments_charge_id_fkey"
      columns: ["charge_id"]
isOneToOne: false
      referencedRelation: "monthly_charges"
      referencedColumns: ["id"]
    }
                  ]
                },"consents": {
                  Row: {
                    "accepted_at": string,"declaration_accepted": boolean,"guardian_doc_number": string | null,"guardian_doc_type": Database["public"]['Enums']["doc_type"] | null,"guardian_first_name": string | null,"guardian_first_surname": string | null,"guardian_full_name": string | null,"guardian_relationship": string | null,"guardian_second_name": string | null,"guardian_second_surname": string | null,"id": number,"ip": unknown,"legal_document_id": string,"profile_id": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"declaration_accepted"?: boolean,"guardian_doc_number"?: string | null,"guardian_doc_type"?: Database["public"]['Enums']["doc_type"] | null,"guardian_first_name"?: string | null,"guardian_first_surname"?: string | null,"guardian_full_name"?: string | null,"guardian_relationship"?: string | null,"guardian_second_name"?: string | null,"guardian_second_surname"?: string | null,"id"?: never,"ip"?: unknown,"legal_document_id": string,"profile_id": string,"user_agent"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string,"declaration_accepted"?: boolean,"guardian_doc_number"?: string | null,"guardian_doc_type"?: Database["public"]['Enums']["doc_type"] | null,"guardian_first_name"?: string | null,"guardian_first_surname"?: string | null,"guardian_full_name"?: string | null,"guardian_relationship"?: string | null,"guardian_second_name"?: string | null,"guardian_second_surname"?: string | null,"id"?: never,"ip"?: unknown,"legal_document_id"?: string,"profile_id"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_legal_document_id_fkey"
      columns: ["legal_document_id"]
isOneToOne: false
      referencedRelation: "legal_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"disciplines": {
                  Row: {
                    "active": boolean,"created_at": string,"has_levels": boolean,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"has_levels"?: boolean,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"has_levels"?: boolean,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"enrollment_level_history": {
                  Row: {
                    "created_at": string,"created_by": string | null,"effective_from": string,"enrollment_id": string,"id": string,"level": number | null,"modality": Database["public"]['Enums']["modality"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"effective_from": string,"enrollment_id": string,"id"?: string,"level"?: number | null,"modality": Database["public"]['Enums']["modality"]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"effective_from"?: string,"enrollment_id"?: string,"id"?: string,"level"?: number | null,"modality"?: Database["public"]['Enums']["modality"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollment_level_history_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollment_level_history_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    }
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
                    "coach_id": string,"created_at": string,"discipline_id": string,"id": string,"level": number | null,"modality": Database["public"]['Enums']["modality"],"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id": string,"created_at"?: string,"discipline_id": string,"id"?: string,"level"?: number | null,"modality": Database["public"]['Enums']["modality"],"name": string,"updated_at"?: string
                  }
                  Update: {
                    "coach_id"?: string,"created_at"?: string,"discipline_id"?: string,"id"?: string,"level"?: number | null,"modality"?: Database["public"]['Enums']["modality"],"name"?: string,"updated_at"?: string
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
                },"guardians": {
                  Row: {
                    "athlete_id": string,"created_at": string,"doc_number": string | null,"doc_type": Database["public"]['Enums']["doc_type"] | null,"first_name": string | null,"first_surname": string | null,"full_name": string,"id": string,"is_primary": boolean,"phone": string,"relationship": string,"second_name": string | null,"second_surname": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"created_at"?: string,"doc_number"?: string | null,"doc_type"?: Database["public"]['Enums']["doc_type"] | null,"first_name"?: string | null,"first_surname"?: string | null,"full_name": string,"id"?: string,"is_primary"?: boolean,"phone": string,"relationship": string,"second_name"?: string | null,"second_surname"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"created_at"?: string,"doc_number"?: string | null,"doc_type"?: Database["public"]['Enums']["doc_type"] | null,"first_name"?: string | null,"first_surname"?: string | null,"full_name"?: string,"id"?: string,"is_primary"?: boolean,"phone"?: string,"relationship"?: string,"second_name"?: string | null,"second_surname"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "guardians_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"health_data": {
                  Row: {
                    "allergies": string | null,"blood_type": string | null,"conditions": string | null,"created_at": string,"eps": string | null,"medications": string | null,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergies"?: string | null,"blood_type"?: string | null,"conditions"?: string | null,"created_at"?: string,"eps"?: string | null,"medications"?: string | null,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allergies"?: string | null,"blood_type"?: string | null,"conditions"?: string | null,"created_at"?: string,"eps"?: string | null,"medications"?: string | null,"profile_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "health_data_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"legal_documents": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["legal_document_kind"],"published_at": string | null,"title": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["legal_document_kind"],"published_at"?: string | null,"title": string,"version": number
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["legal_document_kind"],"published_at"?: string | null,"title"?: string,"version"?: number
                  }
                  Relationships: [
                    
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
                },"monthly_charges": {
                  Row: {
                    "athlete_id": string,"classes_included": number | null,"created_at": string,"created_by": string | null,"due_on": string | null,"group_id": string | null,"id": string,"kind": Database["public"]['Enums']["charge_kind"],"note": string | null,"package_classes_per_month": number | null,"package_id": string | null,"package_name": string | null,"package_price_cop": number | null,"period": string,"personalized_amount_cop": number,"personalized_qty": number,"personalized_tier_id": string | null,"personalized_unit_price_cop": number | null,"plan_selection_id": string | null,"total_cop": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"classes_included"?: number | null,"created_at"?: string,"created_by"?: string | null,"due_on"?: never,"group_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["charge_kind"],"note"?: string | null,"package_classes_per_month"?: number | null,"package_id"?: string | null,"package_name"?: string | null,"package_price_cop"?: number | null,"period": string,"personalized_amount_cop"?: number,"personalized_qty"?: number,"personalized_tier_id"?: string | null,"personalized_unit_price_cop"?: number | null,"plan_selection_id"?: string | null,"total_cop": number
                  }
                  Update: {
                    "athlete_id"?: string,"classes_included"?: number | null,"created_at"?: string,"created_by"?: string | null,"due_on"?: never,"group_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["charge_kind"],"note"?: string | null,"package_classes_per_month"?: number | null,"package_id"?: string | null,"package_name"?: string | null,"package_price_cop"?: number | null,"period"?: string,"personalized_amount_cop"?: number,"personalized_qty"?: number,"personalized_tier_id"?: string | null,"personalized_unit_price_cop"?: number | null,"plan_selection_id"?: string | null,"total_cop"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "monthly_charges_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_charges_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_charges_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_charges_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_charges_personalized_tier_id_fkey"
      columns: ["personalized_tier_id"]
isOneToOne: false
      referencedRelation: "personalized_tiers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_charges_plan_selection_id_fkey"
      columns: ["plan_selection_id"]
isOneToOne: false
      referencedRelation: "plan_selections"
      referencedColumns: ["id"]
    }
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
                },"payment_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"from_status": Database["public"]['Enums']["payment_status"] | null,"id": number,"payment_id": string,"reason": string | null,"receipt_path": string | null,"to_status": Database["public"]['Enums']["payment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"from_status"?: Database["public"]['Enums']["payment_status"] | null,"id"?: never,"payment_id": string,"reason"?: string | null,"receipt_path"?: string | null,"to_status": Database["public"]['Enums']["payment_status"]
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"from_status"?: Database["public"]['Enums']["payment_status"] | null,"id"?: never,"payment_id"?: string,"reason"?: string | null,"receipt_path"?: string | null,"to_status"?: Database["public"]['Enums']["payment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_events_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "athlete_id": string,"charge_id": string,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"id": string,"manual": boolean,"manual_note": string | null,"paid_on": string | null,"receipt_checksum": string | null,"receipt_deleted_at": string | null,"receipt_expires_at": string | null,"receipt_mime_type": string | null,"receipt_path": string | null,"receipt_size_bytes": number | null,"rejection_reason": string | null,"status": Database["public"]['Enums']["payment_status"],"submitted_at": string | null,"transfer_reference": string | null,"updated_at": string,"payment_grant_purchased_credits": undefined | null
                  }
                  ComputedFields: "payment_grant_purchased_credits"
                  Insert: {
                    "athlete_id": string,"charge_id": string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"manual"?: boolean,"manual_note"?: string | null,"paid_on"?: string | null,"receipt_checksum"?: string | null,"receipt_deleted_at"?: string | null,"receipt_expires_at"?: string | null,"receipt_mime_type"?: string | null,"receipt_path"?: string | null,"receipt_size_bytes"?: number | null,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"submitted_at"?: string | null,"transfer_reference"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"charge_id"?: string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"manual"?: boolean,"manual_note"?: string | null,"paid_on"?: string | null,"receipt_checksum"?: string | null,"receipt_deleted_at"?: string | null,"receipt_expires_at"?: string | null,"receipt_mime_type"?: string | null,"receipt_path"?: string | null,"receipt_size_bytes"?: number | null,"rejection_reason"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"submitted_at"?: string | null,"transfer_reference"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_charge_id_fkey"
      columns: ["charge_id"]
isOneToOne: true
      referencedRelation: "monthly_charges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"personal_data": {
                  Row: {
                    "address": string | null,"address_cross_number": string | null,"address_cross_suffix": string | null,"address_detail": string | null,"address_floor": string | null,"address_other": string | null,"address_place_name": string | null,"address_place_type": string | null,"address_plate": string | null,"address_road_number": string | null,"address_road_suffix": string | null,"address_road_type": string | null,"address_tower": string | null,"address_unit": string | null,"birth_date": string | null,"city": string | null,"completed_at": string | null,"created_at": string,"emergency_first_name": string | null,"emergency_first_surname": string | null,"emergency_name": string | null,"emergency_phone": string | null,"emergency_second_name": string | null,"emergency_second_surname": string | null,"neighborhood": string | null,"phone": string | null,"photo_path": string | null,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"address_cross_number"?: string | null,"address_cross_suffix"?: string | null,"address_detail"?: string | null,"address_floor"?: string | null,"address_other"?: string | null,"address_place_name"?: string | null,"address_place_type"?: string | null,"address_plate"?: string | null,"address_road_number"?: string | null,"address_road_suffix"?: string | null,"address_road_type"?: string | null,"address_tower"?: string | null,"address_unit"?: string | null,"birth_date"?: string | null,"city"?: string | null,"completed_at"?: string | null,"created_at"?: string,"emergency_first_name"?: string | null,"emergency_first_surname"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"emergency_second_name"?: string | null,"emergency_second_surname"?: string | null,"neighborhood"?: string | null,"phone"?: string | null,"photo_path"?: string | null,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"address_cross_number"?: string | null,"address_cross_suffix"?: string | null,"address_detail"?: string | null,"address_floor"?: string | null,"address_other"?: string | null,"address_place_name"?: string | null,"address_place_type"?: string | null,"address_plate"?: string | null,"address_road_number"?: string | null,"address_road_suffix"?: string | null,"address_road_type"?: string | null,"address_tower"?: string | null,"address_unit"?: string | null,"birth_date"?: string | null,"city"?: string | null,"completed_at"?: string | null,"created_at"?: string,"emergency_first_name"?: string | null,"emergency_first_surname"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"emergency_second_name"?: string | null,"emergency_second_surname"?: string | null,"neighborhood"?: string | null,"phone"?: string | null,"photo_path"?: string | null,"profile_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_data_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"personalized_credit_entries": {
                  Row: {
                    "athlete_id": string,"charge_id": string | null,"class_session_id": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": Database["public"]['Enums']["credit_entry_kind"],"period": string,"quantity": number,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"charge_id"?: string | null,"class_session_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["credit_entry_kind"],"period": string,"quantity": number,"reason"?: string | null
                  }
                  Update: {
                    "athlete_id"?: string,"charge_id"?: string | null,"class_session_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["credit_entry_kind"],"period"?: string,"quantity"?: number,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "personalized_credit_entries_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personalized_credit_entries_charge_id_fkey"
      columns: ["charge_id"]
isOneToOne: false
      referencedRelation: "monthly_charges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personalized_credit_entries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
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
                },"plan_selections": {
                  Row: {
                    "athlete_id": string,"created_at": string,"created_by": string | null,"effective_month": string,"id": string,"package_id": string,"personalized_qty": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"created_at"?: string,"created_by"?: string | null,"effective_month": string,"id"?: string,"package_id": string,"personalized_qty"?: number
                  }
                  Update: {
                    "athlete_id"?: string,"created_at"?: string,"created_by"?: string | null,"effective_month"?: string,"id"?: string,"package_id"?: string,"personalized_qty"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_selections_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_selections_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_selections_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"doc_number": string,"doc_type": Database["public"]['Enums']["doc_type"],"first_name": string,"first_surname": string,"id": string,"is_minor": boolean,"onboarding_completed_at": string | null,"role": Database["public"]['Enums']["app_role"],"second_name": string | null,"second_surname": string | null,"status": Database["public"]['Enums']["account_status"],"status_reason": string | null,"status_reason_kind": Database["public"]['Enums']["status_reason_kind"] | null,"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"doc_number": string,"doc_type": Database["public"]['Enums']["doc_type"],"first_name": string,"first_surname": string,"id": string,"is_minor"?: boolean,"onboarding_completed_at"?: string | null,"role": Database["public"]['Enums']["app_role"],"second_name"?: string | null,"second_surname"?: string | null,"status"?: Database["public"]['Enums']["account_status"],"status_reason"?: string | null,"status_reason_kind"?: Database["public"]['Enums']["status_reason_kind"] | null,"updated_at"?: string,"username": string
                  }
                  Update: {
                    "created_at"?: string,"doc_number"?: string,"doc_type"?: Database["public"]['Enums']["doc_type"],"first_name"?: string,"first_surname"?: string,"id"?: string,"is_minor"?: boolean,"onboarding_completed_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"second_name"?: string | null,"second_surname"?: string | null,"status"?: Database["public"]['Enums']["account_status"],"status_reason"?: string | null,"status_reason_kind"?: Database["public"]['Enums']["status_reason_kind"] | null,"updated_at"?: string,"username"?: string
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
            "adjust_first_month_charge":
{ Args: { "p_amount_cop": number,"p_charge_id": string,"p_classes": number,"p_reason": string }; Returns: {
              "athlete_id": string,
"classes_included": number | null,
"created_at": string,
"created_by": string | null,
"due_on": string | null,
"group_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["charge_kind"],
"note": string | null,
"package_classes_per_month": number | null,
"package_id": string | null,
"package_name": string | null,
"package_price_cop": number | null,
"period": string,
"personalized_amount_cop": number,
"personalized_qty": number,
"personalized_tier_id": string | null,
"personalized_unit_price_cop": number | null,
"plan_selection_id": string | null,
"total_cop": number
            }
                          SetofOptions: {
        from: "*"
        to: "monthly_charges"
        isOneToOne: true
        isSetofReturn: false
      } },
"apply_scheduled_level_changes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"assert_discipline_modality":
{ Args: { "p_discipline_id": string,"p_modality": Database["public"]['Enums']["modality"] }; Returns: undefined
                           },
"assert_profile_role":
{ Args: { "p_context": string,"p_profile_id": string,"p_require_active": boolean,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"athlete_alerts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"athlete_attendance":
{ Args: { "p_athlete_id": string,"p_month": string }; Returns: Json
                           },
"athlete_has_scope":
{ Args: { "p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"] }; Returns: boolean
                           },
"attendance_board":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"attendance_classes":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "class_date": string,"ends_at": string,"group_id": string,"starts_at": string
            }[]
                           },
"attendance_coach_days":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"attendance_log":
{ Args: { "p_class_date": string,"p_group_id": string,"p_starts_at": string }; Returns: Json
                           },
"bogota_date":
{ Args: { "p_at": string }; Returns: string
                           },
"bogota_month":
{ Args: { "p_at": string }; Returns: string
                           },
"cancel_plan_change":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"cancel_scheduled_level_change":
{ Args: { "p_entry_id": string }; Returns: undefined
                           },
"choose_plan":
{ Args: { "p_package_id": string,"p_personalized_qty": number }; Returns: {
              "athlete_id": string,
"created_at": string,
"created_by": string | null,
"effective_month": string,
"id": string,
"package_id": string,
"personalized_qty": number
            }
                          SetofOptions: {
        from: "*"
        to: "plan_selections"
        isOneToOne: true
        isSetofReturn: false
      } },
"choose_plan_at":
{ Args: { "p_at": string,"p_package_id": string,"p_personalized_qty": number }; Returns: {
              "athlete_id": string,
"created_at": string,
"created_by": string | null,
"effective_month": string,
"id": string,
"package_id": string,
"personalized_qty": number
            }
                          SetofOptions: {
        from: "*"
        to: "plan_selections"
        isOneToOne: true
        isSetofReturn: false
      } },
"coach_has_scope":
{ Args: { "p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"] }; Returns: boolean
                           },
"coach_leads_group":
{ Args: { "p_group_id": string }; Returns: boolean
                           },
"coach_teaches_athlete":
{ Args: { "p_athlete_id": string }; Returns: boolean
                           },
"confirm_manual_payment":
{ Args: { "p_note": string,"p_payment_id": string }; Returns: {
              "athlete_id": string,
"charge_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"id": string,
"manual": boolean,
"manual_note": string | null,
"paid_on": string | null,
"receipt_checksum": string | null,
"receipt_deleted_at": string | null,
"receipt_expires_at": string | null,
"receipt_mime_type": string | null,
"receipt_path": string | null,
"receipt_size_bytes": number | null,
"rejection_reason": string | null,
"status": Database["public"]['Enums']["payment_status"],
"submitted_at": string | null,
"transfer_reference": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_payment":
{ Args: { "p_payment_id": string }; Returns: {
              "athlete_id": string,
"charge_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"id": string,
"manual": boolean,
"manual_note": string | null,
"paid_on": string | null,
"receipt_checksum": string | null,
"receipt_deleted_at": string | null,
"receipt_expires_at": string | null,
"receipt_mime_type": string | null,
"receipt_path": string | null,
"receipt_size_bytes": number | null,
"rejection_reason": string | null,
"status": Database["public"]['Enums']["payment_status"],
"submitted_at": string | null,
"transfer_reference": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_manual_first_month_charge":
{ Args: { "p_amount_cop": number,"p_athlete_id": string,"p_classes_included": number,"p_group_id"?: string,"p_note"?: string,"p_period": string }; Returns: {
              "athlete_id": string,
"classes_included": number | null,
"created_at": string,
"created_by": string | null,
"due_on": string | null,
"group_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["charge_kind"],
"note": string | null,
"package_classes_per_month": number | null,
"package_id": string | null,
"package_name": string | null,
"package_price_cop": number | null,
"period": string,
"personalized_amount_cop": number,
"personalized_qty": number,
"personalized_tier_id": string | null,
"personalized_unit_price_cop": number | null,
"plan_selection_id": string | null,
"total_cop": number
            }
                          SetofOptions: {
        from: "*"
        to: "monthly_charges"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_manual_first_month_charge_at":
{ Args: { "p_amount_cop": number,"p_at": string,"p_athlete_id": string,"p_classes_included": number,"p_group_id": string,"p_note": string,"p_period": string }; Returns: {
              "athlete_id": string,
"classes_included": number | null,
"created_at": string,
"created_by": string | null,
"due_on": string | null,
"group_id": string | null,
"id": string,
"kind": Database["public"]['Enums']["charge_kind"],
"note": string | null,
"package_classes_per_month": number | null,
"package_id": string | null,
"package_name": string | null,
"package_price_cop": number | null,
"period": string,
"personalized_amount_cop": number,
"personalized_qty": number,
"personalized_tier_id": string | null,
"personalized_unit_price_cop": number | null,
"plan_selection_id": string | null,
"total_cop": number
            }
                          SetofOptions: {
        from: "*"
        to: "monthly_charges"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_monthly_charges":
{ Args: { "p_period": string }; Returns: number
                           },
"create_plan_charge":
{ Args: { "p_athlete_id": string,"p_period": string }; Returns: string
                           },
"create_prorated_charge":
{ Args: { "p_athlete_id": string,"p_group_id": string,"p_package": Omit<Database["public"]['Tables']["packages"]['Row'], Database["public"]['Tables']["packages"]['ComputedFields']>,"p_period": string,"p_sessions": number }; Returns: string
                           },
"current_app_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"current_consents_ok":
{ Args: { "p_profile_id": string }; Returns: boolean
                           },
"current_enrollment_level":
{ Args: { "p_enrollment_id": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"effective_from": string,
"enrollment_id": string,
"id": string,
"level": number | null,
"modality": Database["public"]['Enums']["modality"]
            }
                          SetofOptions: {
        from: "*"
        to: "enrollment_level_history"
        isOneToOne: true
        isSetofReturn: false
      } },
"enrollment_athlete_id":
{ Args: { "p_enrollment_id": string }; Returns: string
                           },
"first_month_attendance":
{ Args: { "p_athlete_id": string,"p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"],"p_month": string }; Returns: {
              "group_id": string,"join_date": string,"sessions": number
            }[]
                           },
"group_sessions_between":
{ Args: { "p_from": string,"p_group_id": string,"p_to": string }; Returns: number
                           },
"in_group_on":
{ Args: { "p_athlete_id": string,"p_date": string,"p_group_id": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_class_usage":
{ Args: { "p_month": string }; Returns: Json
                           },
"payment_grant_purchased_credits":
{ Args: { "p_payment": Omit<Database["public"]['Tables']["payments"]['Row'], Database["public"]['Tables']["payments"]['ComputedFields']> }; Returns: undefined
                           },
"payment_record_event":
{ Args: { "p_action": string,"p_from": Database["public"]['Enums']["payment_status"],"p_payment": Omit<Database["public"]['Tables']["payments"]['Row'], Database["public"]['Tables']["payments"]['ComputedFields']>,"p_reason": string }; Returns: undefined
                           },
"person_full_name":
{ Args: { "p_first_name": string,"p_first_surname": string,"p_second_name": string,"p_second_surname": string }; Returns: string
                           },
"personalized_credit_balance":
{ Args: { "p_athlete_id": string,"p_month": string }; Returns: {
              "absence_lost": number,"available": number,"carried_in": number,"period": string,"purchased": number,"returned": number,"scheduled": number
            }[]
                           },
"plan_in_force":
{ Args: { "p_athlete_id": string,"p_month": string }; Returns: {
              "athlete_id": string,
"created_at": string,
"created_by": string | null,
"effective_month": string,
"id": string,
"package_id": string,
"personalized_qty": number
            }
                          SetofOptions: {
        from: "*"
        to: "plan_selections"
        isOneToOne: true
        isSetofReturn: false
      } },
"profile_short_name":
{ Args: { "p_profile_id": string }; Returns: string
                           },
"prorated_amount_cop":
{ Args: { "p_classes": number,"p_classes_per_month": number,"p_price_cop": number }; Returns: number
                           },
"reject_payment":
{ Args: { "p_payment_id": string,"p_reason": string }; Returns: {
              "athlete_id": string,
"charge_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"id": string,
"manual": boolean,
"manual_note": string | null,
"paid_on": string | null,
"receipt_checksum": string | null,
"receipt_deleted_at": string | null,
"receipt_expires_at": string | null,
"receipt_mime_type": string | null,
"receipt_path": string | null,
"receipt_size_bytes": number | null,
"rejection_reason": string | null,
"status": Database["public"]['Enums']["payment_status"],
"submitted_at": string | null,
"transfer_reference": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } },
"save_attendance":
{ Args: { "p_class_date": string,"p_group_id": string,"p_marks": Json,"p_sent_at": string,"p_starts_at": string }; Returns: Json
                           },
"save_group":
{ Args: { "p_coach_id": string,"p_discipline_id": string,"p_group_id"?: string,"p_level"?: number,"p_modality": Database["public"]['Enums']["modality"],"p_name": string,"p_slots": Json }; Returns: string
                           },
"set_athlete_group":
{ Args: { "p_athlete_id": string,"p_group_id": string }; Returns: {
              "athlete_id": string,
"created_at": string,
"created_by": string | null,
"from_date": string,
"group_id": string,
"id": string,
"to_date": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "athlete_group_memberships"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_athlete_group_at":
{ Args: { "p_at": string,"p_athlete_id": string,"p_group_id": string }; Returns: {
              "athlete_id": string,
"created_at": string,
"created_by": string | null,
"from_date": string,
"group_id": string,
"id": string,
"to_date": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "athlete_group_memberships"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_profile_photo":
{ Args: { "p_path"?: string,"p_profile_id": string }; Returns: undefined
                           },
"submit_payment_receipt":
{ Args: { "p_payment_id": string,"p_receipt_path": string }; Returns: {
              "athlete_id": string,
"charge_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"id": string,
"manual": boolean,
"manual_note": string | null,
"paid_on": string | null,
"receipt_checksum": string | null,
"receipt_deleted_at": string | null,
"receipt_expires_at": string | null,
"receipt_mime_type": string | null,
"receipt_path": string | null,
"receipt_size_bytes": number | null,
"rejection_reason": string | null,
"status": Database["public"]['Enums']["payment_status"],
"submitted_at": string | null,
"transfer_reference": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } } |
{ Args: { "p_paid_on": string,"p_payment_id": string,"p_receipt_path": string,"p_transfer_reference": string }; Returns: {
              "athlete_id": string,
"charge_id": string,
"confirmed_at": string | null,
"confirmed_by": string | null,
"created_at": string,
"id": string,
"manual": boolean,
"manual_note": string | null,
"paid_on": string | null,
"receipt_checksum": string | null,
"receipt_deleted_at": string | null,
"receipt_expires_at": string | null,
"receipt_mime_type": string | null,
"receipt_path": string | null,
"receipt_size_bytes": number | null,
"rejection_reason": string | null,
"status": Database["public"]['Enums']["payment_status"],
"submitted_at": string | null,
"transfer_reference": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "payments"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "account_status": "active"|"inactive"|"retired","app_role": "admin"|"coach"|"athlete","attendance_status": "present"|"absent","charge_kind": "plan"|"manual_prorated"|"prorated","credit_entry_kind": "purchased"|"scheduled"|"returned"|"absence_lost"|"expired","doc_type": "CC"|"TI","legal_document_kind": "terms"|"data_policy","modality": "competitive"|"recreational","payment_status": "pending"|"to_confirm"|"confirmed","status_reason_kind": "injury"|"city_change"|"economic"|"academy_change"|"other"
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
            "account_status": ["active", "inactive", "retired"],"app_role": ["admin", "coach", "athlete"],"attendance_status": ["present", "absent"],"charge_kind": ["plan", "manual_prorated", "prorated"],"credit_entry_kind": ["purchased", "scheduled", "returned", "absence_lost", "expired"],"doc_type": ["CC", "TI"],"legal_document_kind": ["terms", "data_policy"],"modality": ["competitive", "recreational"],"payment_status": ["pending", "to_confirm", "confirmed"],"status_reason_kind": ["injury", "city_change", "economic", "academy_change", "other"]
          }
        }
} as const
