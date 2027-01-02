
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
                    "athlete_id": string,"class_date": string,"counts_on": string,"created_at": string,"ends_at": string,"group_id": string | null,"group_name": string,"id": string,"mark_id": string,"marked_at": string,"marked_by": string | null,"starts_at": string,"status": Database["public"]['Enums']["attendance_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"class_date": string,"counts_on": string,"created_at"?: string,"ends_at": string,"group_id"?: string | null,"group_name": string,"id"?: string,"mark_id": string,"marked_at": string,"marked_by"?: string | null,"starts_at": string,"status": Database["public"]['Enums']["attendance_status"],"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"class_date"?: string,"counts_on"?: string,"created_at"?: string,"ends_at"?: string,"group_id"?: string | null,"group_name"?: string,"id"?: string,"mark_id"?: string,"marked_at"?: string,"marked_by"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["attendance_status"],"updated_at"?: string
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
                },"cancelled_group_classes": {
                  Row: {
                    "class_date": string,"created_at": string,"created_by": string | null,"ends_at": string,"exception_id": string | null,"group_id": string,"id": string,"makeup": boolean,"makeup_date": string | null,"makeup_ends_at": string | null,"makeup_starts_at": string | null,"reason": string,"starts_at": string,"updated_at": string,"makeup_state": string | null
                  }
                  ComputedFields: "makeup_state"
                  Insert: {
                    "class_date": string,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"exception_id"?: string | null,"group_id": string,"id"?: string,"makeup": boolean,"makeup_date"?: string | null,"makeup_ends_at"?: string | null,"makeup_starts_at"?: string | null,"reason": string,"starts_at": string,"updated_at"?: string
                  }
                  Update: {
                    "class_date"?: string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"exception_id"?: string | null,"group_id"?: string,"id"?: string,"makeup"?: boolean,"makeup_date"?: string | null,"makeup_ends_at"?: string | null,"makeup_starts_at"?: string | null,"reason"?: string,"starts_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cancelled_group_classes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cancelled_group_classes_exception_id_fkey"
      columns: ["exception_id"]
isOneToOne: false
      referencedRelation: "hours_exceptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cancelled_group_classes_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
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
                },"coaches_without_personalized": {
                  Row: {
                    "created_at": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coaches_without_personalized_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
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
                },"documents": {
                  Row: {
                    "checksum": string | null,"id": string,"mime_type": string,"owner_id": string,"path": string,"request_id": string,"size_bytes": number,"uploaded_at": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "checksum"?: string | null,"id"?: string,"mime_type": string,"owner_id": string,"path": string,"request_id": string,"size_bytes": number,"uploaded_at"?: string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "checksum"?: string | null,"id"?: string,"mime_type"?: string,"owner_id"?: string,"path"?: string,"request_id"?: string,"size_bytes"?: number,"uploaded_at"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requested_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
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
                    "coach_id": string,"created_at": string,"discipline_id": string,"id": string,"levels": (number)[],"name": string,"recreational": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id": string,"created_at"?: string,"discipline_id": string,"id"?: string,"levels"?: (number)[],"name": string,"recreational"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "coach_id"?: string,"created_at"?: string,"discipline_id"?: string,"id"?: string,"levels"?: (number)[],"name"?: string,"recreational"?: boolean,"updated_at"?: string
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
                },"guardian_changes": {
                  Row: {
                    "athlete_id": string,"closed_at": string | null,"first_name": string | null,"first_surname": string | null,"full_name": string | null,"guardian_id": string | null,"id": string,"keep_id": string | null,"phone": string | null,"postponed_at": string | null,"relationship": string | null,"requested_at": string,"requested_by": string | null,"second_name": string | null,"second_surname": string | null,"status": Database["public"]['Enums']["guardian_change_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"closed_at"?: string | null,"first_name"?: string | null,"first_surname"?: string | null,"full_name"?: string | null,"guardian_id"?: string | null,"id"?: string,"keep_id"?: string | null,"phone"?: string | null,"postponed_at"?: string | null,"relationship"?: string | null,"requested_at"?: string,"requested_by"?: string | null,"second_name"?: string | null,"second_surname"?: string | null,"status"?: Database["public"]['Enums']["guardian_change_status"]
                  }
                  Update: {
                    "athlete_id"?: string,"closed_at"?: string | null,"first_name"?: string | null,"first_surname"?: string | null,"full_name"?: string | null,"guardian_id"?: string | null,"id"?: string,"keep_id"?: string | null,"phone"?: string | null,"postponed_at"?: string | null,"relationship"?: string | null,"requested_at"?: string,"requested_by"?: string | null,"second_name"?: string | null,"second_surname"?: string | null,"status"?: Database["public"]['Enums']["guardian_change_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "guardian_changes_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guardian_changes_guardian_id_fkey"
      columns: ["guardian_id"]
isOneToOne: false
      referencedRelation: "guardians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guardian_changes_keep_id_fkey"
      columns: ["keep_id"]
isOneToOne: false
      referencedRelation: "guardians"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guardian_changes_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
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
                    "allergies": string | null,"blood_type": string | null,"conditions": string | null,"created_at": string,"eps": string | null,"injuries": Json | null,"medical_conditions": string | null,"medications": string | null,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergies"?: string | null,"blood_type"?: string | null,"conditions"?: string | null,"created_at"?: string,"eps"?: string | null,"injuries"?: Json | null,"medical_conditions"?: string | null,"medications"?: string | null,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allergies"?: string | null,"blood_type"?: string | null,"conditions"?: string | null,"created_at"?: string,"eps"?: string | null,"injuries"?: Json | null,"medical_conditions"?: string | null,"medications"?: string | null,"profile_id"?: string,"updated_at"?: string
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
                },"hours_exceptions": {
                  Row: {
                    "coach_id": string | null,"created_at": string,"created_by": string | null,"ends_at": string | null,"from_date": string,"id": string,"kind": Database["public"]['Enums']["hours_exception_kind"],"reason": string | null,"starts_at": string | null,"to_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"from_date": string,"id"?: string,"kind": Database["public"]['Enums']["hours_exception_kind"],"reason"?: string | null,"starts_at"?: string | null,"to_date": string
                  }
                  Update: {
                    "coach_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"from_date"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["hours_exception_kind"],"reason"?: string | null,"starts_at"?: string | null,"to_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hours_exceptions_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hours_exceptions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"image_authorizations": {
                  Row: {
                    "answered_at": string,"athlete_doc_number": string | null,"athlete_doc_type": Database["public"]['Enums']["doc_type"] | null,"athlete_name": string | null,"authorized": boolean,"declaration_accepted": boolean,"evidence_sha256": string | null,"guardian_consent_id": number | null,"id": number,"ip": unknown,"legal_document_id": string,"opinion_heard": boolean,"profile_id": string,"signature_method": string | null,"signature_path": string | null,"signer_doc_number": string | null,"signer_doc_type": Database["public"]['Enums']["doc_type"] | null,"signer_name": string | null,"signer_relationship": string | null,"user_agent": string | null,"image_evidence": string | null
                  }
                  ComputedFields: "image_evidence"
                  Insert: {
                    "answered_at"?: string,"athlete_doc_number"?: string | null,"athlete_doc_type"?: Database["public"]['Enums']["doc_type"] | null,"athlete_name"?: string | null,"authorized": boolean,"declaration_accepted"?: boolean,"evidence_sha256"?: string | null,"guardian_consent_id"?: number | null,"id"?: never,"ip"?: unknown,"legal_document_id": string,"opinion_heard"?: boolean,"profile_id": string,"signature_method"?: string | null,"signature_path"?: string | null,"signer_doc_number"?: string | null,"signer_doc_type"?: Database["public"]['Enums']["doc_type"] | null,"signer_name"?: string | null,"signer_relationship"?: string | null,"user_agent"?: string | null
                  }
                  Update: {
                    "answered_at"?: string,"athlete_doc_number"?: string | null,"athlete_doc_type"?: Database["public"]['Enums']["doc_type"] | null,"athlete_name"?: string | null,"authorized"?: boolean,"declaration_accepted"?: boolean,"evidence_sha256"?: string | null,"guardian_consent_id"?: number | null,"id"?: never,"ip"?: unknown,"legal_document_id"?: string,"opinion_heard"?: boolean,"profile_id"?: string,"signature_method"?: string | null,"signature_path"?: string | null,"signer_doc_number"?: string | null,"signer_doc_type"?: Database["public"]['Enums']["doc_type"] | null,"signer_name"?: string | null,"signer_relationship"?: string | null,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "image_authorizations_guardian_consent_id_fkey"
      columns: ["guardian_consent_id"]
isOneToOne: false
      referencedRelation: "consents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "image_authorizations_legal_document_id_fkey"
      columns: ["legal_document_id"]
isOneToOne: false
      referencedRelation: "legal_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "image_authorizations_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"image_question_postponed": {
                  Row: {
                    "legal_document_id": string,"postponed_at": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "legal_document_id": string,"postponed_at"?: string,"profile_id": string
                  }
                  Update: {
                    "legal_document_id"?: string,"postponed_at"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "image_question_postponed_legal_document_id_fkey"
      columns: ["legal_document_id"]
isOneToOne: false
      referencedRelation: "legal_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "image_question_postponed_profile_id_fkey"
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
                    "at": string,"cleared_at": string | null,"id": number,"ip": unknown,"success": boolean,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"cleared_at"?: string | null,"id"?: never,"ip"?: unknown,"success": boolean,"username": string
                  }
                  Update: {
                    "at"?: string,"cleared_at"?: string | null,"id"?: never,"ip"?: unknown,"success"?: boolean,"username"?: string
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
                },"notices": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"event_key": string,"id": string,"kind": Database["public"]['Enums']["notice_kind"],"profile_id": string,"push_after": string,"push_attempts": number,"push_status": Database["public"]['Enums']["notice_push_status"],"pushed_at": string | null,"read_at": string | null,"reminded_class_stands": boolean | null
                  }
                  ComputedFields: "reminded_class_stands"
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"event_key": string,"id"?: string,"kind": Database["public"]['Enums']["notice_kind"],"profile_id": string,"push_after"?: string,"push_attempts"?: number,"push_status"?: Database["public"]['Enums']["notice_push_status"],"pushed_at"?: string | null,"read_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"event_key"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["notice_kind"],"profile_id"?: string,"push_after"?: string,"push_attempts"?: number,"push_status"?: Database["public"]['Enums']["notice_push_status"],"pushed_at"?: string | null,"read_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notices_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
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
                },"payment_due_days": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_month": string,"id": string,"last_day": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_month": string,"id"?: string,"last_day": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_month"?: string,"id"?: string,"last_day"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_due_days_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"from_status": Database["public"]['Enums']["payment_status"] | null,"id": number,"payment_id": string,"reason": string | null,"receipt_expires_at": string | null,"receipt_path": string | null,"to_status": Database["public"]['Enums']["payment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"from_status"?: Database["public"]['Enums']["payment_status"] | null,"id"?: never,"payment_id": string,"reason"?: string | null,"receipt_expires_at"?: string | null,"receipt_path"?: string | null,"to_status": Database["public"]['Enums']["payment_status"]
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"from_status"?: Database["public"]['Enums']["payment_status"] | null,"id"?: never,"payment_id"?: string,"reason"?: string | null,"receipt_expires_at"?: string | null,"receipt_path"?: string | null,"to_status"?: Database["public"]['Enums']["payment_status"]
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
                    "address": string | null,"address_cross_number": string | null,"address_cross_suffix": string | null,"address_detail": string | null,"address_floor": string | null,"address_other": string | null,"address_place_name": string | null,"address_place_type": string | null,"address_plate": string | null,"address_road_number": string | null,"address_road_suffix": string | null,"address_road_type": string | null,"address_tower": string | null,"address_unit": string | null,"birth_date": string | null,"city": string | null,"completed_at": string | null,"created_at": string,"emergency_first_name": string | null,"emergency_first_surname": string | null,"emergency_name": string | null,"emergency_phone": string | null,"emergency_second_name": string | null,"emergency_second_surname": string | null,"neighborhood": string | null,"phone": string | null,"photo_path": string | null,"preloaded_at": string | null,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"address_cross_number"?: string | null,"address_cross_suffix"?: string | null,"address_detail"?: string | null,"address_floor"?: string | null,"address_other"?: string | null,"address_place_name"?: string | null,"address_place_type"?: string | null,"address_plate"?: string | null,"address_road_number"?: string | null,"address_road_suffix"?: string | null,"address_road_type"?: string | null,"address_tower"?: string | null,"address_unit"?: string | null,"birth_date"?: string | null,"city"?: string | null,"completed_at"?: string | null,"created_at"?: string,"emergency_first_name"?: string | null,"emergency_first_surname"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"emergency_second_name"?: string | null,"emergency_second_surname"?: string | null,"neighborhood"?: string | null,"phone"?: string | null,"photo_path"?: string | null,"preloaded_at"?: string | null,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"address_cross_number"?: string | null,"address_cross_suffix"?: string | null,"address_detail"?: string | null,"address_floor"?: string | null,"address_other"?: string | null,"address_place_name"?: string | null,"address_place_type"?: string | null,"address_plate"?: string | null,"address_road_number"?: string | null,"address_road_suffix"?: string | null,"address_road_type"?: string | null,"address_tower"?: string | null,"address_unit"?: string | null,"birth_date"?: string | null,"city"?: string | null,"completed_at"?: string | null,"created_at"?: string,"emergency_first_name"?: string | null,"emergency_first_surname"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"emergency_second_name"?: string | null,"emergency_second_surname"?: string | null,"neighborhood"?: string | null,"phone"?: string | null,"photo_path"?: string | null,"preloaded_at"?: string | null,"profile_id"?: string,"updated_at"?: string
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
                },"personalized_classes": {
                  Row: {
                    "athlete_id": string,"attendance": Database["public"]['Enums']["attendance_status"] | null,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"class_date": string,"coach_despite": (string)[],"coach_id": string | null,"created_at": string,"created_by": string | null,"during": unknown,"ends_at": string,"id": string,"marked_at": string | null,"marked_by": string | null,"moved_from": string | null,"notice": string,"starts_at": string,"status": Database["public"]['Enums']["personalized_class_status"],"updated_at": string,"personalized_change_problem": string | null,"personalized_class_json": Json | null,"personalized_class_notice": string | null,"personalized_notice_data": Json | null
                  }
                  ComputedFields: "personalized_change_problem" | "personalized_class_json" | "personalized_class_notice" | "personalized_notice_data"
                  Insert: {
                    "athlete_id": string,"attendance"?: Database["public"]['Enums']["attendance_status"] | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"class_date": string,"coach_despite"?: (string)[],"coach_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"during"?: never,"ends_at": string,"id"?: string,"marked_at"?: string | null,"marked_by"?: string | null,"moved_from"?: string | null,"notice"?: string,"starts_at": string,"status"?: Database["public"]['Enums']["personalized_class_status"],"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"attendance"?: Database["public"]['Enums']["attendance_status"] | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"class_date"?: string,"coach_despite"?: (string)[],"coach_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"during"?: never,"ends_at"?: string,"id"?: string,"marked_at"?: string | null,"marked_by"?: string | null,"moved_from"?: string | null,"notice"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["personalized_class_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "personalized_classes_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personalized_classes_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personalized_classes_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personalized_classes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "personalized_classes_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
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
      foreignKeyName: "personalized_credit_entries_class_fkey"
      columns: ["class_session_id"]
isOneToOne: false
      referencedRelation: "personalized_classes"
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
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"confirmed_at": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"confirmed_at"?: string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"profile_id": string
                  }
                  Update: {
                    "auth"?: string,"confirmed_at"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"requested_documents": {
                  Row: {
                    "active": boolean,"audience": Database["public"]['Enums']["app_role"],"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"audience": Database["public"]['Enums']["app_role"],"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"audience"?: Database["public"]['Enums']["app_role"],"created_at"?: string,"id"?: string,"name"?: string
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
                },"weekly_hours": {
                  Row: {
                    "coach_id": string | null,"created_at": string,"ends_at": string,"id": string,"starts_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id"?: string | null,"created_at"?: string,"ends_at": string,"id"?: string,"starts_at": string,"weekday": number
                  }
                  Update: {
                    "coach_id"?: string | null,"created_at"?: string,"ends_at"?: string,"id"?: string,"starts_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_hours_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "academy_cancels_class":
{ Args: { "p_class_id": string,"p_reason": string }; Returns: undefined
                           },
"academy_closed_during":
{ Args: { "p_date": string,"p_ends_at": string,"p_starts_at": string }; Returns: boolean
                           },
"accept_guardian_change":
{ Args: { "p_change_id": string,"p_guardian": Json,"p_ip"?: unknown,"p_seen": Json,"p_user_agent"?: string }; Returns: string
                           },
"accept_terms":
{ Args: { "p_guardian"?: Json,"p_ip"?: unknown,"p_seen": Json,"p_user_agent"?: string }; Returns: string
                           },
"account_lock":
{ Args: { "p_profile_id": string }; Returns: Json
                           },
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
"agenda_misfits":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"agenda_without_coach":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"apply_scheduled_level_changes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"assert_admin":
{ Args: { "p_context": string }; Returns: undefined
                           },
"assert_discipline_modality":
{ Args: { "p_discipline_id": string,"p_modality": Database["public"]['Enums']["modality"] }; Returns: undefined
                           },
"assert_profile_role":
{ Args: { "p_context": string,"p_profile_id": string,"p_require_active": boolean,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"assign_personalized_coach":
{ Args: { "p_class_id": string,"p_coach_id": string,"p_was": string }; Returns: Json
                           },
"athlete_alerts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"athlete_attendance":
{ Args: { "p_athlete_id": string,"p_month": string }; Returns: Json
                           },
"athlete_fits_group":
{ Args: { "p_athlete_id": string,"p_group": Omit<Database["public"]['Tables']["groups"]['Row'], Database["public"]['Tables']["groups"]['ComputedFields']> }; Returns: boolean
                           },
"athlete_has_scope":
{ Args: { "p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"] }; Returns: boolean
                           },
"athlete_reads_group":
{ Args: { "p_group_id": string }; Returns: boolean
                           },
"athletes_with_personalized_credits":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"attendance_board":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"attendance_classes":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "class_date": string,"counts_on": string,"ends_at": string,"group_id": string,"starts_at": string
            }[]
                           },
"attendance_coach_days":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"attendance_log":
{ Args: { "p_class_date": string,"p_group_id": string,"p_starts_at": string }; Returns: Json
                           },
"audit_documents":
{ Args: { "p_action": string,"p_details": Json,"p_entity": string,"p_entity_id": string }; Returns: undefined
                           },
"audit_entries":
{ Args: { "p_area"?: string,"p_from"?: string,"p_limit"?: number,"p_offset"?: number,"p_people"?: (string)[],"p_to"?: string }; Returns: Json
                           },
"bogota_date":
{ Args: { "p_at": string }; Returns: string
                           },
"bogota_month":
{ Args: { "p_at": string }; Returns: string
                           },
"bogota_now":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"book_personalized_class":
{ Args: { "p_athlete_id"?: string,"p_coach_id": string,"p_date": string,"p_starts_at": string }; Returns: Json
                           },
"book_personalized_hour":
{ Args: { "p_athlete_id"?: string,"p_date": string,"p_over_limit"?: boolean,"p_starts_at": string }; Returns: Json
                           },
"bookable_calendar":
{ Args: { "p_athlete_id"?: string,"p_class_id"?: string }; Returns: Json
                           },
"bookable_hours":
{ Args: { "p_athlete_id"?: string,"p_class_id"?: string }; Returns: Json
                           },
"call_app":
{ Args: { "p_path": string }; Returns: undefined
                           },
"cancel_group_class":
{ Args: { "p_class_date": string,"p_group_id": string,"p_makeup": boolean,"p_reason": string,"p_starts_at": string }; Returns: Json
                           },
"cancel_guardian_change":
{ Args: { "p_change_id": string }; Returns: Database["public"]['Enums']["guardian_change_status"]
                           },
"cancel_personalized_class":
{ Args: { "p_class_id": string,"p_reason"?: string }; Returns: Json
                           },
"cancel_plan_change":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"cancel_scheduled_level_change":
{ Args: { "p_entry_id": string }; Returns: undefined
                           },
"changed_fields":
{ Args: { "p_new": Json,"p_old": Json }; Returns: (string)[]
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
"claim_notices":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"class_coaches":
{ Args: { "p_class_id": string }; Returns: Json
                           },
"close_guardian_change":
{ Args: { "p_athlete_id": string,"p_status": Database["public"]['Enums']["guardian_change_status"] }; Returns: undefined
                           },
"coach_deletion_block":
{ Args: { "p_coach_id": string }; Returns: string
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
"connect_notice_sender":
{ Args: { "p_secret": string,"p_url": string }; Returns: undefined
                           },
"correct_document":
{ Args: { "p_doc_number": string,"p_doc_type": Database["public"]['Enums']["doc_type"],"p_profile_id": string }; Returns: Json
                           },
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
"current_image_document":
{ Args: { "p_is_minor": boolean }; Returns: string
                           },
"day_hours":
{ Args: { "p_coach_id": string,"p_date": string }; Returns: unknown
                           },
"delete_all_documents":
{ Args: { "p_audience": Database["public"]['Enums']["app_role"],"p_expected": number }; Returns: (string)[]
                           },
"delete_coach":
{ Args: { "p_coach_id": string }; Returns: Json
                           },
"delete_document":
{ Args: { "p_document_id": string }; Returns: string
                           },
"delete_documents_of":
{ Args: { "p_owner_id": string }; Returns: (string)[]
                           },
"delete_hours_exception":
{ Args: { "p_confirmed"?: (string)[],"p_id": string }; Returns: Json
                           },
"document_totals":
{ Args: { "p_audience": Database["public"]['Enums']["app_role"] }; Returns: Json
                           },
"documents_to_accept":
{ Args: { "p_is_minor": boolean,"p_profile_id": string,"p_seen": Json }; Returns: (string)[]
                           },
"enrollment_athlete_id":
{ Args: { "p_enrollment_id": string }; Returns: string
                           },
"expired_receipts":
{ Args: { "p_limit"?: number }; Returns: {
              "path": string
            }[]
                           },
"first_month_attendance":
{ Args: { "p_athlete_id": string,"p_discipline_id": string,"p_level": number,"p_modality": Database["public"]['Enums']["modality"],"p_month": string }; Returns: {
              "group_id": string,"join_date": string,"sessions": number
            }[]
                           },
"group_admits":
{ Args: { "p_discipline_id": string,"p_group": Omit<Database["public"]['Tables']["groups"]['Row'], Database["public"]['Tables']["groups"]['ComputedFields']>,"p_level": number,"p_modality": Database["public"]['Enums']["modality"] }; Returns: boolean
                           },
"group_class_changes":
{ Args: { "p_from": string }; Returns: Json
                           },
"group_people_from":
{ Args: { "p_date": string,"p_group_id": string }; Returns: string[]
                           },
"group_people_on":
{ Args: { "p_date": string,"p_group_id": string }; Returns: string[]
                           },
"group_sessions_between":
{ Args: { "p_from": string,"p_group_id": string,"p_to": string }; Returns: number
                           },
"guardians_are":
{ Args: { "p_athlete_id": string,"p_seen": Json }; Returns: boolean
                           },
"hours_of":
{ Args: { "p_date": string,"p_ends_at": string,"p_starts_at": string }; Returns: unknown
                           },
"image_answered_by":
{ Args: { "p_birth_date": string,"p_is_minor": boolean }; Returns: string
                           },
"image_authorization_record":
{ Args: { "p_id": number }; Returns: {
              "answered_at": string,"athlete_doc_number": string,"athlete_doc_type": Database["public"]['Enums']["doc_type"],"athlete_name": string,"body": string,"evidence_sha256": string,"intact": boolean,"ip": string,"signature_method": string,"signature_path": string,"signer_doc_number": string,"signer_doc_type": Database["public"]['Enums']["doc_type"],"signer_name": string,"signer_relationship": string,"title": string,"user_agent": string,"version": number,"withdrawn_at": string
            }[]
                           },
"image_evidence":
{ Args: { "p_row": Omit<Database["public"]['Tables']["image_authorizations"]['Row'], Database["public"]['Tables']["image_authorizations"]['ComputedFields']> }; Returns: string
                           },
"image_use_state":
{ Args: { "p_athlete_id"?: string }; Returns: {
              "answered_by": string,"athlete_id": string,"authorized": boolean,"document_id": string,"postponed": boolean,"withdrawn": boolean
            }[]
                           },
"in_group_on":
{ Args: { "p_athlete_id": string,"p_date": string,"p_group_id": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"leftover_document_files":
{ Args: { "p_limit"?: number }; Returns: {
              "bucket": string,"path": string
            }[]
                           },
"list_documents":
{ Args: { "p_audience": Database["public"]['Enums']["app_role"],"p_limit"?: number,"p_since"?: string,"p_words"?: (string)[] }; Returns: {
              "by_academy": boolean,"id": string,"mime_type": string,"name": string,"owner_id": string,"owner_name": string,"size_bytes": number,"uploaded_at": string
            }[]
                           },
"list_requested_documents":
{ Args: { "p_audience": Database["public"]['Enums']["app_role"] }; Returns: {
              "active": boolean,"delivered": number,"files": number,"id": string,"name": string,"people": number
            }[]
                           },
"lock_admins":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"lock_agenda":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"locked_accounts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"locked_networks":
{ Args: Record<PropertyKey, never>; Returns: {
              "ip": unknown,"locked_until": string
            }[]
                           },
"locked_usernames":
{ Args: Record<PropertyKey, never>; Returns: {
              "failures": number,"locked_until": string,"username": string
            }[]
                           },
"makeup_state":
{ Args: { "p_row": Omit<Database["public"]['Tables']["cancelled_group_classes"]['Row'], Database["public"]['Tables']["cancelled_group_classes"]['ComputedFields']> }; Returns: string
                           },
"manages_documents_of":
{ Args: { "p_owner_id": string }; Returns: boolean
                           },
"mark_notices_read":
{ Args: { "p_ids"?: (string)[] }; Returns: undefined
                           },
"mark_personalized_class":
{ Args: { "p_class_id": string,"p_status": Database["public"]['Enums']["attendance_status"] }; Returns: Json
                           },
"move_personalized_class":
{ Args: { "p_class_id": string,"p_coach_id": string,"p_date": string,"p_starts_at": string }; Returns: Json
                           },
"move_personalized_hour":
{ Args: { "p_class_id": string,"p_date": string,"p_over_limit"?: boolean,"p_starts_at": string }; Returns: Json
                           },
"my_class_usage":
{ Args: { "p_month": string }; Returns: Json
                           },
"my_group_classes":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"my_group_coaches":
{ Args: Record<PropertyKey, never>; Returns: {
              "coach_name": string,"group_id": string
            }[]
                           },
"notice_settle_time":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"notify_admins":
{ Args: { "p_data": Json,"p_key": string,"p_kind": Database["public"]['Enums']["notice_kind"] }; Returns: undefined
                           },
"notify_person":
{ Args: { "p_data": Json,"p_key": string,"p_kind": Database["public"]['Enums']["notice_kind"],"p_profile_id": string }; Returns: undefined
                           },
"payment_due_day":
{ Args: { "p_month": string }; Returns: number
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
"personalized_agenda":
{ Args: { "p_athlete_id"?: string,"p_from": string,"p_to": string }; Returns: Json
                           },
"personalized_athlete":
{ Args: { "p_athlete_id": string }; Returns: string
                           },
"personalized_available":
{ Args: { "p_athlete_id": string,"p_month": string }; Returns: number
                           },
"personalized_book":
{ Args: { "p_athlete_id": string,"p_coach_id": string,"p_starts": string }; Returns: Json
                           },
"personalized_bookable":
{ Args: { "p_athlete_id": string }; Returns: number
                           },
"personalized_change_problem":
{ Args: { "p_class": Omit<Database["public"]['Tables']["personalized_classes"]['Row'], Database["public"]['Tables']["personalized_classes"]['ComputedFields']> }; Returns: string
                           },
"personalized_class":
{ Args: { "p_class_id": string }; Returns: Json
                           },
"personalized_class_json":
{ Args: { "p_class": Omit<Database["public"]['Tables']["personalized_classes"]['Row'], Database["public"]['Tables']["personalized_classes"]['ComputedFields']> }; Returns: Json
                           },
"personalized_class_length":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"personalized_class_notice":
{ Args: { "p_class": Omit<Database["public"]['Tables']["personalized_classes"]['Row'], Database["public"]['Tables']["personalized_classes"]['ComputedFields']> }; Returns: string
                           },
"personalized_class_to_change":
{ Args: { "p_class_id": string }; Returns: {
              "athlete_id": string,
"attendance": Database["public"]['Enums']["attendance_status"] | null,
"cancel_reason": string | null,
"cancelled_at": string | null,
"cancelled_by": string | null,
"class_date": string,
"coach_despite": (string)[],
"coach_id": string | null,
"created_at": string,
"created_by": string | null,
"during": unknown,
"ends_at": string,
"id": string,
"marked_at": string | null,
"marked_by": string | null,
"moved_from": string | null,
"notice": string,
"starts_at": string,
"status": Database["public"]['Enums']["personalized_class_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "personalized_classes"
        isOneToOne: true
        isSetofReturn: false
      } },
"personalized_coach_at":
{ Args: { "p_coach_id": string,"p_during": unknown,"p_ignore"?: string }; Returns: {
              "active": boolean,"busy": boolean,"group_classes": Json,"works": boolean
            }[]
                           },
"personalized_credit_balance":
{ Args: { "p_athlete_id": string,"p_month": string }; Returns: {
              "absence_lost": number,"available": number,"carried_in": number,"period": string,"purchased": number,"returned": number,"scheduled": number
            }[]
                           },
"personalized_hour_problem":
{ Args: { "p_athlete_id": string,"p_ignore"?: string,"p_over_limit": boolean,"p_starts": string }; Returns: string
                           },
"personalized_hours":
{ Args: { "p_athlete_id": string,"p_from": string,"p_from_time": string,"p_ignore"?: string,"p_to": string }; Returns: {
              "booked": number,"hers": boolean,"starts": string
            }[]
                           },
"personalized_ledger":
{ Args: { "p_class": Omit<Database["public"]['Tables']["personalized_classes"]['Row'], Database["public"]['Tables']["personalized_classes"]['ComputedFields']>,"p_kind": Database["public"]['Enums']["credit_entry_kind"],"p_reason"?: string }; Returns: undefined
                           },
"personalized_limit":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"personalized_loses_coach":
{ Args: { "p_class_ids": (string)[] }; Returns: undefined
                           },
"personalized_max_per_hour":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"personalized_move":
{ Args: { "p_class": Omit<Database["public"]['Tables']["personalized_classes"]['Row'], Database["public"]['Tables']["personalized_classes"]['ComputedFields']>,"p_coach_id": string,"p_starts": string }; Returns: Json
                           },
"personalized_notice":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"personalized_notice_data":
{ Args: { "p_class": Omit<Database["public"]['Tables']["personalized_classes"]['Row'], Database["public"]['Tables']["personalized_classes"]['ComputedFields']> }; Returns: Json
                           },
"personalized_quantities_next_month":
{ Args: Record<PropertyKey, never>; Returns: {
              "athletes": number,"quantity": number
            }[]
                           },
"personalized_slot_problem":
{ Args: { "p_athlete_id": string,"p_coach_id": string,"p_ignore"?: string,"p_starts": string }; Returns: string
                           },
"personalized_slots":
{ Args: { "p_athlete_id": string,"p_from": string,"p_from_time": string,"p_ignore"?: string,"p_to": string }; Returns: {
              "coach_id": string,"starts": string
            }[]
                           },
"personalized_summary":
{ Args: { "p_athlete_id"?: string }; Returns: Json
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
"postpone_guardian_change":
{ Args: { "p_change_id": string }; Returns: undefined
                           },
"postpone_image_question":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"profile_short_name":
{ Args: { "p_profile_id": string }; Returns: string
                           },
"prorated_amount_cop":
{ Args: { "p_classes": number,"p_classes_per_month": number,"p_price_cop": number }; Returns: number
                           },
"queue_class_reminders":
{ Args: { "p_at"?: string }; Returns: number
                           },
"queue_payment_reminders":
{ Args: { "p_at"?: string }; Returns: number
                           },
"queue_unassigned_reminders":
{ Args: { "p_at"?: string }; Returns: number
                           },
"reactivate_admin":
{ Args: { "p_admin_id": string }; Returns: Json
                           },
"reactivate_coach":
{ Args: { "p_coach_id": string }; Returns: Json
                           },
"record_guardian_consent":
{ Args: { "p_documents": (string)[],"p_guardian": Json,"p_ip": unknown,"p_profile_id": string,"p_user_agent": string }; Returns: {
              "athlete_id": string,
"created_at": string,
"doc_number": string | null,
"doc_type": Database["public"]['Enums']["doc_type"] | null,
"first_name": string | null,
"first_surname": string | null,
"full_name": string,
"id": string,
"is_primary": boolean,
"phone": string,
"relationship": string,
"second_name": string | null,
"second_surname": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "guardians"
        isOneToOne: true
        isSetofReturn: false
      } },
"register_athlete_data":
{ Args: { "p_athlete_id": string,"p_guardians"?: Json,"p_personal": Json }; Returns: undefined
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
"reminded_class_stands":
{ Args: { "p_notice": Omit<Database["public"]['Tables']["notices"]['Row'], Database["public"]['Tables']["notices"]['ComputedFields']> }; Returns: boolean
                           },
"reminder_setting":
{ Args: { "p_default": number,"p_key": string }; Returns: number
                           },
"request_guardian_change":
{ Args: { "p_athlete_id": string,"p_seen": Json,"p_values": Json }; Returns: string
                           },
"retire_admin":
{ Args: { "p_admin_id": string,"p_reason"?: string,"p_reason_kind": Database["public"]['Enums']["status_reason_kind"] }; Returns: Json
                           },
"retire_coach":
{ Args: { "p_coach_id": string,"p_confirmed"?: (string)[],"p_groups"?: Json,"p_reason"?: string,"p_reason_kind": Database["public"]['Enums']["status_reason_kind"] }; Returns: Json
                           },
"run_document_cleanup":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"run_notices":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"run_receipt_retention":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"save_academy_rules":
{ Args: { "p_coach_days"?: number,"p_due_day"?: number,"p_due_from"?: string,"p_max_per_hour"?: number,"p_notice_hours"?: number,"p_retention_months"?: number }; Returns: string
                           },
"save_athlete_contact":
{ Args: { "p_athlete_id": string,"p_section": string,"p_seen": Json,"p_values": Json }; Returns: string
                           },
"save_attendance":
{ Args: { "p_class_date": string,"p_group_id": string,"p_marks": Json,"p_sent_at": string,"p_starts_at": string }; Returns: Json
                           },
"save_document":
{ Args: { "p_owner_id": string,"p_path": string,"p_replace"?: boolean,"p_request_id": string }; Returns: Json
                           },
"save_group":
{ Args: { "p_coach_id": string,"p_confirmed"?: (string)[],"p_discipline_id": string,"p_group_id"?: string,"p_levels"?: (number)[],"p_name": string,"p_recreational"?: boolean,"p_slots": Json }; Returns: Json
                           },
"save_hours_exception":
{ Args: { "p_coach_id": string,"p_confirmed"?: (string)[],"p_ends_at"?: string,"p_from": string,"p_kind": Database["public"]['Enums']["hours_exception_kind"],"p_makeup"?: boolean,"p_reason"?: string,"p_starts_at"?: string,"p_to": string }; Returns: Json
                           },
"save_requested_document":
{ Args: { "p_audience": Database["public"]['Enums']["app_role"],"p_id": string,"p_name": string }; Returns: Json
                           },
"save_weekly_hours":
{ Args: { "p_coach_id": string,"p_confirmed"?: (string)[],"p_hours": Json }; Returns: Json
                           },
"schedule_makeup":
{ Args: { "p_confirmed"?: (string)[],"p_date"?: string,"p_id": string,"p_makeup": boolean,"p_starts_at"?: string }; Returns: Json
                           },
"sent_reminders":
{ Args: { "p_kind": Database["public"]['Enums']["notice_kind"],"p_limit"?: number,"p_offset"?: number }; Returns: Json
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
"set_requested_document_active":
{ Args: { "p_active": boolean,"p_id": string }; Returns: boolean
                           },
"settle_deleted_receipts":
{ Args: { "p_paths": (string)[] }; Returns: number
                           },
"settle_guardians":
{ Args: { "p_athlete_id": string,"p_given": Omit<Database["public"]['Tables']["guardians"]['Row'], Database["public"]['Tables']["guardians"]['ComputedFields']>,"p_leaving": (string)[],"p_main_id": string }; Returns: undefined
                           },
"settle_misfits":
{ Args: { "p_before": (string)[],"p_confirmed": (string)[],"p_reason": string }; Returns: Json
                           },
"settle_notices":
{ Args: { "p_gone"?: (string)[],"p_results": Json }; Returns: undefined
                           },
"settle_notices_without_push":
{ Args: Record<PropertyKey, never>; Returns: undefined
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
      } },
"tell_plan_prices":
{ Args: { "p_was": Json }; Returns: undefined
                           },
"tell_requested_document":
{ Args: { "p_request_id": string }; Returns: undefined
                           },
"text_sha256":
{ Args: { "p_text": string }; Returns: string
                           },
"unlock_account":
{ Args: { "p_profile_id": string }; Returns: Json
                           },
"untell_requested_document":
{ Args: { "p_profile_id"?: string,"p_request_id": string }; Returns: undefined
                           },
"within_weekly_hours":
{ Args: { "p_ends_at": string,"p_starts_at": string,"p_weekday": number }; Returns: boolean
                           }
          }
          Enums: {
            "account_status": "active"|"inactive"|"retired","app_role": "admin"|"coach"|"athlete","attendance_status": "present"|"absent","charge_kind": "plan"|"manual_prorated"|"prorated","credit_entry_kind": "purchased"|"scheduled"|"returned"|"absence_lost"|"expired"|"released","doc_type": "CC"|"TI"|"RC","guardian_change_status": "pending"|"accepted"|"cancelled","hours_exception_kind": "closed"|"open","legal_document_kind": "terms"|"data_policy"|"image_use_minor"|"image_use_adult","modality": "competitive"|"recreational","notice_kind": "class_reminder"|"class_cancelled"|"class_restored"|"makeup_changed"|"personalized_booked"|"personalized_moved"|"personalized_cancelled"|"payment_due"|"payment_confirmed"|"payment_rejected"|"receipt_received"|"document_requested"|"group_timetable_changed"|"plan_price_changed"|"main_guardian_requested"|"personalized_to_assign"|"personalized_coach","notice_push_status": "pending"|"sending"|"sent"|"no_device"|"failed"|"skipped","payment_status": "pending"|"to_confirm"|"confirmed","personalized_class_status": "scheduled"|"cancelled","status_reason_kind": "injury"|"city_change"|"economic"|"academy_change"|"other"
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
            "account_status": ["active", "inactive", "retired"],"app_role": ["admin", "coach", "athlete"],"attendance_status": ["present", "absent"],"charge_kind": ["plan", "manual_prorated", "prorated"],"credit_entry_kind": ["purchased", "scheduled", "returned", "absence_lost", "expired", "released"],"doc_type": ["CC", "TI", "RC"],"guardian_change_status": ["pending", "accepted", "cancelled"],"hours_exception_kind": ["closed", "open"],"legal_document_kind": ["terms", "data_policy", "image_use_minor", "image_use_adult"],"modality": ["competitive", "recreational"],"notice_kind": ["class_reminder", "class_cancelled", "class_restored", "makeup_changed", "personalized_booked", "personalized_moved", "personalized_cancelled", "payment_due", "payment_confirmed", "payment_rejected", "receipt_received", "document_requested", "group_timetable_changed", "plan_price_changed", "main_guardian_requested", "personalized_to_assign", "personalized_coach"],"notice_push_status": ["pending", "sending", "sent", "no_device", "failed", "skipped"],"payment_status": ["pending", "to_confirm", "confirmed"],"personalized_class_status": ["scheduled", "cancelled"],"status_reason_kind": ["injury", "city_change", "economic", "academy_change", "other"]
          }
        }
} as const
