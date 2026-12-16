import type {
  FocusModePreferencesRow,
  StudyAIMessageRow,
  StudyAISessionRow,
} from '@shared/api';

export interface StudyAIConversation {
  session: StudyAISessionRow;
  messages: StudyAIMessageRow[];
}

export type StudyMaterialSourceType = 'topic' | 'notes' | 'file';

export interface PickedStudyFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

export interface StartStudySessionInput {
  durationMinutes: number;
  sourceType: StudyMaterialSourceType;
  subjectTopic?: string;
  pastedNotes?: string;
  file?: PickedStudyFile | null;
}

export interface StudySessionSummary {
  id: string;
  title: string;
  study_niche: StudyAISessionRow['study_niche'];
  duration_minutes: number;
  subject_topic: string | null;
  source_type: 'topic' | 'notes' | 'file';
  source_file_name: string | null;
  status: StudyAISessionRow['status'];
  started_at: string | null;
  ends_at: string | null;
  completed_at: string | null;
  quiz_score: number | null;
  weak_areas: string[];
  created_at: string;
}

export interface ClientQuizQuestion {
  id: string;
  type: 'mcq' | 'short_answer';
  prompt: string;
  topicTag: string;
  options: string[];
}

export interface GeneratedQuizResponse {
  quizId: string;
  questions: ClientQuizQuestion[];
  submitted: boolean;
  score?: number | null;
  weakAreas?: string[];
  results?: QuizQuestionResult[];
}

export interface QuizQuestionAnswerInput {
  selectedOptionIndex?: number;
  textAnswer?: string;
}

export interface QuizQuestionResult {
  questionId: string;
  prompt: string;
  topicTag: string;
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
}

export interface QuizSubmissionResult {
  score: number;
  totalQuestions: number;
  weakAreas: string[];
  results: QuizQuestionResult[];
}

export type FocusPreferences = FocusModePreferencesRow;

export type TutorThreadTarget =
  | { sessionId: string; threadId?: undefined }
  | { threadId: string; sessionId?: undefined };

export interface TutorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface AskStudyTutorResponse {
  reply: string;
  sessionId: string | null;
  threadId: string | null;
}
