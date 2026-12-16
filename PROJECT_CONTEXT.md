# StudySync — Project Context & Engineering Handoff

## 1. Project Overview

**StudySync** (`com.studysync.app`, URL scheme `studysync://`) is a full-stack React Native (Expo) + Supabase mobile application built to improve student study accountability, focus retention, comprehension testing, and mental wellbeing while enforcing strict peer-privacy boundaries.

### Core Problems Addressed
1. **Distracted / Unverified Self-Study**: Passive note-reading leads to poor recall, and phone distractions break focus. StudySync locks distractions during timed sprints via OS-level native app restriction, extracts study context safely on the server, generates & grades a 10-question post-session AI quiz, and offers a multi-turn AI Tutor.
2. **Isolated Studying Without Peer Safety**: Solo students struggle to find peers on the same study track. StudySync auto-matches 5–6 learners sharing an exact `study_niche` (`Engineering`, `Medical`, `UPSC`, `Coding`, `Finance`, `Law`, `Other`) into LiveKit audio/video study lounges with zero PII exposure (`email`/`phone` never leave private tables) and a democratic 30-second vote-to-kick moderation system.
3. **Hidden Burnout & Distress**: Exam prep stress goes unmonitored. StudySync stores encrypted daily reflections (`wellbeing_logs`), tracks passive study-pattern signals (late-night streaks, skipped sprints), unlocks non-diagnostic 7–14 day AI wellness screenings, surfaces one-tap Indian crisis helplines (Tele-MANAS `14416`, Kiran `1800-599-0019`), and provides a verified counselor directory & booking workflow.

### Main User Flow
1. **Boot & Guards (`index.ts` → `App.tsx` → `ProtectedRoute`)**: Restores session tokens from chunked `expo-secure-store`, replays deferred deep links (`studysync://...`), and routes unauthenticated users to `AuthNavigator` (`SignIn`, `SignUp`, `ForgotPassword`), recovery sessions to `UpdatePasswordScreen`, incomplete profiles to `ProfileSetupScreen` (onboarding), or authenticated users into `AppNavigator`.
2. **Group Study (`GroupStudy` tab)**: Join `matchmaking_queue` (paired via heartbeat + Realtime Broadcast/Postgres Changes) or join an open active niche table → mint a 15-min LiveKit JWT from `group-study-token` → join `GroupStudyRoomScreen` (auto-hides tab bar, pauses off-screen video tracks < 40% visible, optional audio-only mode, ephemeral LiveKit DataChannel chat, anonymous vote-to-kick).
3. **Study with AI (`StudyAI` tab)**: Choose `Topic` / `Paste Notes` / `Upload File` (PDF/TXT/MD via private Storage) + sprint duration (`5–180m`) → `study-ai-ingest` creates `study_ai_sessions` → `StudySessionTimerScreen` starts native Focus Mode monitor → completion triggers `study-ai-quiz` (6 MCQ + 4 short-answer) → post-submission review & standalone header both open multi-turn `StudyTutorModal` (`study-ai-chat`).
4. **Student Wellbeing (`Wellbeing` tab)**: Log daily 1–5 mood/stress/energy/sleep + adaptive Q5 + AES-256-GCM reflection via `wellbeing-log` → view 14-day Mood vs Stress chart & passive signals → generate non-diagnostic screening report via `wellbeing-report` once ≥ 7 days logged → filter/book counselors in `CounselorDirectoryScreen`.
5. **Profile & Privacy (`Profile` tab)**: Edit `display_name`, `study_niche`, `avatar_url`; toggle `System` / `Light` / `Dark` theme (`Warm Stationery` / `Quiet Studio`); review peer-visibility guarantees.

---

## 2. Tech Stack & Dependencies

### Frontend & Mobile Runtime (`package.json`, `app.config.ts`)
- **Framework**: Expo `~53.0.0` (New Architecture `newArchEnabled: true`, Android `edgeToEdgeEnabled: true`), React `19.0.0`, React Native `0.79.2`, TypeScript `~5.8.3`.
- **Navigation**: `@react-navigation/native` `^7.1.6`, `@react-navigation/bottom-tabs` `^7.3.10`, `@react-navigation/native-stack` `^7.3.10`, `react-native-screens` `~4.10.0`, `react-native-safe-area-context` `5.4.0`.
- **State, Validation & Storage**: `@tanstack/react-query` `^5.74.3`, `zod` `^3.24.3`, `@react-native-async-storage/async-storage` `2.1.2`, `expo-secure-store` `~14.2.3`.
- **Real-Time Media**: `@livekit/react-native` `^3.2.0`, `@livekit/react-native-expo-plugin` `^1.2.0`, `@livekit/react-native-webrtc` `^150.2.0`, `livekit-client` `^2.20.0`.
- **Expo Utilities**: `expo-auth-session` `~6.1.5`, `expo-crypto` `~14.1.4`, `expo-document-picker` `~13.1.5`, `expo-file-system` `~18.1.11`, `expo-font` `~13.3.2`, `expo-image-picker` `~16.1.4`, `expo-keep-awake` `~14.1.4`, `expo-linking` `~7.1.4`, `expo-speech` `~13.1.7`, `expo-speech-recognition` `^2.1.5` (SDK 53; requires a development build), `expo-status-bar` `~2.2.3`, `expo-web-browser` `~14.1.6`, `react-native-url-polyfill` `^2.0.0`.
- **UI & Styling**: Pure React Native `StyleSheet` + `Animated` (`PressableScale`, `SkeletonBox`, custom vector/geometric tab icons) themed via `ThemeContext.tsx` and `src/shared/ui/theme.ts` (**Warm Stationery** light / **Quiet Studio** dark).
- **Native Focus Mode Bridge**: Custom local module in `modules/focus-mode/` (Android Kotlin: `UsageStatsManager`, `SYSTEM_ALERT_WINDOW`, foreground `specialUse` service; iOS Swift/ObjC: `FamilyControls` + `ManagedSettings`) linked via `./plugins/withFocusMode.js`.

