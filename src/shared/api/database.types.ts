import type { StudyNiche } from '@shared/security';

export type ProfileRow = {
  id: string;
  display_name: string | null;
  study_niche: StudyNiche | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Strictly non-PII profile projection exposed by `public.public_profiles`.
 * Never includes email, phone, or auth metadata.
 */
export type PublicProfile = {
  id: string;
  display_name: string;
  study_niche: StudyNiche;
  avatar_url: string | null;
};

export type StudyRoomRow = {
  id: string;
  host_id: string;
  title: string;
  study_niche: StudyNiche;
  is_private: boolean;
  max_participants: number;
  status: 'active' | 'ended';
  livekit_room_name: string;
  active_until: string | null;
  created_at: string;
  updated_at: string;
};

export type StudyRoomMemberRow = {
  room_id: string;
  user_id: string;
  role: 'host' | 'member';
  joined_at: string;
};

export type MatchmakingQueueRow = {
  user_id: string;
  study_niche: StudyNiche;
  status: 'waiting' | 'matched' | 'cancelled';
  matched_room_id: string | null;
  enqueued_at: string;
  updated_at: string;
};

export type RoomBanRow = {
  id: string;
  room_id: string;
  banned_user_id: string;
  reason: string;
  created_at: string;
};

export type RoomKickVotePublicRow = {
  id: string;
  room_id: string;
  target_user_id: string;
  status: 'open' | 'passed' | 'expired' | 'dismissed';
  active_member_count: number;
  yes_count: number;
  expires_at: string;
  created_at: string;
};

export type KickVoteBallotRow = {
  vote_id: string;
  voter_user_id: string;
  choice: 'yes' | 'no';
  created_at: string;
};

export type StudyAISessionRow = {
  id: string;
  user_id: string;
  title: string;
  study_niche: StudyNiche;
  duration_minutes: number;
  subject_topic: string | null;
  source_type: 'topic' | 'notes' | 'file';
  source_file_name: string | null;
  study_context: string | null;
  context_expires_at: string | null;
  status: 'setup' | 'active' | 'quiz_ready' | 'completed' | 'abandoned';
  started_at: string | null;
  ends_at: string | null;
  completed_at: string | null;
  quiz_score: number | null;
  weak_areas: string[];
  created_at: string;
  updated_at: string;
};

export type StudyAIQuizRow = {
  id: string;
  session_id: string;
  user_id: string;
  questions: unknown;
  user_answers: unknown;
  score: number | null;
  weak_areas: string[];
  created_at: string;
  submitted_at: string | null;
};

export type FocusModePreferencesRow = {
  user_id: string;
  whitelisted_apps: string[];
  strict_mode_enabled: boolean;
  updated_at: string;
};

export type StudyAIMessageRow = {
  id: string;
  session_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
};

export type WellbeingCheckinRow = {
  id: string;
  user_id: string;
  mood_score: number;
  stress_level: number;
  focus_minutes: number;
  reflection_note: string | null;
  checked_in_at: string;
};

export type WellbeingLogRow = {
  id: string;
  user_id: string;
  log_date: string;
  mood_score: number;
  sleep_hours: number;
  stress_level: number;
  energy_level: number;
  adaptive_question: string | null;
  adaptive_score: number | null;
  encrypted_reflection: string | null;
  late_night_study_streak: number;
  skipped_sessions_count: number;
  crisis_keyword_flagged: boolean;
  created_at: string;
  updated_at: string;
};

export type WellbeingReportRow = {
  id: string;
  user_id: string;
  window_start_date: string;
  window_end_date: string;
  days_analyzed: number;
  screening_level: 'low' | 'moderate' | 'elevated' | 'high_distress';
  phq9_theme_summary: string;
  gad7_theme_summary: string;
  behavioral_trends: string[];
  supportive_recommendations: string[];
  recommend_professional_support: boolean;
  crisis_flagged: boolean;
  disclaimer: string;
  created_at: string;
};

export type CounselorRow = {
  id: string;
  full_name: string;
  credentials: string;
  specialties: string[];
  languages: string[];
  fee_inr: number;
  availability_window: 'today' | 'this_week' | 'weekends';
  next_available_slot: string;
  bio: string;
  verified: boolean;
  created_at: string;
};

export type CounselorBookingRow = {
  id: string;
  user_id: string;
  counselor_id: string;
  preferred_slot: string;
  preferred_language: string;
  session_mode: 'video' | 'audio';
  status: 'requested' | 'confirmed' | 'cancelled';
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          display_name?: string | null;
          study_niche?: StudyNiche | null;
          avatar_url?: string | null;
        };
        Update: {
          display_name?: string | null;
          study_niche?: StudyNiche | null;
          avatar_url?: string | null;
        };
        Relationships: [];
      };
      study_rooms: {
        Row: StudyRoomRow;
        Insert: {
          id?: string;
          host_id: string;
          title: string;
          study_niche: StudyNiche;
          is_private?: boolean;
          max_participants?: number;
          active_until?: string | null;
        };
        Update: {
          title?: string;
          study_niche?: StudyNiche;
          is_private?: boolean;
          max_participants?: number;
          status?: 'active' | 'ended';
          active_until?: string | null;
        };
        Relationships: [];
      };
      study_room_members: {
        Row: StudyRoomMemberRow;
        Insert: {
          room_id: string;
          user_id: string;
          role?: 'host' | 'member';
        };
        Update: {
          role?: 'host' | 'member';
        };
        Relationships: [];
      };
      matchmaking_queue: {
        Row: MatchmakingQueueRow;
        Insert: {
          user_id: string;
          study_niche: StudyNiche;
          status?: 'waiting' | 'matched' | 'cancelled';
          matched_room_id?: string | null;
        };
        Update: {
          status?: 'waiting' | 'matched' | 'cancelled';
          matched_room_id?: string | null;
        };
        Relationships: [];
      };
      room_bans: {
        Row: RoomBanRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      kick_vote_ballots: {
        Row: KickVoteBallotRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      study_ai_sessions: {
        Row: StudyAISessionRow;
        Insert: {
          id?: string;
          user_id: string;
          title?: string;
          study_niche: StudyNiche;
          duration_minutes?: number;
          subject_topic?: string | null;
          source_type?: 'topic' | 'notes' | 'file';
          source_file_name?: string | null;
          study_context?: string | null;
          context_expires_at?: string | null;
          status?: 'setup' | 'active' | 'quiz_ready' | 'completed' | 'abandoned';
          started_at?: string | null;
          ends_at?: string | null;
        };
        Update: {
          title?: string;
          study_niche?: StudyNiche;
          study_context?: string | null;
          status?: 'setup' | 'active' | 'quiz_ready' | 'completed' | 'abandoned';
          completed_at?: string | null;
          quiz_score?: number | null;
          weak_areas?: string[];
        };
        Relationships: [];
      };
      study_ai_quizzes: {
        Row: StudyAIQuizRow;
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          questions: unknown;
        };
        Update: {
          user_answers?: unknown;
          score?: number | null;
          weak_areas?: string[];
          submitted_at?: string | null;
        };
        Relationships: [];
      };
      focus_mode_preferences: {
        Row: FocusModePreferencesRow;
        Insert: {
          user_id: string;
          whitelisted_apps?: string[];
          strict_mode_enabled?: boolean;
        };
        Update: {
          whitelisted_apps?: string[];
          strict_mode_enabled?: boolean;
        };
        Relationships: [];
      };
      study_ai_messages: {
        Row: StudyAIMessageRow;
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          role: 'user' | 'assistant';
          content: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      wellbeing_checkins: {
        Row: WellbeingCheckinRow;
        Insert: {
          id?: string;
          user_id: string;
          mood_score: number;
          stress_level: number;
          focus_minutes?: number;
          reflection_note?: string | null;
          checked_in_at?: string;
        };
        Update: {
          mood_score?: number;
          stress_level?: number;
          focus_minutes?: number;
          reflection_note?: string | null;
        };
        Relationships: [];
      };
      wellbeing_logs: {
        Row: WellbeingLogRow;
        Insert: {
          id?: string;
          user_id: string;
          log_date?: string;
          mood_score: number;
          sleep_hours: number;
          stress_level: number;
          energy_level: number;
          adaptive_question?: string | null;
          adaptive_score?: number | null;
          encrypted_reflection?: string | null;
          late_night_study_streak?: number;
          skipped_sessions_count?: number;
          crisis_keyword_flagged?: boolean;
        };
        Update: {
          mood_score?: number;
          sleep_hours?: number;
          stress_level?: number;
          energy_level?: number;
          adaptive_question?: string | null;
          adaptive_score?: number | null;
          encrypted_reflection?: string | null;
          late_night_study_streak?: number;
          skipped_sessions_count?: number;
          crisis_keyword_flagged?: boolean;
        };
        Relationships: [];
      };
      wellbeing_reports: {
        Row: WellbeingReportRow;
        Insert: {
          id?: string;
          user_id: string;
          window_start_date: string;
          window_end_date: string;
          days_analyzed: number;
          screening_level: 'low' | 'moderate' | 'elevated' | 'high_distress';
          phq9_theme_summary: string;
          gad7_theme_summary: string;
          behavioral_trends?: string[];
          supportive_recommendations?: string[];
          recommend_professional_support?: boolean;
          crisis_flagged?: boolean;
          disclaimer: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      counselors: {
        Row: CounselorRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      counselor_bookings: {
        Row: CounselorBookingRow;
        Insert: {
          id?: string;
          user_id: string;
          counselor_id: string;
          preferred_slot: string;
          preferred_language: string;
          session_mode?: 'video' | 'audio';
          status?: 'requested' | 'confirmed' | 'cancelled';
        };
        Update: {
          status?: 'requested' | 'confirmed' | 'cancelled';
        };
        Relationships: [];
      };
    };
    Views: {
      public_profiles: {
        Row: PublicProfile;
        Relationships: [];
      };
      room_kick_votes_public: {
        Row: RoomKickVotePublicRow;
        Relationships: [];
      };
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      study_niche: StudyNiche;
    };
  };
};
