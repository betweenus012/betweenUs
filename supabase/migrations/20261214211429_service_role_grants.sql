-- =============================================================================
-- BETWEEN US — 0010 Service-role table access
--
-- Projects created recently no longer give API roles default privileges on new
-- tables, so in production service_role could not read or write the app's
-- tables (local stacks still grant them, which hid this). The Edge Functions
-- use the service role for two direct table operations: push-keys checks
-- membership (friendship_members) and accept-invite saves the new member's
-- language (profiles). This restores the standard service_role access.
-- service_role is server-only (Edge Functions); anon and authenticated are
-- unchanged and remain governed by the explicit grants and RLS policies.
-- =============================================================================

grant select, insert, update, delete on all tables in schema public to service_role;