### Backend, Database & External Services (`supabase/config.toml`)
- **Database & Auth**: Supabase PostgreSQL `17`, Supabase GoTrue Auth (`flowType: 'pkce'`), RLS + column-level `GRANT`/`REVOKE`, Supabase Storage (`study-materials` private bucket, `avatars` public bucket), Supabase Realtime (Broadcast + Postgres Changes).
- **Serverless Runtime**: Supabase Edge Functions (Deno TypeScript, `verify_jwt = true`, `@supabase/supabase-js` `^2.49.4` types).
- **AI / LLM Provider**: OpenAI-compatible `/chat/completions` endpoint configured via `AI_PROVIDER_BASE_URL` (default `https://generativelanguage.googleapis.com/v1beta/openai`), `AI_MODEL_NAME` (default `gemini-3.5-flash-lite`, fallback list `gemini-flash-latest`, `gemini-flash-lite-latest` in `supabase/functions/_shared/aiClient.ts`).
- **Media Server**: LiveKit Cloud (`wss://...` & HTTP Twirp `/twirp/livekit.RoomService/RemoveParticipant`, HS256 JWT minted server-side in `supabase/functions/_shared/livekit.ts`).
- **Linting & Tests**: `eslint` `^9.25.0`, `typescript-eslint` `^8.31.1`, Node native test runner (`node --test tests/*.test.ts`). (No `requirements.txt` / Python backend; all tooling is Node + Deno + native Gradle/Xcode.)

---

## 3. Directory & File Structure

*(Excludes `node_modules/`, `.git/`, generated `android/`, `ios/`, `.expo/`, and `supabase/.temp/`.)*

