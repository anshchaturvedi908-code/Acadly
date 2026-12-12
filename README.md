# StudySync Mobile Application

React Native (Expo + TypeScript) + Supabase + TanStack Query.

## Project Structure

```text
src/
├── App.tsx
├── navigation/
│   ├── AppNavigator.tsx
│   ├── AuthNavigator.tsx
│   ├── RootNavigator.tsx
│   └── types.ts
├── features/
│   ├── auth/
│   │   ├── api/            # Supabase Auth (Email + OAuth PKCE) & Profile queries
│   │   ├── components/     # OAuthButtons
│   │   ├── context/        # AuthProvider (exposes opaque userId only)
│   │   ├── hooks/          # React Query profile hooks + optimistic updates
│   │   └── screens/        # SignInScreen, SignUpScreen, ProfileSetupScreen
│   ├── groupStudy/         # Group study rooms & peer public_profiles domain
│   ├── studyAI/            # AI tutoring domain
│   └── wellbeing/          # Private wellbeing check-ins domain
└── shared/
    ├── api/                # Supabase client, database types, QueryClient, queryKeys
    ├── config/             # Validated EXPO_PUBLIC_* client env
    ├── security/           # Chunked SecureStore adapter, Zod schemas, error redaction
    └── ui/                 # Reusable UI primitives
supabase/
├── config.toml
├── .env.example            # Server-only secrets template
├── functions/
│   ├── _shared/            # Edge Function env loader, CORS, JWT-scoped client
│   └── study-ai-chat/      # Example authenticated AI proxy Edge Function
└── migrations/
    ├── 202612110001_profiles_and_security.sql
    └── 202612110002_core_feature_tables.sql
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure client environment variables (never put service role or AI secrets here):
   ```bash
   cp .env.example .env
   ```

3. Configure server-only Supabase Edge Function secrets:
   ```bash
   cp supabase/.env.example supabase/.env
   ```

4. Push database migrations & deploy Edge Function secrets:
   ```bash
   supabase db push
   supabase secrets set --env-file supabase/.env
   supabase functions deploy study-ai-chat
   ```

5. Add `studysync://auth/callback` to **Authentication -> URL Configuration -> Redirect URLs** in your Supabase project dashboard for OAuth.

6. Run typechecking and start the app:
   ```bash
   npm run typecheck
   npm start
   ```
# syncspace
# syncspace
