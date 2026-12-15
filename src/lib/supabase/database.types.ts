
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
            "activity_days": {
                  Row: {
                    "day": string,"space_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"space_id": string,"user_id": string
                  }
                  Update: {
                    "day"?: string,"space_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_days_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_days_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"adventure_checklist": {
                  Row: {
                    "adventure_id": string,"created_at": string,"created_by": string | null,"done_at": string | null,"done_by": string | null,"id": string,"position": number,"space_id": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adventure_id": string,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"position"?: number,"space_id": string,"text": string
                  }
                  Update: {
                    "adventure_id"?: string,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"position"?: number,"space_id"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "adventure_checklist_adventure_id_fkey"
      columns: ["adventure_id"]
isOneToOne: false
      referencedRelation: "adventures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_checklist_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_checklist_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_checklist_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"adventure_notes": {
                  Row: {
                    "adventure_id": string,"author_id": string | null,"body": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["adventure_note_kind"],"space_id": string,"voice_clip_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adventure_id": string,"author_id"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["adventure_note_kind"],"space_id": string,"voice_clip_id"?: string | null
                  }
                  Update: {
                    "adventure_id"?: string,"author_id"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["adventure_note_kind"],"space_id"?: string,"voice_clip_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "adventure_notes_adventure_id_fkey"
      columns: ["adventure_id"]
isOneToOne: false
      referencedRelation: "adventures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_notes_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_notes_voice_clip_id_fkey"
      columns: ["voice_clip_id"]
isOneToOne: false
      referencedRelation: "voice_clips"
      referencedColumns: ["id"]
    }
                  ]
                },"adventure_options": {
                  Row: {
                    "adventure_id": string,"created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"kind": Database["public"]['Enums']["adventure_option_kind"],"label": string | null,"space_id": string,"starts_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adventure_id": string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["adventure_option_kind"],"label"?: string | null,"space_id": string,"starts_at"?: string | null
                  }
                  Update: {
                    "adventure_id"?: string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["adventure_option_kind"],"label"?: string | null,"space_id"?: string,"starts_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "adventure_options_adventure_id_fkey"
      columns: ["adventure_id"]
isOneToOne: false
      referencedRelation: "adventures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_options_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_options_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"adventure_votes": {
                  Row: {
                    "option_id": string,"space_id": string,"updated_at": string,"user_id": string,"value": Database["public"]['Enums']["vote_value"]
                  }
                  ComputedFields: never
                  Insert: {
                    "option_id": string,"space_id": string,"updated_at"?: string,"user_id": string,"value": Database["public"]['Enums']["vote_value"]
                  }
                  Update: {
                    "option_id"?: string,"space_id"?: string,"updated_at"?: string,"user_id"?: string,"value"?: Database["public"]['Enums']["vote_value"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "adventure_votes_option_id_fkey"
      columns: ["option_id"]
isOneToOne: false
      referencedRelation: "adventure_options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_votes_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventure_votes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"adventures": {
                  Row: {
                    "bucket_item_id": string | null,"budget": Database["public"]['Enums']["adventure_budget"],"catalog_key": string | null,"completed_at": string | null,"cover": string,"created_at": string,"created_by": string | null,"description": string | null,"duration_minutes": number,"id": string,"invitation_id": string | null,"location_hint": string | null,"mode": Database["public"]['Enums']["adventure_mode"],"mood": Database["public"]['Enums']["adventure_mood"],"origin": string,"place": Database["public"]['Enums']["adventure_place"],"proposed_at": string | null,"proposed_by": string | null,"responded_at": string | null,"responded_by": string | null,"setting": Database["public"]['Enums']["adventure_setting"],"space_id": string,"status": Database["public"]['Enums']["adventure_status"],"steps": NonNullable<Json>,"title": string,"updated_at": string,"voice_clip_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_item_id"?: string | null,"budget": Database["public"]['Enums']["adventure_budget"],"catalog_key"?: string | null,"completed_at"?: string | null,"cover"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"duration_minutes": number,"id"?: string,"invitation_id"?: string | null,"location_hint"?: string | null,"mode": Database["public"]['Enums']["adventure_mode"],"mood": Database["public"]['Enums']["adventure_mood"],"origin"?: string,"place": Database["public"]['Enums']["adventure_place"],"proposed_at"?: string | null,"proposed_by"?: string | null,"responded_at"?: string | null,"responded_by"?: string | null,"setting": Database["public"]['Enums']["adventure_setting"],"space_id": string,"status"?: Database["public"]['Enums']["adventure_status"],"steps"?: NonNullable<Json>,"title": string,"updated_at"?: string,"voice_clip_id"?: string | null
                  }
                  Update: {
                    "bucket_item_id"?: string | null,"budget"?: Database["public"]['Enums']["adventure_budget"],"catalog_key"?: string | null,"completed_at"?: string | null,"cover"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"duration_minutes"?: number,"id"?: string,"invitation_id"?: string | null,"location_hint"?: string | null,"mode"?: Database["public"]['Enums']["adventure_mode"],"mood"?: Database["public"]['Enums']["adventure_mood"],"origin"?: string,"place"?: Database["public"]['Enums']["adventure_place"],"proposed_at"?: string | null,"proposed_by"?: string | null,"responded_at"?: string | null,"responded_by"?: string | null,"setting"?: Database["public"]['Enums']["adventure_setting"],"space_id"?: string,"status"?: Database["public"]['Enums']["adventure_status"],"steps"?: NonNullable<Json>,"title"?: string,"updated_at"?: string,"voice_clip_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "adventures_bucket_item_id_fkey"
      columns: ["bucket_item_id"]
isOneToOne: false
      referencedRelation: "shared_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventures_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventures_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: false
      referencedRelation: "plan_invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventures_proposed_by_fkey"
      columns: ["proposed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventures_responded_by_fkey"
      columns: ["responded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventures_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adventures_voice_clip_id_fkey"
      columns: ["voice_clip_id"]
isOneToOne: false
      referencedRelation: "voice_clips"
      referencedColumns: ["id"]
    }
                  ]
                },"availability": {
                  Row: {
                    "created_at": string,"end_time": string | null,"ends_at": string | null,"id": string,"kind": Database["public"]['Enums']["availability_kind"],"label": string | null,"recurrence": Database["public"]['Enums']["availability_recurrence"],"skip_dates": (string)[],"space_id": string,"start_time": string | null,"starts_at": string | null,"timezone": string,"updated_at": string,"user_id": string,"valid_from": string | null,"valid_until": string | null,"weekday": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_time"?: string | null,"ends_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["availability_kind"],"label"?: string | null,"recurrence": Database["public"]['Enums']["availability_recurrence"],"skip_dates"?: (string)[],"space_id": string,"start_time"?: string | null,"starts_at"?: string | null,"timezone"?: string,"updated_at"?: string,"user_id": string,"valid_from"?: string | null,"valid_until"?: string | null,"weekday"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"end_time"?: string | null,"ends_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["availability_kind"],"label"?: string | null,"recurrence"?: Database["public"]['Enums']["availability_recurrence"],"skip_dates"?: (string)[],"space_id"?: string,"start_time"?: string | null,"starts_at"?: string | null,"timezone"?: string,"updated_at"?: string,"user_id"?: string,"valid_from"?: string | null,"valid_until"?: string | null,"weekday"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "availability_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"availability_notes": {
                  Row: {
                    "availability_id": string,"note": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability_id": string,"note": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "availability_id"?: string,"note"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_notes_availability_id_fkey"
      columns: ["availability_id"]
isOneToOne: true
      referencedRelation: "availability"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "availability_notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"companion_usage": {
                  Row: {
                    "count": number,"day": string,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"day": string,"kind": string,"user_id": string
                  }
                  Update: {
                    "count"?: number,"day"?: string,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "companion_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"connection_status": {
                  Row: {
                    "message": string | null,"space_id": string,"status": Database["public"]['Enums']["connection_state"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "message"?: string | null,"space_id": string,"status"?: Database["public"]['Enums']["connection_state"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "message"?: string | null,"space_id"?: string,"status"?: Database["public"]['Enums']["connection_state"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "connection_status_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "connection_status_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_reads": {
                  Row: {
                    "conversation_id": string,"last_read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"last_read_at"?: string,"user_id": string
                  }
                  Update: {
                    "conversation_id"?: string,"last_read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_reads_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "created_at": string,"id": string,"space_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"space_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"space_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_space_id_fkey"
      columns: ["space_id"]
isOneToOne: true
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"friendship_members": {
                  Row: {
                    "joined_at": string,"last_seen_at": string | null,"role": Database["public"]['Enums']["member_role"],"space_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "joined_at"?: string,"last_seen_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"space_id": string,"user_id": string
                  }
                  Update: {
                    "joined_at"?: string,"last_seen_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"space_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendship_members_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendship_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"friendship_spaces": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"member_count": number,"name": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"member_count"?: number,"name"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"member_count"?: number,"name"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendship_spaces_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"letters": {
                  Row: {
                    "author_id": string,"body": string | null,"created_at": string,"id": string,"opened_at": string | null,"recipient": Database["public"]['Enums']["letter_recipient"],"released_at": string | null,"space_id": string,"title": string,"unlock_at": string,"voice_clip_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body"?: string | null,"created_at"?: string,"id"?: string,"opened_at"?: string | null,"recipient"?: Database["public"]['Enums']["letter_recipient"],"released_at"?: string | null,"space_id": string,"title": string,"unlock_at": string,"voice_clip_id"?: string | null
                  }
                  Update: {
                    "author_id"?: string,"body"?: string | null,"created_at"?: string,"id"?: string,"opened_at"?: string | null,"recipient"?: Database["public"]['Enums']["letter_recipient"],"released_at"?: string | null,"space_id"?: string,"title"?: string,"unlock_at"?: string,"voice_clip_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "letters_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "letters_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "letters_voice_clip_id_fkey"
      columns: ["voice_clip_id"]
isOneToOne: false
      referencedRelation: "voice_clips"
      referencedColumns: ["id"]
    }
                  ]
                },"life_updates": {
                  Row: {
                    "author_id": string | null,"body": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["update_kind"],"mood": string | null,"space_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["update_kind"],"mood"?: string | null,"space_id": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["update_kind"],"mood"?: string | null,"space_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "life_updates_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "life_updates_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"memories": {
                  Row: {
                    "adventure_id": string | null,"author_id": string | null,"bucket_item_id": string | null,"created_at": string,"id": string,"note": string | null,"space_id": string,"taken_on": string | null,"voice_clip_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adventure_id"?: string | null,"author_id"?: string | null,"bucket_item_id"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"space_id": string,"taken_on"?: string | null,"voice_clip_id"?: string | null
                  }
                  Update: {
                    "adventure_id"?: string | null,"author_id"?: string | null,"bucket_item_id"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"space_id"?: string,"taken_on"?: string | null,"voice_clip_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "memories_adventure_id_fkey"
      columns: ["adventure_id"]
isOneToOne: false
      referencedRelation: "adventures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memories_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memories_bucket_item_id_fkey"
      columns: ["bucket_item_id"]
isOneToOne: false
      referencedRelation: "shared_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memories_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memories_voice_clip_id_fkey"
      columns: ["voice_clip_id"]
isOneToOne: false
      referencedRelation: "voice_clips"
      referencedColumns: ["id"]
    }
                  ]
                },"memory_photos": {
                  Row: {
                    "created_at": string,"height": number | null,"id": string,"memory_id": string,"mime": string | null,"position": number,"size_bytes": number | null,"space_id": string,"storage_path": string,"uploader_id": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"height"?: number | null,"id"?: string,"memory_id": string,"mime"?: string | null,"position"?: number,"size_bytes"?: number | null,"space_id": string,"storage_path": string,"uploader_id": string,"width"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"height"?: number | null,"id"?: string,"memory_id"?: string,"mime"?: string | null,"position"?: number,"size_bytes"?: number | null,"space_id"?: string,"storage_path"?: string,"uploader_id"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "memory_photos_memory_id_fkey"
      columns: ["memory_id"]
isOneToOne: false
      referencedRelation: "memories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memory_photos_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memory_photos_uploader_id_fkey"
      columns: ["uploader_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"message_reactions": {
                  Row: {
                    "created_at": string,"emoji": string,"message_id": string,"space_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"emoji": string,"message_id": string,"space_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"emoji"?: string,"message_id"?: string,"space_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_reactions_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_reactions_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "message_reactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "attachment_duration_ms": number | null,"attachment_mime": string | null,"attachment_path": string | null,"attachment_size": number | null,"body": string | null,"client_id": string | null,"conversation_id": string,"created_at": string,"deleted_at": string | null,"id": string,"kind": Database["public"]['Enums']["message_kind"],"reply_to_id": string | null,"sender_id": string | null,"space_id": string,"waveform": (number)[] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_duration_ms"?: number | null,"attachment_mime"?: string | null,"attachment_path"?: string | null,"attachment_size"?: number | null,"body"?: string | null,"client_id"?: string | null,"conversation_id": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["message_kind"],"reply_to_id"?: string | null,"sender_id"?: string | null,"space_id": string,"waveform"?: (number)[] | null
                  }
                  Update: {
                    "attachment_duration_ms"?: number | null,"attachment_mime"?: string | null,"attachment_path"?: string | null,"attachment_size"?: number | null,"body"?: string | null,"client_id"?: string | null,"conversation_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["message_kind"],"reply_to_id"?: string | null,"sender_id"?: string | null,"space_id"?: string,"waveform"?: (number)[] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_reply_to_id_fkey"
      columns: ["reply_to_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"moments": {
                  Row: {
                    "author_id": string,"body": string | null,"created_at": string,"day": string,"id": string,"image_mime": string | null,"image_path": string | null,"image_size": number | null,"kind": Database["public"]['Enums']["moment_kind"],"link": string | null,"prompt_key": string | null,"prompt_text": string | null,"space_id": string,"voice_clip_id": string | null,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body"?: string | null,"created_at"?: string,"day"?: string,"id"?: string,"image_mime"?: string | null,"image_path"?: string | null,"image_size"?: number | null,"kind": Database["public"]['Enums']["moment_kind"],"link"?: string | null,"prompt_key"?: string | null,"prompt_text"?: string | null,"space_id": string,"voice_clip_id"?: string | null,"week_start"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string | null,"created_at"?: string,"day"?: string,"id"?: string,"image_mime"?: string | null,"image_path"?: string | null,"image_size"?: number | null,"kind"?: Database["public"]['Enums']["moment_kind"],"link"?: string | null,"prompt_key"?: string | null,"prompt_text"?: string | null,"space_id"?: string,"voice_clip_id"?: string | null,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moments_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moments_voice_clip_id_fkey"
      columns: ["voice_clip_id"]
isOneToOne: false
      referencedRelation: "voice_clips"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "comments": boolean,"connection_status": boolean,"life_updates": boolean,"little_world": boolean,"messages": boolean,"plan_invitations": boolean,"play": boolean,"push_enabled": boolean,"quiet_end": string,"quiet_hours_enabled": boolean,"quiet_start": string,"reminders": boolean,"timezone": string,"updated_at": string,"user_id": string,"weekly_catchups": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "comments"?: boolean,"connection_status"?: boolean,"life_updates"?: boolean,"little_world"?: boolean,"messages"?: boolean,"plan_invitations"?: boolean,"play"?: boolean,"push_enabled"?: boolean,"quiet_end"?: string,"quiet_hours_enabled"?: boolean,"quiet_start"?: string,"reminders"?: boolean,"timezone"?: string,"updated_at"?: string,"user_id": string,"weekly_catchups"?: boolean
                  }
                  Update: {
                    "comments"?: boolean,"connection_status"?: boolean,"life_updates"?: boolean,"little_world"?: boolean,"messages"?: boolean,"plan_invitations"?: boolean,"play"?: boolean,"push_enabled"?: boolean,"quiet_end"?: string,"quiet_hours_enabled"?: boolean,"quiet_start"?: string,"reminders"?: boolean,"timezone"?: string,"updated_at"?: string,"user_id"?: string,"weekly_catchups"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"data": NonNullable<Json>,"entity_id": string | null,"id": string,"push_claimed_at": string | null,"read_at": string | null,"recipient_id": string,"space_id": string,"type": Database["public"]['Enums']["notification_type"],"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"entity_id"?: string | null,"id"?: string,"push_claimed_at"?: string | null,"read_at"?: string | null,"recipient_id": string,"space_id": string,"type": Database["public"]['Enums']["notification_type"],"url"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"entity_id"?: string | null,"id"?: string,"push_claimed_at"?: string | null,"read_at"?: string | null,"recipient_id"?: string,"space_id"?: string,"type"?: Database["public"]['Enums']["notification_type"],"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_invitations": {
                  Row: {
                    "created_at": string,"created_by": string | null,"details": string | null,"ends_at": string,"id": string,"kind": Database["public"]['Enums']["event_kind"],"location": string | null,"plan_id": string | null,"proposed_by": string | null,"reschedule_count": number,"responded_at": string | null,"responded_by": string | null,"response_note": string | null,"space_id": string,"starts_at": string,"status": Database["public"]['Enums']["event_status"],"timezone": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"details"?: string | null,"ends_at": string,"id"?: string,"kind": Database["public"]['Enums']["event_kind"],"location"?: string | null,"plan_id"?: string | null,"proposed_by"?: string | null,"reschedule_count"?: number,"responded_at"?: string | null,"responded_by"?: string | null,"response_note"?: string | null,"space_id": string,"starts_at": string,"status"?: Database["public"]['Enums']["event_status"],"timezone"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"details"?: string | null,"ends_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["event_kind"],"location"?: string | null,"plan_id"?: string | null,"proposed_by"?: string | null,"reschedule_count"?: number,"responded_at"?: string | null,"responded_by"?: string | null,"response_note"?: string | null,"space_id"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["event_status"],"timezone"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_invitations_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "shared_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_invitations_proposed_by_fkey"
      columns: ["proposed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_invitations_responded_by_fkey"
      columns: ["responded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_invitations_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"point_events": {
                  Row: {
                    "action": string,"created_at": string,"day": string,"id": number,"points": number,"source_id": string,"space_id": string,"user_id": string,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"day": string,"id"?: never,"points": number,"source_id": string,"space_id": string,"user_id": string,"week_start": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"day"?: string,"id"?: never,"points"?: number,"source_id"?: string,"space_id"?: string,"user_id"?: string,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "point_events_action_fkey"
      columns: ["action"]
isOneToOne: false
      referencedRelation: "point_rules"
      referencedColumns: ["action"]
    },{
      foreignKeyName: "point_events_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "point_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"point_rules": {
                  Row: {
                    "action": string,"counts_for_streak": boolean,"daily_cap": number,"enabled": boolean,"points": number,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"counts_for_streak"?: boolean,"daily_cap": number,"enabled"?: boolean,"points": number,"sort"?: number
                  }
                  Update: {
                    "action"?: string,"counts_for_streak"?: boolean,"daily_cap"?: number,"enabled"?: boolean,"points"?: number,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"locale": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id": string,"locale"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"locale"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"failure_count": number,"id": string,"last_success_at": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reminders": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"assignee_id": string | null,"category": Database["public"]['Enums']["reminder_category"],"completed_at": string | null,"completed_by": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_at": string | null,"due_date": string,"due_time": string | null,"id": string,"notified_at": string | null,"notify": boolean,"notify_minutes_before": number,"rescheduled_count": number,"space_id": string,"timezone": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"assignee_id"?: string | null,"category"?: Database["public"]['Enums']["reminder_category"],"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_at"?: never,"due_date": string,"due_time"?: string | null,"id"?: string,"notified_at"?: string | null,"notify"?: boolean,"notify_minutes_before"?: number,"rescheduled_count"?: number,"space_id": string,"timezone"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"assignee_id"?: string | null,"category"?: Database["public"]['Enums']["reminder_category"],"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_at"?: never,"due_date"?: string,"due_time"?: string | null,"id"?: string,"notified_at"?: string | null,"notify"?: boolean,"notify_minutes_before"?: number,"rescheduled_count"?: number,"space_id"?: string,"timezone"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminders_acknowledged_by_fkey"
      columns: ["acknowledged_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminders_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminders_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminders_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_messages": {
                  Row: {
                    "created_at": string,"message_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"message_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"message_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_messages_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_updates": {
                  Row: {
                    "created_at": string,"update_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"update_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"update_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_updates_update_id_fkey"
      columns: ["update_id"]
isOneToOne: false
      referencedRelation: "life_updates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_updates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shared_plans": {
                  Row: {
                    "category": Database["public"]['Enums']["plan_category"],"completed_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"link": string | null,"location": string | null,"priority": number,"scheduled_invitation_id": string | null,"space_id": string,"status": Database["public"]['Enums']["plan_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["plan_category"],"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"link"?: string | null,"location"?: string | null,"priority"?: number,"scheduled_invitation_id"?: string | null,"space_id": string,"status"?: Database["public"]['Enums']["plan_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["plan_category"],"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"link"?: string | null,"location"?: string | null,"priority"?: number,"scheduled_invitation_id"?: string | null,"space_id"?: string,"status"?: Database["public"]['Enums']["plan_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shared_plans_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shared_plans_scheduled_invitation_fk"
      columns: ["scheduled_invitation_id"]
isOneToOne: false
      referencedRelation: "plan_invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shared_plans_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"space_invites": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string | null,"expires_at": string,"id": string,"invited_by": string | null,"space_id": string,"status": Database["public"]['Enums']["invite_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string | null,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"space_id": string,"status"?: Database["public"]['Enums']["invite_status"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string | null,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"space_id"?: string,"status"?: Database["public"]['Enums']["invite_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "space_invites_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "space_invites_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "space_invites_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"space_prompts": {
                  Row: {
                    "created_at": string,"kind": string,"payload": NonNullable<Json>,"period_start": string,"space_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"kind": string,"payload": NonNullable<Json>,"period_start": string,"space_id": string
                  }
                  Update: {
                    "created_at"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"period_start"?: string,"space_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "space_prompts_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"streak_freezes": {
                  Row: {
                    "created_at": string,"day": string,"space_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day": string,"space_id": string
                  }
                  Update: {
                    "created_at"?: string,"day"?: string,"space_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "streak_freezes_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"update_attachments": {
                  Row: {
                    "created_at": string,"duration_ms": number | null,"height": number | null,"id": string,"kind": Database["public"]['Enums']["attachment_kind"],"mime": string | null,"position": number,"size_bytes": number | null,"space_id": string,"storage_path": string,"update_id": string,"uploader_id": string,"waveform": (number)[] | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["attachment_kind"],"mime"?: string | null,"position"?: number,"size_bytes"?: number | null,"space_id": string,"storage_path": string,"update_id": string,"uploader_id": string,"waveform"?: (number)[] | null,"width"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["attachment_kind"],"mime"?: string | null,"position"?: number,"size_bytes"?: number | null,"space_id"?: string,"storage_path"?: string,"update_id"?: string,"uploader_id"?: string,"waveform"?: (number)[] | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "update_attachments_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_attachments_update_id_fkey"
      columns: ["update_id"]
isOneToOne: false
      referencedRelation: "life_updates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_attachments_uploader_id_fkey"
      columns: ["uploader_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"update_comments": {
                  Row: {
                    "author_id": string | null,"body": string | null,"created_at": string,"id": string,"space_id": string,"update_id": string,"updated_at": string,"voice_clip_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"space_id": string,"update_id": string,"updated_at"?: string,"voice_clip_id"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"space_id"?: string,"update_id"?: string,"updated_at"?: string,"voice_clip_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "update_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_comments_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_comments_update_id_fkey"
      columns: ["update_id"]
isOneToOne: false
      referencedRelation: "life_updates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_comments_voice_clip_id_fkey"
      columns: ["voice_clip_id"]
isOneToOne: false
      referencedRelation: "voice_clips"
      referencedColumns: ["id"]
    }
                  ]
                },"update_reactions": {
                  Row: {
                    "created_at": string,"emoji": string,"space_id": string,"update_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"emoji": string,"space_id": string,"update_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"emoji"?: string,"space_id"?: string,"update_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "update_reactions_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_reactions_update_id_fkey"
      columns: ["update_id"]
isOneToOne: false
      referencedRelation: "life_updates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "update_reactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"voice_clips": {
                  Row: {
                    "created_at": string,"duration_ms": number,"id": string,"mime": string | null,"owner_id": string,"peaks": (number)[] | null,"size_bytes": number | null,"space_id": string,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_ms": number,"id"?: string,"mime"?: string | null,"owner_id": string,"peaks"?: (number)[] | null,"size_bytes"?: number | null,"space_id": string,"storage_path": string
                  }
                  Update: {
                    "created_at"?: string,"duration_ms"?: number,"id"?: string,"mime"?: string | null,"owner_id"?: string,"peaks"?: (number)[] | null,"size_bytes"?: number | null,"space_id"?: string,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_clips_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_clips_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    }
                  ]
                },"weekly_catchups": {
                  Row: {
                    "best_part": string | null,"created_at": string,"id": string,"looking_forward": string | null,"should_know": string | null,"space_id": string,"stressing": string | null,"submitted_at": string | null,"updated_at": string,"user_id": string,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_part"?: string | null,"created_at"?: string,"id"?: string,"looking_forward"?: string | null,"should_know"?: string | null,"space_id": string,"stressing"?: string | null,"submitted_at"?: string | null,"updated_at"?: string,"user_id": string,"week_start": string
                  }
                  Update: {
                    "best_part"?: string | null,"created_at"?: string,"id"?: string,"looking_forward"?: string | null,"should_know"?: string | null,"space_id"?: string,"stressing"?: string | null,"submitted_at"?: string | null,"updated_at"?: string,"user_id"?: string,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_catchups_space_id_fkey"
      columns: ["space_id"]
isOneToOne: false
      referencedRelation: "friendship_spaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "weekly_catchups_user_id_fkey"
      columns: ["user_id"]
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
            "accept_my_pending_invite":
{ Args: { "p_invite_id": string }; Returns: string
                           },
"accept_space_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"activity_since":
{ Args: { "p_since": string }; Returns: Json
                           },
"adventure_action":
{ Args: { "p_action": string,"p_adventure_id": string,"p_note"?: string,"p_option_id"?: string,"p_remind"?: boolean,"p_voice_clip_id"?: string }; Returns: Database["public"]['Enums']["adventure_status"]
                           },
"consume_companion_quota":
{ Args: { "p_kind": string }; Returns: boolean
                           },
"create_plan_invitation":
{ Args: { "p_details"?: string,"p_ends_at": string,"p_kind": Database["public"]['Enums']["event_kind"],"p_location"?: string,"p_plan_id"?: string,"p_starts_at": string,"p_timezone"?: string,"p_title": string }; Returns: string
                           },
"create_space":
{ Args: { "p_name"?: string }; Returns: string
                           },
"create_space_invite":
{ Args: { "p_email"?: string | null }; Returns: {
              "expires_at": string,"invite_id": string,"token": string
            }[]
                           },
"delete_message":
{ Args: { "p_message_id": string }; Returns: string
                           },
"get_app_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_game_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_invite_preview":
{ Args: { "p_token": string }; Returns: {
              "email_matches": boolean,"expires_at": string,"inviter_name": string,"space_name": string,"status": Database["public"]['Enums']["invite_status"]
            }[]
                           },
"get_my_pending_invite":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_push_public_key":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_sealed_letters":
{ Args: Record<PropertyKey, never>; Returns: {
              "author_id": string,"created_at": string,"id": string,"recipient": Database["public"]['Enums']["letter_recipient"],"unlock_at": string
            }[]
                           },
"invite_accept_for_user":
{ Args: { "p_token": string,"p_user_id": string }; Returns: string
                           },
"invite_redeem_preview":
{ Args: { "p_token": string }; Returns: Json
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"mark_conversation_read":
{ Args: { "p_conversation_id": string }; Returns: undefined
                           },
"mark_visit":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"open_letter":
{ Args: { "p_letter_id": string }; Returns: undefined
                           },
"push_claim":
{ Args: { "p_notification_id": string }; Returns: Json
                           },
"push_record_result":
{ Args: { "p_gone": boolean,"p_ok": boolean,"p_subscription_id": string }; Returns: undefined
                           },
"push_vapid_keys":
{ Args: { "p_candidate"?: Json }; Returns: Json
                           },
"push_verify_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"register_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: string
                           },
"respond_to_plan_invitation":
{ Args: { "p_action": string,"p_ends_at"?: string,"p_invitation_id": string,"p_note"?: string,"p_starts_at"?: string }; Returns: Database["public"]['Enums']["event_status"]
                           },
"revoke_space_invite":
{ Args: { "p_invite_id": string }; Returns: undefined
                           },
"save_space_prompt":
{ Args: { "p_kind": string,"p_payload": Json }; Returns: Json
                           },
"unread_message_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           }
          }
          Enums: {
            "adventure_budget": "free"|"affordable"|"flexible","adventure_mode": "in_person"|"virtual","adventure_mood": "cozy"|"adventurous"|"creative"|"relaxing"|"spontaneous"|"nostalgic","adventure_note_kind": "comment"|"change_request"|"proposal","adventure_option_kind": "date"|"choice","adventure_place": "home"|"out","adventure_setting": "indoor"|"outdoor","adventure_status": "saved"|"proposed"|"changes_requested"|"approved"|"completed"|"declined"|"cancelled","attachment_kind": "image"|"audio","availability_kind": "free"|"busy"|"tentative","availability_recurrence": "once"|"weekly","connection_state": "available"|"busy"|"thinking_of_you"|"lets_catch_up"|"need_you","event_kind": "call"|"meetup","event_status": "pending"|"accepted"|"declined"|"cancelled","invite_status": "pending"|"accepted"|"revoked"|"expired","letter_recipient": "partner"|"both","member_role": "founder"|"member","message_kind": "text"|"image"|"voice","moment_kind": "answer"|"song"|"photo"|"daily_challenge"|"weekly_challenge"|"surprise","notification_type": "message"|"life_update"|"comment"|"reminder"|"plan_invitation"|"invitation_response"|"weekly_catchup"|"connection_status"|"member_joined"|"adventure"|"letter"|"moment"|"celebration","plan_category": "restaurant"|"cafe"|"travel"|"movie_series"|"activity"|"shopping"|"random_idea"|"personal_goal","plan_status": "idea"|"want_to_do"|"planned"|"completed","reminder_category": "important"|"birthday"|"appointment"|"errand"|"bill"|"health"|"other","update_kind": "text"|"photo"|"voice"|"mood"|"highlight","vote_value": "yes"|"maybe"|"no"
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
            "adventure_budget": ["free", "affordable", "flexible"],"adventure_mode": ["in_person", "virtual"],"adventure_mood": ["cozy", "adventurous", "creative", "relaxing", "spontaneous", "nostalgic"],"adventure_note_kind": ["comment", "change_request", "proposal"],"adventure_option_kind": ["date", "choice"],"adventure_place": ["home", "out"],"adventure_setting": ["indoor", "outdoor"],"adventure_status": ["saved", "proposed", "changes_requested", "approved", "completed", "declined", "cancelled"],"attachment_kind": ["image", "audio"],"availability_kind": ["free", "busy", "tentative"],"availability_recurrence": ["once", "weekly"],"connection_state": ["available", "busy", "thinking_of_you", "lets_catch_up", "need_you"],"event_kind": ["call", "meetup"],"event_status": ["pending", "accepted", "declined", "cancelled"],"invite_status": ["pending", "accepted", "revoked", "expired"],"letter_recipient": ["partner", "both"],"member_role": ["founder", "member"],"message_kind": ["text", "image", "voice"],"moment_kind": ["answer", "song", "photo", "daily_challenge", "weekly_challenge", "surprise"],"notification_type": ["message", "life_update", "comment", "reminder", "plan_invitation", "invitation_response", "weekly_catchup", "connection_status", "member_joined", "adventure", "letter", "moment", "celebration"],"plan_category": ["restaurant", "cafe", "travel", "movie_series", "activity", "shopping", "random_idea", "personal_goal"],"plan_status": ["idea", "want_to_do", "planned", "completed"],"reminder_category": ["important", "birthday", "appointment", "errand", "bill", "health", "other"],"update_kind": ["text", "photo", "voice", "mood", "highlight"],"vote_value": ["yes", "maybe", "no"]
          }
        }
} as const