```text
studysync/
├── Frontend_Files_List.pdf               # Generated frontend files inventory PDF
├── PROJECT_CONTEXT.md                      # This engineering handoff reference
├── README.md                               # Quick project summary & setup notes
├── StudySync_Architecture_Report.pdf       # Generated system architecture PDF report
├── app.config.ts                           # Expo app config, permissions, ImagePicker, LiveKit & FocusMode plugins
├── babel.config.js                         # Babel preset & module-resolver aliases
├── eslint.config.mjs                       # ESLint flat config covering src, tests, supabase/functions
├── index.ts                                # App entry: LiveKit globals, crypto polyfill, root mount
├── package.json                            # Scripts (typecheck, lint, test, start) & exact versions
├── tsconfig.json                           # Strict RN TypeScript config & @/*, @features/*, @shared/* paths
├── tsconfig.functions.json                 # Strict Deno/Edge-Function TypeScript check config
├── .env.example                            # Public EXPO_PUBLIC_* template (never put secrets here)
│
├── modules/focus-mode/                     # Native Focus Mode app-blocker modules
│   ├── StudySyncFocusMode.podspec          # CocoaPods spec linking iOS Swift/ObjC FocusMode bridge
│   ├── android/.../focusmode/
│   │   ├── FocusModeModule.kt              # NativeMethods: permission checks/prompts, start/stop service
│   │   ├── FocusModePackage.kt             # ReactPackage registering StudySyncFocusMode module
│   │   └── FocusMonitorService.kt          # Foreground UsageStatsManager poller & redirect overlay
│   └── ios/
│       ├── FocusModeBridge.m               # RCT_EXTERN_MODULE ObjC bridge declarations
│       └── FocusModeModule.swift           # FamilyControls auth + ManagedSettingsStore shields
├── plugins/
│   └── withFocusMode.js                    # Expo config plugin injecting Android/iOS Focus permissions & sources
│
├── src/
│   ├── App.tsx                             # Root SafeAreaProvider, ThemeProvider, QueryClient, AuthProvider
│   ├── navigation/
│   │   ├── RootNavigator.tsx               # Top-level ProtectedRoute -> AppNavigator shell
│   │   ├── ProtectedRoute.tsx              # Auth/recovery/onboarding guard, skeleton loader, deep-link replay
│   │   ├── AuthNavigator.tsx               # SignIn, SignUp, ForgotPassword stack
│   │   ├── AppNavigator.tsx                # 4-tab shell (GroupStudy, StudyAI, Wellbeing, Profile), hides bar in fullscreen routes
│   │   ├── GroupStudyNavigator.tsx         # Lazy GroupStudyLobby + GroupStudyRoom stack
│   │   ├── StudyAINavigator.tsx            # Lazy StudyAISetup, FocusPermissions, FocusWhitelist, StudySessionTimer, StudyQuiz
│   │   ├── WellbeingNavigator.tsx          # Lazy WellbeingHome, WellbeingReport, CounselorDirectory
│   │   ├── linking.ts                      # Deep linking config (`studysync://`) + deferred route replay helper
│   │   └── types.ts                        # ParamList type definitions for all navigators
│   │
│   ├── shared/
│   │   ├── api/
│   │   │   ├── database.types.ts           # Typed PostgreSQL row/insert/update definitions for Supabase client
│   │   │   ├── edgeFunctions.ts            # `invokeEdgeFunction` extracting HTTP status & JSON errors (`EdgeFunctionError`)
│   │   │   ├── index.ts                    # Barrel exports for Supabase client, query helpers, DB types
│   │   │   ├── networkStatus.ts            # Online/offline monitor (`useIsOffline`)
│   │   │   ├── queryClient.ts              # TanStack QueryClient config (5m staleTime, smart retry, AppState focus)
│   │   │   ├── queryKeys.ts                # Canonical hierarchical React Query keys
│   │   │   └── supabase.ts                 # Configured Supabase PKCE client using `secureStorage`
│   │   ├── config/
│   │   │   └── env.ts                      # Zod-validated `EXPO_PUBLIC_*` client env loader (`getClientEnv`)
│   │   ├── security/
│   │   │   ├── cryptoPolyfill.ts           # `globalThis.crypto.getRandomValues` polyfill via `expo-crypto`
│   │   │   ├── index.ts                    # Shared security & validator barrel
│   │   │   ├── secureStorage.ts            # Mutex-serialized chunked `expo-secure-store` adapter (handles large JWTs)
│   │   │   └── validators.ts               # Zod auth/profile schemas, UUIDv1-8 validator, `sanitizePlainText`, `redactErrorForUser`
│   │   └── ui/
│   │       ├── Button.tsx                  # Primary/secondary/ghost/danger tactile button with loading state
│   │       ├── FeatureErrorBoundary.tsx    # React error boundary with reset recovery per feature tab
│   │       ├── Input.tsx                   # Themed text input with label, validation state, focus border
│   │       ├── LazyScreen.tsx              # `React.Suspense` skeleton fallback for lazy screens
│   │       ├── NicheSelector.tsx           # 2-column + full-width Study Niche selection grid
│   │       ├── OfflineBanner.tsx           # Compact network-offline status pill
│   │       ├── PressableScale.tsx          # Animated spring press feedback (`scaleTo`) wrapper
│   │       ├── Screen.tsx                  # SafeArea + OfflineBanner + KeyboardAvoidingView + ScrollView wrapper
│   │       ├── SkeletonBox.tsx             # Shimmering layout placeholder primitive
│   │       ├── StatusBanner.tsx            # Flat error/success alert banner with left accent bar
│   │       ├── ThemeContext.tsx            # Persisted AsyncStorage `system`/`light`/`dark` theme context & `useThemeStyles`
│   │       ├── ThemeToggleBar.tsx          # Animated 3-option segmented appearance control
│   │       ├── index.ts                    # Shared UI barrel
│   │       └── theme.ts                    # Light/Dark WCAG-AA color tokens, typography, spacing, radii, `tabularNums`
│   │
│   └── features/
│       ├── auth/
│       │   ├── api/authApi.ts              # Email/password auth, recovery, PKCE OAuth, single-use callback deduplication
│       │   ├── api/profileApi.ts           # Own `profiles` CRUD, avatar Storage upload/removal (`avatars` bucket), and non-PII `public_profiles` queries
│       │   ├── components/AuthHeader.tsx          # Editorial screen header for Auth flows
│       │   ├── components/OAuthButtons.tsx        # Conditionally renders Google/Apple Sign-In based on `/auth/v1/settings`
│       │   ├── components/ProfilePhotoPicker.tsx  # 88px circular photo preview/monogram, camera & library picker, removal, and permission banner
│       │   ├── context/AuthContext.tsx     # Auth state listener exposing ONLY opaque `userId` + recovery/deep-link state
│       │   ├── hooks/useProfile.ts         # React Query profile, avatar upload/remove mutations, & peer lookup hooks with optimistic updates
│       │   ├── screens/*.tsx               # SignIn, SignUp, ForgotPassword, UpdatePassword, ProfileSetup (`onboarding`|`settings`)
│       │   └── index.ts                    # Auth feature public barrel
│       ├── groupStudy/
│       │   ├── api/groupStudyApi.ts        # Matchmaking/token/vote Edge Function calls + `get_open_study_rooms` RPC (`hostDisplayName`, zero-PII members)
│       │   ├── components/
│       │   │   ├── KickVoteBanner.tsx      # Floating 30s countdown vote-to-kick poll bar (`Yes`/`No`)
│       │   │   ├── ParticipantTile.tsx     # LiveKit VideoTrack / avatar monogram tile (pauses off-screen/audio-only)
│       │   │   └── RoomChatSheet.tsx       # Ephemeral LiveKit DataChannel chat bottom sheet
│       │   ├── hooks/
│       │   │   ├── useGroupStudyRoom.ts    # LiveKit room connection, token refresh, track visibility sync, Realtime votes
│       │   │   └── useMatchmaking.ts       # Immediate matchmaking + persistent niche `open_rooms_updated` Realtime listener & transient host-excluded alerts
│       │   ├── screens/
│       │   │   ├── GroupStudyScreen.tsx    # Niche Matchmaking lounge, dismissible `latestOpenRoomAlert` card, Open Tables (`1/6 studying`), Niche Peers directory
│       │   │   └── GroupStudyRoomScreen.tsx# Active peer video grid, solo open-table banner (`memberCount === 1`), control dock, vote & chat overlays
│       │   ├── types.ts & index.ts         # Group Study types & exports
│       ├── studyAI/
│       │   ├── api/studyAiApi.ts           # Storage upload, `study-ai-ingest` (`sprint`|`tutor_only`), `study-ai-chat`, `study-ai-quiz`, focus prefs & RPCs
│       │   ├── components/
│       │   │   ├── FocusRingProgress.tsx   # Circular progress ring for focus countdown
│       │   │   ├── VoiceTutorCard.tsx      # Custom wake-word controls, live status/transcript, and tutor-name editor
│       │   │   └── StudyTutorModal.tsx     # Bottom-sheet multi-turn AI Tutor with `"Attach Document"` picker, clearable `source_file_name` chip, Unicode math cleanup, `"New Topic"`, offline banner & optimistic UI
│       │   ├── hooks/
│       │   │   ├── useStudyAI.ts           # Session/quiz/prefs hooks, `useUploadTutorDocument`, & `useStudyTutorController` (`sessionId` / `threadId` strict single-scope switching)
│       │   │   └── useVoiceTutor.ts        # Custom wake-word speech-to-text and spoken AI replies
│       │   ├── native/FocusModeBridge.ts   # Typed JS wrapper + platform essential-app package/bundle ID resolver
│       │   ├── screens/
│       │   │   ├── StudyAIScreen.tsx       # 3-step session builder, wake-word voice tutor, recent sessions & standalone/active-session AI Tutor entry
│       │   │   ├── FocusPermissionsScreen.tsx # Android Usage/Overlay/Notifications & iOS FamilyControls checklist
│       │   │   ├── FocusWhitelistScreen.tsx# Toggle essential apps & strict blocking policy
│       │   │   ├── StudySessionTimerScreen.tsx # Distraction-free sprint timer synced to server `ends_at`, native shield & session AI Tutor
│       │   │   └── StudyQuizScreen.tsx     # 10-question exam + breakdown review + session-scoped AI Tutor button
│       │   ├── utils/
│       │   │   ├── formatStudyText.ts      # Plain-text Unicode math & bullet formatter stripping LaTeX `$...$`/`$$...$$` safely while preserving currency/code
│       │   │   ├── pickStudyDocument.ts    # Shared PDF/TXT/MD document picker (10 MB limit & extension MIME inference)
│       │   │   └── tutorScope.ts           # Single-scope UUID & `study_ai_messages_single_scope_check` payload enforcer
│       │   └── types.ts & index.ts         # Study AI types & exports
│       └── wellbeing/
│           ├── api/wellbeingApi.ts         # `wellbeing-log`, `wellbeing-report`, `counselors`, `counselor_bookings` APIs
│           ├── components/
│           │   ├── CrisisHelplineBanner.tsx# Instant `tel:14416` (Tele-MANAS) & `tel:18005990019` (Kiran) triggers
│           │   ├── ScaleSelector.tsx       # 5-step tactile selector rail for Mood/Stress/Energy/Adaptive Q5
│           │   └── WellbeingTrendChart.tsx # 14-day Mood vs Stress grouped bar visualization
│           ├── hooks/useWellbeing.ts       # Wellbeing logs, reports, counselor filters, optimistic booking mutations
│           ├── screens/
│           │   ├── WellbeingScreen.tsx     # Daily encrypted check-in, passive signals, chart, screening CTA
│           │   ├── WellbeingReportScreen.tsx # PHQ-9/GAD-7 themed AI screening digest + mandatory disclaimer
│           │   └── CounselorDirectoryScreen.tsx # Language/fee/availability filters + booking/cancellation flow
│           ├── utils/wellbeingSafety.ts    # Client crisis keyword check, adaptive Q5 selector, local date, `MANDATORY_DISCLAIMER`
│           ├── types.ts & index.ts         # Wellbeing types & exports
│
├── supabase/
│   ├── .env.example                        # Edge Function & Auth secret names template
│   ├── config.toml                         # Local Supabase ports, Auth/OAuth settings, `verify_jwt = true` for all 8 functions
│   ├── functions/
│   │   ├── deno.json & deno-shim.d.ts      # Deno imports & TS ambient types for functions
│   │   ├── _shared/
│   │   │   ├── aiClient.ts                 # Bounded-timeout OpenAI-compatible `/chat/completions` caller + Gemini fallbacks
│   │   │   ├── cors.ts                     # `ALLOWED_ORIGIN` CORS, RFC UUID validator (`isUuid`), `jsonResponse` (`Cache-Control: no-store`)
│   │   │   ├── documentExtractor.ts        # Multi-page PDF (`pdfjs-serverless` + Deflate fallback) & UTF-8 text extractor (30k cap, encrypted/scanned rejection)
│   │   │   ├── env.ts                      # Strict Edge secret loaders (fails fast if missing)
│   │   │   ├── livekit.ts                  # Server-side LiveKit HS256 JWT minting (900s max TTL) & Twirp `RemoveParticipant`
│   │   │   ├── rateLimit.ts                # `enforceRateLimit` (fail-closed 503) & `refundRateLimit` RPC wrappers
│   │   │   ├── realtime.ts                 # Server-side Supabase Realtime REST Broadcast publisher
│   │   │   ├── sanitize.ts                 # `sanitizePlainText` & `sanitizeForLlmPrompt` (`<USER_STUDY_DATA>` boundaries)
│   │   │   ├── supabaseClient.ts           # Per-request RLS `userClient` (`Authorization` forward) & `adminClient`
│   │   │   ├── tutorConversation.ts        # Pedagogical prompt, session context validator (`<USER_STUDY_DATA>`), & 12k-char turn normalization
│   │   │   └── wellbeingCrypto.ts          # AES-256-GCM reflection encryption (HKDF v2 + key-rotation fallback) & distress detector
│   │   ├── group-study-matchmake/index.ts  # Queue `enqueue`, `heartbeat`, `cancel`, `join`, `leave` + Realtime events
│   │   ├── group-study-token/index.ts      # Ban/membership check + LiveKit token generation with non-PII profile metadata
│   │   ├── group-study-vote/index.ts       # Vote `initiate`, `cast`, `resolve` + automatic >50% ban & LiveKit eviction
│   │   ├── study-ai-ingest/index.ts        # Material validation, private Storage extraction (`pdfjs-serverless@2.1.2` + fallback), temp cleanup in `finally`, session creation (`30k` chars)
│   │   ├── study-ai-chat/index.ts          # Multi-turn Tutor (`history` & `ask`) with RLS-checked session `study_context` injection & expiry checks
│   │   ├── study-ai-quiz/index.ts          # Strict JSON-schema 10-question generator + atomic server grading (preserves `study_context` until `context_expires_at`)
│   │   ├── wellbeing-log/index.ts          # `list` (decrypt) & `upsert` (encrypt + compute passive streaks/skips + crisis scan)
│   │   └── wellbeing-report/index.ts       # 7–14 day non-diagnostic LLM screening generator with clinical-term scrubber
│   └── migrations/                         # 16 ordered SQL migrations (schemas, RLS, indexes, atomic RPCs, hardening)
│
└── tests/
    ├── edgeSecurity.test.ts                # Sanitization, CORS, HKDF crypto, crisis detection, Tutor multi-turn unit tests
    ├── securityAndWellbeing.test.ts        # Client Zod validators, redaction, client crisis keywords, adaptive Q5 tests
    └── theme.test.ts                       # Theme resolution, token parity, WCAG AA contrast ratio assertions
```

---

## 4. Architecture & Data Flow

### System Communication Pattern
1. **Authentication & Client Boundary**:
   - `src/shared/api/supabase.ts` initializes `createClient<Database>` with `flowType: 'pkce'` and `secureStorage` (splits JWT payloads >1800 bytes cleanly across mutex-locked `expo-secure-store` entries).
   - `AuthContext` exposes **only** `userId`, `isAuthenticated`, `isPasswordRecovery`, `authError`, `pendingDeepLinkUrl` — email/phone metadata is never stored in Redux/React Query/UI.
   - `database.types.ts` excludes PII columns; peer discovery reads only `public.public_profiles` (view backed by `public.public_profile_cards` synced via triggers from `public.profiles`, exposing strictly `id`, `display_name`, `study_niche`, `avatar_url`).
2. **Client Data Layer**:
   - Reads and simple RLS-guarded writes use PostgREST (`supabase.from(...)`) or `SECURITY DEFINER` RPCs (`supabase.rpc(...)`).
   - Privileged, rate-limited, secret-bearing, or LLM-calling workflows route through `invokeEdgeFunction(name, body)` (`src/shared/api/edgeFunctions.ts`), which forwards the user's Supabase JWT.
3. **Edge Function Security Pipeline**:
   - Every Edge Function (`verify_jwt = true` in `supabase/config.toml`) re-validates `Authorization: Bearer <jwt>` via `userClient.auth.getUser()`, parses JSON safely (`parseJsonBody`), checks Postgres rate limits (`enforceRateLimit` → `check_rate_limit` failing **closed** with HTTP `503` on RPC error), sets `'Cache-Control': 'no-store'` via `jsonResponse`, and refunds slots (`refundRateLimit`) on upstream AI timeouts/502s.

### Supabase Edge Function Endpoints (`supabase/functions/*`)

| Function | Actions / Input | Rate Limit | Core Responsibility & External Calls |
| :--- | :--- | :--- | :--- |
| `group-study-matchmake` | `enqueue` \| `heartbeat` \| `cancel` \| `join` \| `leave` (`roomId?`) | `12/60s` (`heartbeat`: `20/60s`) | Calls `matchmake_niche_room` (immediately joins an open unbanned niche room `< 6` peers or opens a new room as `host`), `heartbeat_matchmaking_queue`, `join_open_study_room`, `leave_study_room`; returns `createdNewRoom` + non-PII room metadata; broadcasts `match_found`, `room_members_changed`, and `open_rooms_updated` (`matchmaking:<niche>`) on create/join/leave; evicts leaving users via LiveKit Twirp. |
| `group-study-token` | `{ roomId }` | `12/60s` | Rejects expired rooms & `room_bans`; verifies active `study_room_members` row; reads `display_name` & `avatar_url`; returns HS256 LiveKit JWT (≤ 900s TTL) + `livekitUrl`. |
| `group-study-vote` | `initiate` \| `cast` \| `resolve` (`roomId`/`targetUserId`/`voteId`/`choice`) | `15/60s` | Executes `initiate_kick_vote_atomic` (30s window) & `cast_kick_vote_atomic`; if `status === 'passed'` (>50% yes), adds `room_bans` row, removes member, calls LiveKit `RemoveParticipant`, broadcasts `kick_vote_resolved`. |
| `study-ai-ingest` | `{ mode? ('sprint' \| 'tutor_only'), durationMinutes? (5..180), subjectTopic?, pastedNotes?, fileStoragePath?, fileName?, mimeType? }` | — *(Storage/RLS + 10MB file limit)* | Downloads private file from `study-materials/<uid>/...`, extracts up to `30,000` sanitized chars via `npm:pdfjs-serverless@2.1.2` (supporting PDF 1.5+ object streams & compressed xref tables, with BT/Deflate fallback and HTTP `400` on encrypted/scanned PDFs) or UTF-8 text/Markdown, deletes temporary Storage object in `finally`, creates `active` sprint session (`context_expires_at = duration + 120m`) or `setup` Tutor-only session (`context_expires_at = now + 4h`, no timer). |
| `study-ai-chat` | `history` \| `ask` (`prompt`, optional `sessionId` or `threadId`) | `30/600s` | Verifies session ownership via RLS before loading `study_context` via `adminClient` (`410` if missing/expired), fetches last `16` (`ask`) or `40` (`history`) turns via RLS `study_ai_messages`, builds fenced multi-turn OpenAI prompt (`12k` char budget), calls `fetchAiChatCompletion` (`temperature: 0.4`), persists turn with `T`/`T+1ms` timestamps. |
| `study-ai-quiz` | `generate` \| `submit` (`sessionId`, `answers`) | `generate`: `10/3600s` | Generates strict JSON-schema 10-question quiz (6 MCQ + 4 short-answer) grounded in `study_context`, saves to `study_ai_quizzes`; on `submit`, grades MCQs + normalized short-answer `keyConcepts` and commits atomically via `submit_study_quiz_atomic` (extending `context_expires_at` by `>= 2h` while keeping `study_context` for Tutor doubts). |
| `wellbeing-log` | `list` (`days: 1..30`) \| `upsert` (`moodScore`, `sleepHours`, `stressLevel`, `energyLevel`, `adaptiveQuestion`, `adaptiveScore`, `reflectionNote`, `logDate`, `timezoneOffsetMinutes`) | `20/600s` | Encrypts/decrypts `reflectionNote` using `WELLBEING_ENCRYPTION_KEY` (HKDF-SHA-256 AES-256-GCM with `user_id` AAD + v1/previous-key fallback), scans for distress keywords, computes 7d `late_night_study_streak` & `skipped_sessions_count`, upserts `wellbeing_logs`. |
| `wellbeing-report` | `{ windowDays (7..14), timezoneOffsetMinutes }` | `5/3600s` | Requires ≥ 7 days logged; decrypts window reflections + metrics; generates JSON-schema PHQ-9/GAD-7 themed screening (`low`/`moderate`/`elevated`/`high_distress`), strips prohibited clinical diagnosis wording, stores row in `wellbeing_reports` with `MANDATORY_DISCLAIMER`. |

### Database Schema, Views & Key RPCs (`supabase/migrations/`)
- **Identity & Peer Views**:
  - `public.profiles` (`id`, `display_name`, `study_niche` enum, `avatar_url`, `ai_tutor_name` defaulting to `Anti-Gravity`, timestamps; auto-created by `handle_new_user()` trigger on `auth.users`). Strictly owner-only RLS (`(select auth.uid()) = id`); `ai_tutor_name` is private and is not included in peer-profile views.
  - `public.public_profile_cards` & `public.public_profiles` view (`id`, `display_name`, `study_niche`, `avatar_url`; synced via trigger, `GRANT SELECT` to `authenticated` only).
  - Storage bucket `avatars` (`public = true`, 5 MB limit, `image/jpeg`/`image/png`/`image/webp`; public `SELECT` for image rendering, owner `<uid>/*` RLS for `INSERT`/`UPDATE`/`DELETE`).
- **Group Study**:
  - `public.study_rooms` (`id`, `host_id`, `title`, `study_niche`, `is_private`, `max_participants`, `status` `'active'|'ended'`, `livekit_room_name`, `active_until`). Direct client writes revoked.
  - `public.study_room_members` (`room_id`, `user_id`, `role` `'host'|'member'`; member cap trigger `enforce_study_room_member_cap`, owner/member-only SELECT RLS; non-members read aggregate counts via `get_open_study_rooms` RPC and exits serialize via `leave_study_room` niche lock).
  - `public.matchmaking_queue` (`user_id` PK, `study_niche`, `status` `'waiting'|'matched'|'cancelled'`, `matched_room_id`, `last_heartbeat_at`).
  - `public.room_bans` (`id`, `room_id`, `banned_user_id`, `reason`) & `public.kick_votes` (`status` `'open'|'passed'|'expired'|'dismissed'`, `yes_count`, `active_member_count`, `expires_at`) + `public.room_kick_votes_public` view + `public.kick_vote_ballots`.
- **Study with AI**:
  - `public.study_ai_sessions` (`id`, `user_id`, `title`, `study_niche`, `duration_minutes` `5..180`, `subject_topic`, `source_type` `'topic'|'notes'|'file'`, `source_file_name`, `study_context` *(column SELECT revoked from `authenticated`)*, `context_expires_at`, `status` `'setup'|'active'|'quiz_ready'|'completed'|'abandoned'`, `started_at`, `ends_at`, `completed_at`, `quiz_score`, `weak_areas`). Direct writes locked behind RPCs (`abandon_study_session`, `finish_study_session_timer`, `submit_study_quiz_atomic`) and Edge Functions.
  - `public.study_ai_messages` (`id`, `session_id` *nullable* FK→`study_ai_sessions`, `thread_id` *nullable* `uuid`, `user_id`, `role` `'user'|'assistant'`, `content`, `created_at`; `study_ai_messages_single_scope_check` prevents setting both `session_id` and `thread_id`; owner RLS supports both `session_id IS NULL` and owned sessions).
  - `public.study_ai_quizzes` (`id`, `session_id` UNIQUE, `user_id`, `questions` jsonb checked for length 10, `user_answers`, `score`, `weak_areas`, `submitted_at`).
  - `public.focus_mode_preferences` (`user_id` PK, `whitelisted_apps` `text[]`, `strict_mode_enabled`).
  - Storage bucket `study-materials` (`public = false`, owner-folder RLS on `<uid>/*`).
- **Wellbeing & Security**:
  - `public.wellbeing_logs` (`user_id`+`log_date`, 1–5 metrics, `sleep_hours`, `adaptive_question`/`score`, `encrypted_reflection` `LIKE 'v1:%' OR LIKE 'v2:%'`, `late_night_study_streak`, `skipped_sessions_count`, `crisis_keyword_flagged`; client inserts/updates revoked → must go through `wellbeing-log`).
  - `public.wellbeing_reports` (`window_start_date`, `window_end_date`, `screening_level`, `phq9_theme_summary`, `gad7_theme_summary`, `behavioral_trends`, `supportive_recommendations`, `recommend_professional_support`, `crisis_flagged`, `disclaimer`).
  - `public.counselors` (4 seeded `is_demo = true` rows + `verified` boolean) & `public.counselor_bookings` (one active booking per `(user_id, counselor_id, requested_date)`; `UPDATE` limited by column grant & trigger to cancelling `requested -> cancelled`).
  - `public.wellbeing_checkins` (legacy initial table from migration `0002` superseded by `wellbeing_logs`).
  - `private.api_rate_limits` + `public.check_rate_limit`, `public.refund_rate_limit`, `public.cleanup_expired_state` (service_role only).

---

## 5. Core Features & Current Status

### Completed
- **Authentication, Onboarding & Privacy**: Email/password, forgot/reset password recovery flow, conditional Google/Apple PKCE OAuth, single-use callback deduplication, chunked SecureStore persistence, native Profile Photo upload UI (`ProfilePhotoPicker` with camera/library picker, 5 MB limit, and removal backed by `avatars` Storage bucket), and strict PII separation (`public_profiles` / `public_profile_cards`).
- **Warm Stationery & Quiet Studio UI + Theme System**: Full light/dark design system with persistent `System`/`Light`/`Dark` segmented control, `SafeArea` & keyboard handling across all screens, `SkeletonBox` lazy fallbacks, tactile `PressableScale` controls, `OfflineBanner`, and `FeatureErrorBoundary` isolation (UI/UX verified via interactive walkthrough on a connected Android device with zero `logcat` errors).
- **Group Study Matchmaking & LiveKit Lounge**: Immediate niche matchmaking (`matchmake_niche_room` joins open unbanned rooms `< 6` peers or opens a new room immediately as `host` with `max_participants = 6`), live `open_rooms_updated` Broadcast + Postgres Changes lobby sync with transient `"New Open Table"` join alerts for peers (never shown to the room creator), solo-host `"Your table is open"` banner inside `GroupStudyRoomScreen`, server-minted short-lived LiveKit JWTs, 40%-visibility FlatList video pause/resume (`syncRemoteVideoTracks`), audio-only low-bandwidth toggle, DataChannel chat sheet, and atomic 30s democratic vote-to-kick + `room_bans`.
- **Study with AI, Android Focus Mode & Multi-Turn Tutor**:
  - Topic/notes/PDF-TXT-MD ingestion (`study-ai-ingest`), server-authoritative countdown timer (`StudySessionTimerScreen`), Android `FocusMonitorService` (`UsageStatsManager` + `SYSTEM_ALERT_WINDOW` redirect overlay), whitelist settings (`emergency` locked on), 10-question structured quiz & grading (`study-ai-quiz`).
  - Multi-turn AI Tutor (`study-ai-chat` + `StudyTutorModal` + `useStudyTutorController`): supports in-modal PDF/TXT/MD document attachment (`Attach Document` → `createTutorDocumentSession` → `study-ai-ingest` with `mode: 'tutor_only'` creating a `setup` session without a timer), clearable `source_file_name` chip (`×` clears to a fresh standalone `"New Topic"` thread preserving `study_ai_messages_single_scope_check`), `sessionId`-bound chats from `StudyAIScreen` (including reopening `Tutor doc` rows in Recent Sessions), `StudySessionTimerScreen`, and post-quiz `StudyQuizScreen` review (keeping `study_context` intact for `>= 2 hours` past quiz submission and returning explicit expiry errors if purged), persistent standalone `threadId` in `AsyncStorage`, `12k`-char rolling history + `<USER_STUDY_DATA>` fencing.
- **Student Wellbeing**: Daily adaptive check-in, encrypted reflections (HKDF AES-256-GCM with key rotation), passive signal tracking, 14-day trend bar chart, PHQ-9/GAD-7 themed AI screening digest with medical non-diagnosis disclaimer, Tele-MANAS/Kiran crisis banners, and filterable Counselor Directory & bookings.

### Work in Progress / Deployment Prerequisites
- **Backend Deployment Synced (`voiuimrbalixbmfcyuoz`)**: All 16 migrations (`202612110001`–`20261215170000`) and all 8 Edge Functions (including updated `group-study-matchmake`, `study-ai-ingest`, `study-ai-chat`, and `study-ai-quiz`) are deployed live on linked project `voiuimrbalixbmfcyuoz` and verified end-to-end on Android (`SM_M356B`). If targeting iOS later, run `npx expo prebuild --platform ios --clean` on macOS with Xcode/CocoaPods before building.
- **Auth Providers & Email Confirmation Disabled by Default in `supabase/config.toml`**: `enable_confirmations = false`, `[auth.external.google] enabled = false`, and `[auth.external.apple] enabled = false`. Configure Custom SMTP and OAuth client credentials in Supabase Dashboard (and update redirect URLs) to enable email verification and social sign-in in production.
- **iOS Focus Mode (`FamilyControls` / `ManagedSettings`)**: Swift module (`modules/focus-mode/ios/FocusModeModule.swift`) and `com.apple.developer.family-controls` entitlement (`plugins/withFocusMode.js`) are wired, applying category-wide shields (`.all()`), but App Store distribution requires Apple's manual Family Controls entitlement approval and physical iOS device verification (untested on iOS hardware here).
- **Counselor Seed Listings (`is_demo = true`)**: The 4 seeded Indian counselors carry `is_demo = true` (rendered with a `"Sample Listing"` pill). Replace or supplement via admin database inserts before production onboarding.

### Known Bugs / Technical Limitations / Immediate TODOs
- **Release Signing Fallback (`android/app/build.gradle`)**: Local `assembleRelease` falls back to Android's debug keystore if `MYAPP_UPLOAD_*` properties/env vars are absent (guarded by `PRODUCTION_RELEASE=true`, which fails cleanly if signing keys are missing).
- **Scanned / Image-Only PDF Limits (`documentExtractor.ts` / `study-ai-ingest`)**: Digital text-based PDFs (including PDF 1.5+ compressed object streams and xref tables) are extracted cleanly via `pdfjs-serverless@2.1.2`. Image-only scanned PDFs (no OCR layer) or password-encrypted PDFs fail clearly with HTTP `400` requesting a text-based PDF, TXT, or MD file.
- **Scheduled Cleanup Dependency (`cleanup_expired_state()`)**: Migration `20261213191506` auto-schedules `*/5 * * * *` cleanup **only if** the `pg_cron` extension is enabled; otherwise expired `study_context` payloads, ended rooms, stale matchmaking rows, and old `api_rate_limits` rows must be cleaned up externally.
- **Test Coverage Boundary**: `tests/*.test.ts` (29 Node unit tests) covers Edge sanitization, CORS, HKDF crypto, crisis detection, Tutor multi-turn normalization & session context resolution, `tutorScope` single-scope exclusivity, plain-text LaTeX math formatting, document extraction, client Zod schemas, and WCAG theme contrast; React Native UI components, hooks, LiveKit media, native Kotlin/Swift bridges, and Deno Edge HTTP entrypoints do not have automated integration tests.
- **Legacy Unused Table**: `public.wellbeing_checkins` (from initial migration `0002`) remains in the schema unused by the app, superseded by `public.wellbeing_logs`.

---

## 6. Environment & Setup

> **Security Rule**: Never commit `.env`, `supabase/.env`, keystores, or real API keys. Set only public `EXPO_PUBLIC_*` keys in `.env`.

### Required Environment Variable Names

**Mobile Client (`.env`, validated by `src/shared/config/env.ts` & `app.config.ts`)**:
- `EXPO_PUBLIC_SUPABASE_URL` — Supabase project HTTPS URL (`http://localhost:*` allowed only in `__DEV__`)
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable key (`sb_publishable_...`), preferred
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Legacy anon key fallback if publishable key omitted
- `EXPO_PUBLIC_APP_SCHEME` — Deep link scheme (default `studysync`)
- `EXPO_PUBLIC_EAS_PROJECT_ID` — Optional Expo EAS project UUID

**Backend / Edge Functions (`supabase/.env` / `supabase secrets set`, read by `supabase/functions/_shared/env.ts`, `cors.ts`, `supabase/config.toml`)**:
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `AI_PROVIDER_API_KEY` *(required)*, `AI_PROVIDER_BASE_URL` *(optional; defaults to Google OpenAI-compat URL)*, `AI_MODEL_NAME` *(optional; defaults to `gemini-3.5-flash-lite`)*
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- `WELLBEING_ENCRYPTION_KEY` *(required 32+ char secret)*, `WELLBEING_ENCRYPTION_KEY_PREVIOUS` *(optional key-rotation fallback)*
- `ALLOWED_ORIGIN` *(optional comma-separated CORS allowlist; defaults to localhost dev only)*
- `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` *(optional OAuth)*
- `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` *(optional OAuth)*

**Android Production Release Signing (`android/app/build.gradle`)**:
- `MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_KEY_PASSWORD`, `PRODUCTION_RELEASE`, `ANDROID_VERSION_CODE`, `ANDROID_VERSION_NAME`

### Local Development & Verification Commands
```bash
# 1. Install JS dependencies
npm install

# 2. Configure client & Edge Function env templates
cp .env.example .env
cp supabase/.env.example supabase/.env

# 3. Push Supabase migrations & deploy secrets/functions
supabase db push --remote
supabase secrets set --env-file supabase/.env
supabase functions deploy group-study-matchmake group-study-token group-study-vote study-ai-ingest study-ai-chat study-ai-quiz wellbeing-log wellbeing-report

# 4. Run static verification & unit tests (must pass before any commit/build)
npm run typecheck    # tsc --noEmit && tsc -p tsconfig.functions.json --noEmit
npm run lint         # eslint src tests supabase/functions
npm test             # node --test tests/*.test.ts

# 5. Start Expo / regenerate native projects / build Android APK
npm start
npx expo prebuild --clean   # Required after editing plugins/withFocusMode.js or native modules
./android/gradlew -p android assembleRelease --no-daemon
```

---

## 7. Coding Conventions & Guardrails

1. **Strict TypeScript & Imports**: `strict: true`, `noUncheckedIndexedAccess: true`, `@typescript-eslint/no-explicit-any: error`, `eqeqeq: always`, `prefer-const: error`. Always import via path aliases (`@shared/*`, `@features/*`, `@/*`) and feature public barrels (`src/features/<domain>/index.ts`). Backend Edge code must pass `tsc -p tsconfig.functions.json --noEmit` (with explicit `.ts` relative extensions).
2. **State Management & Caching**:
   - Server state lives in TanStack Query (`queryClient` in `src/shared/api/queryClient.ts`), keyed strictly through `src/shared/api/queryKeys.ts`. Mutations update optimistically where appropriate with snapshot rollback in `onError`.
   - Auth/theme/standalone-thread UI preferences live in React Context or per-user `AsyncStorage` keys; auth tokens live exclusively in `secureStorage`.
3. **Styling & Design System**:
   - **Never** hardcode hex colors inside components or screens — derive styles with `useThemeStyles(createStyles)` or `useTheme()` from `src/shared/ui/theme.ts`.
   - Use exported layout tokens (`spacing`, `radii`, `hairline`, `typography`, `tabularNums` for timers/scores/counts), `Screen` for scroll/SafeArea/keyboard handling, `Button`/`Input`/`PressableScale`/`SkeletonBox` for interactive states, and minimum 44px effective touch targets (`hitSlop` on compact pills).
   - No external icon-font libraries (`@expo/vector-icons` is intentionally absent); use `View`-based geometric glyphs matching `AppNavigator.tsx`.
4. **Zero-PII & Security Rules**:
   - Peer-visible UI (Group Study rooms, profiles list) may render **only** `id` (internal key only, never printed in UI), `display_name`, `study_niche`, and HTTPS-validated `avatar_url` queried via `public_profiles`.
   - Wrap client/LLM untrusted inputs via `sanitizePlainText` and `sanitizeForLlmPrompt` (`<USER_STUDY_DATA>` boundaries). Check `cleanQuestionText` / sanitized output is non-empty before DB/LLM submission.
   - Wrap feature errors with `redactErrorForUser` before displaying to users so SQLSTATE/RLS strings never surface in the UI.
   - New Edge Functions must authenticate `userClient.auth.getUser()`, rate-limit via `enforceRateLimit` (+ `refundRateLimit` on upstream failures), return via `jsonResponse` (`Cache-Control: no-store`), and lock new database tables behind RLS (`(select auth.uid())`) and least-privilege `REVOKE`/`GRANT` statements.
5. **Performance & Cleanup**:
   - Lazy-load heavy feature screens via `LazyScreen` wrappers in domain navigators, wrap screens in `FeatureErrorBoundary`, memoize row/tile components (`React.memo`), pause off-screen LiveKit video tracks, and clean up every Realtime channel, timer, and native listener on unmount.
