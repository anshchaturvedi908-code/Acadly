-- Grant EXECUTE on CHECK constraint validator to service_role (and postgres)
-- because PostgreSQL evaluates table CHECK constraints under the invoking role.
GRANT USAGE ON SCHEMA private TO service_role;
GRANT EXECUTE ON FUNCTION private.is_valid_quiz_questions(jsonb) TO service_role;
