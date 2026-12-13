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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_background_generations: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          image_path: string | null
          style: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_path?: string | null
          style?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_path?: string | null
          style?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_background_generations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bets: {
        Row: {
          amount: number
          created_at: string
          id: string
          match_id: string
          payout: number
          settled_at: string | null
          status: string
          team: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          match_id: string
          payout?: number
          settled_at?: string | null
          status?: string
          team: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          match_id?: string
          payout?: number
          settled_at?: string | null
          status?: string
          team?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bets_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "tournament_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_messages: {
        Row: {
          body: string
          challenge_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          challenge_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          challenge_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_messages_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          booking_confirmed: boolean
          challenger_id: string
          club_id: string | null
          created_at: string
          duration_minutes: number
          id: string
          opponent_id: string
          scheduled_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          booking_confirmed?: boolean
          challenger_id: string
          club_id?: string | null
          created_at?: string
          duration_minutes?: number
          id?: string
          opponent_id: string
          scheduled_at?: string | null
          status?: string
        }
        Update: {
          booking_confirmed?: boolean
          challenger_id?: string
          club_id?: string | null
          created_at?: string
          duration_minutes?: number
          id?: string
          opponent_id?: string
          scheduled_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenges_challenger_id_fkey"
            columns: ["challenger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          id: string
          lat: number | null
          lng: number | null
          municipality: string | null
          name: string
          proposed_by: string | null
          source: string | null
          source_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          municipality?: string | null
          name: string
          proposed_by?: string | null
          source?: string | null
          source_id?: string | null
          status?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          municipality?: string | null
          name?: string
          proposed_by?: string | null
          source?: string | null
          source_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "clubs_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          id: string
          match_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          match_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          match_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          last_read_at: string
          muted: boolean
          request_status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          last_read_at?: string
          muted?: boolean
          request_status?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          last_read_at?: string
          muted?: boolean
          request_status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          creator_id: string
          description: string | null
          id: string
          invite_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          description?: string | null
          id?: string
          invite_code?: string
          name: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          description?: string | null
          id?: string
          invite_code?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      level_history: {
        Row: {
          created_at: string
          delta: number
          id: string
          level_after: number
          match_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          level_after: number
          match_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          level_after?: number
          match_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "level_history_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "level_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          match_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          match_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          match_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lista_espera: {
        Row: {
          ciudad: string | null
          creado_en: string
          email: string
          id: number
          nivel: string | null
          nombre: string
        }
        ComputedFields: never
        Insert: {
          ciudad?: string | null
          creado_en?: string
          email: string
          id?: never
          nivel?: string | null
          nombre: string
        }
        Update: {
          ciudad?: string | null
          creado_en?: string
          email?: string
          id?: never
          nivel?: string | null
          nombre?: string
        }
        Relationships: []
      }
      match_players: {
        Row: {
          created_at: string
          guest_name: string | null
          id: string
          match_id: string
          side: string | null
          team: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_name?: string | null
          id?: string
          match_id: string
          side?: string | null
          team: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          guest_name?: string | null
          id?: string
          match_id?: string
          side?: string | null
          team?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_players_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          club_id: string | null
          club_name: string | null
          confirmation_status: string
          confirmed_by: string | null
          created_at: string
          creator_id: string
          duration_minutes: number
          id: string
          invite_token: string
          note: string | null
          photo_url: string | null
          played_at: string
          racket_label: string | null
          sets: NonNullable<Json>
          updated_at: string
          user_racket_id: string | null
          visibility: string
          winner_team: string | null
          workout_id: string | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          club_name?: string | null
          confirmation_status?: string
          confirmed_by?: string | null
          created_at?: string
          creator_id: string
          duration_minutes?: number
          id?: string
          invite_token?: string
          note?: string | null
          photo_url?: string | null
          played_at?: string
          racket_label?: string | null
          sets?: NonNullable<Json>
          updated_at?: string
          user_racket_id?: string | null
          visibility?: string
          winner_team?: string | null
          workout_id?: string | null
        }
        Update: {
          club_id?: string | null
          club_name?: string | null
          confirmation_status?: string
          confirmed_by?: string | null
          created_at?: string
          creator_id?: string
          duration_minutes?: number
          id?: string
          invite_token?: string
          note?: string | null
          photo_url?: string | null
          played_at?: string
          racket_label?: string | null
          sets?: NonNullable<Json>
          updated_at?: string
          user_racket_id?: string | null
          visibility?: string
          winner_team?: string | null
          workout_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_user_racket_id_fkey"
            columns: ["user_racket_id"]
            isOneToOne: false
            referencedRelation: "user_rackets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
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
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          id: string
          image_path: string | null
          sender_id: string
          story_id: string | null
          story_image_path: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_path?: string | null
          sender_id: string
          story_id?: string | null
          story_image_path?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_path?: string | null
          sender_id?: string
          story_id?: string | null
          story_image_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          match_id: string | null
          read: boolean
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          match_id?: string | null
          read?: boolean
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          match_id?: string | null
          read?: boolean
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          home_club: string | null
          id: string
          is_demo: boolean
          level: number
          level_assessed_at: string | null
          preferred_side: string
          rated_matches: number
          rating: number
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name: string
          home_club?: string | null
          id: string
          is_demo?: boolean
          level?: number
          level_assessed_at?: string | null
          preferred_side?: string
          rated_matches?: number
          rating?: number
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          home_club?: string | null
          id?: string
          is_demo?: boolean
          level?: number
          level_assessed_at?: string | null
          preferred_side?: string
          rated_matches?: number
          rating?: number
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      rackets: {
        Row: {
          brand: string
          created_at: string
          id: string
          model: string
          shape: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          brand: string
          created_at?: string
          id?: string
          model: string
          shape: string
          year?: number | null
        }
        Update: {
          brand?: string
          created_at?: string
          id?: string
          model?: string
          shape?: string
          year?: number | null
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          id: string
          message_id: string | null
          reason: string
          reporter_id: string
          target_comment_id: string | null
          target_match_id: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id?: string | null
          reason: string
          reporter_id: string
          target_comment_id?: string | null
          target_match_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string | null
          reason?: string
          reporter_id?: string
          target_comment_id?: string | null
          target_match_id?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_comment_id_fkey"
            columns: ["target_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_match_id_fkey"
            columns: ["target_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          image_path: string
          media_type: string
          original_author_id: string | null
          reshared_from: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          image_path: string
          media_type?: string
          original_author_id?: string | null
          reshared_from?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          image_path?: string
          media_type?: string
          original_author_id?: string | null
          reshared_from?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stories_original_author_id_fkey"
            columns: ["original_author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stories_reshared_from_fkey"
            columns: ["reshared_from"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      story_mentions: {
        Row: {
          created_at: string
          story_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          story_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          story_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_mentions_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_mentions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      token_wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "token_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_matches: {
        Row: {
          a1: string
          a2: string
          b1: string
          b2: string
          certified_at: string | null
          created_at: string
          id: string
          round_label: string | null
          scheduled_at: string
          score: string | null
          status: string
          tournament_id: string
          winner_team: string | null
        }
        ComputedFields: never
        Insert: {
          a1: string
          a2: string
          b1: string
          b2: string
          certified_at?: string | null
          created_at?: string
          id?: string
          round_label?: string | null
          scheduled_at: string
          score?: string | null
          status?: string
          tournament_id: string
          winner_team?: string | null
        }
        Update: {
          a1?: string
          a2?: string
          b1?: string
          b2?: string
          certified_at?: string | null
          created_at?: string
          id?: string
          round_label?: string | null
          scheduled_at?: string
          score?: string | null
          status?: string
          tournament_id?: string
          winner_team?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_matches_a1_fkey"
            columns: ["a1"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_a2_fkey"
            columns: ["a2"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_b1_fkey"
            columns: ["b1"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_b2_fkey"
            columns: ["b2"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_players: {
        Row: {
          created_at: string
          tournament_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tournament_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tournament_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_players_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          club_name: string | null
          created_at: string
          host_id: string
          id: string
          name: string
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          club_name?: string | null
          created_at?: string
          host_id?: string
          id?: string
          name: string
          starts_at: string
          status?: string
        }
        Update: {
          club_name?: string | null
          created_at?: string
          host_id?: string
          id?: string
          name?: string
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_rackets: {
        Row: {
          created_at: string
          custom_brand: string | null
          custom_model: string | null
          custom_shape: string | null
          id: string
          is_current: boolean
          nickname: string | null
          racket_id: string | null
          retired_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_brand?: string | null
          custom_model?: string | null
          custom_shape?: string | null
          id?: string
          is_current?: boolean
          nickname?: string | null
          racket_id?: string | null
          retired_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          custom_brand?: string | null
          custom_model?: string | null
          custom_shape?: string | null
          id?: string
          is_current?: boolean
          nickname?: string | null
          racket_id?: string | null
          retired_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_rackets_racket_id_fkey"
            columns: ["racket_id"]
            isOneToOne: false
            referencedRelation: "rackets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_rackets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      watch_connections: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string
          external_athlete_id: string | null
          id: string
          refresh_token: string
          source: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at: string
          external_athlete_id?: string | null
          id?: string
          refresh_token: string
          source: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string
          external_athlete_id?: string | null
          id?: string
          refresh_token?: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "watch_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          avg_hr: number | null
          avg_speed_mps: number | null
          calories: number | null
          created_at: string
          distance_meters: number | null
          duration_minutes: number
          external_id: string
          hr_stream: Json | null
          id: string
          max_hr: number | null
          max_speed_mps: number | null
          raw_sport_type: string | null
          source: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_hr?: number | null
          avg_speed_mps?: number | null
          calories?: number | null
          created_at?: string
          distance_meters?: number | null
          duration_minutes: number
          external_id: string
          hr_stream?: Json | null
          id?: string
          max_hr?: number | null
          max_speed_mps?: number | null
          raw_sport_type?: string | null
          source: string
          started_at: string
          user_id: string
        }
        Update: {
          avg_hr?: number | null
          avg_speed_mps?: number | null
          calories?: number | null
          created_at?: string
          distance_meters?: number | null
          duration_minutes?: number
          external_id?: string
          hr_stream?: Json | null
          id?: string
          max_hr?: number | null
          max_speed_mps?: number | null
          raw_sport_type?: string | null
          source?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_group_member_by_username: {
        Args: { _group_id: string; _username: string }
        Returns: string
      }
      admin_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      apply_match_rating: {
        Args: { _at?: string; _match_id: string }
        Returns: undefined
      }
      betting_ranking: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          balance: number
          bets_count: number
          display_name: string
          profit: number
          user_id: string
          username: string
          wins: number
        }[]
      }
      can_chat_challenge: { Args: { _id: string }; Returns: boolean }
      can_message_user: { Args: { _a: string; _b: string }; Returns: boolean }
      can_read_match: { Args: { _id: string }; Returns: boolean }
      can_send_in_conversation: {
        Args: { _conv_id: string; _sender_id: string }
        Returns: boolean
      }
      cancel_tournament_match: { Args: { _match_id: string }; Returns: boolean }
      certify_tournament_match: {
        Args: { _match_id: string; _score: string; _winner: string }
        Returns: boolean
      }
      claim_match_slot: {
        Args: { _slot_id: string; _token: string }
        Returns: boolean
      }
      club_rankings: {
        Args: Record<PropertyKey, never>
        Returns: {
          club: string
          display_name: string
          played: number
          rank_position: number
          username: string
          wins: number
        }[]
      }
      club_rankings_with_municipality: {
        Args: Record<PropertyKey, never>
        Returns: {
          club: string
          display_name: string
          municipality: string
          played: number
          rank_position: number
          username: string
          wins: number
        }[]
      }
      confirm_match: {
        Args: { _id: string; _status: string }
        Returns: boolean
      }
      create_tournament_match: {
        Args: {
          _a1: string
          _a2: string
          _b1: string
          _b2: string
          _round: string
          _scheduled_at: string
          _tournament_id: string
        }
        Returns: string
      }
      get_match_invite: { Args: { _id: string }; Returns: string }
      get_or_create_dm_conversation: {
        Args: { _other_user_id: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invite_preview: { Args: { _token: string }; Returns: Json }
      is_conversation_member: {
        Args: { _conv_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_story_mentioned: { Args: { _story_id: string }; Returns: boolean }
      is_tournament_host: { Args: { _tournament_id: string }; Returns: boolean }
      join_group_by_invite: { Args: { _code: string }; Returns: string }
      owns_match: { Args: { _id: string }; Returns: boolean }
      owns_story: { Args: { _story_id: string }; Returns: boolean }
      place_bet: {
        Args: { _amount: number; _match_id: string; _team: string }
        Returns: string
      }
      rating_delta: {
        Args: {
          _games_against: number
          _games_for: number
          _own: number
          _rated: number
          _rival: number
          _won: boolean
        }
        Returns: number
      }
      reshare_story: { Args: { _story_id: string }; Returns: string }
      respond_challenge: {
        Args: { _id: string; _status: string }
        Returns: boolean
      }
      respond_dm_request: {
        Args: { _conv_id: string; _decision: string }
        Returns: boolean
      }
      save_match: {
        Args: { _details: Json; _id: string; _players: Json }
        Returns: string
      }
      save_match_data: {
        Args: { _details: Json; _players: Json }
        Returns: string
      }
      save_match_with_workout: {
        Args: { _details: Json; _players: Json; _workout_id?: string }
        Returns: string
      }
      schedule_challenge: {
        Args: {
          _booked: boolean
          _club_id: string
          _duration: number
          _id: string
          _scheduled_at: string
        }
        Returns: boolean
      }
      social_pair_allowed: {
        Args: { _a: string; _b: string }
        Returns: boolean
      }
      soft_delete_dm_message: {
        Args: { _message_id: string }
        Returns: boolean
      }
      tournament_pools: {
        Args: { _tournament_id: string }
        Returns: {
          bets_a: number
          bets_b: number
          match_id: string
          pool_a: number
          pool_b: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
