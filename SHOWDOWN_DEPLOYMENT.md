# Showdown deployment and checks

Showdown uses the existing Supabase Auth, registration payment records, member profiles, and team requests. The client receives only a limited `showdown_snapshot` response. Admin functions independently check membership and the `member_admins` table.

## Production components

- Database migrations: `supabase/migrations/20270101035424_showdown_full_system.sql`, `supabase/migrations/20270101042600_showdown_pending_team_rename.sql`, and `supabase/migrations/20270101043000_showdown_roster_serialization.sql`
- Image upload function: `supabase/functions/showdown-media/index.ts`
- Site: `src/components/ShowdownPage.jsx` and `src/components/DashboardPage.jsx`
- No new frontend secret. The existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are sufficient. Supabase supplies the Edge Function's URL, anon key, and service role key on the server.

The migration adds drafts, verified media records, reports, admin audit history, and publication state. It removes client table access to vote records, games, team records, and the schedule. The public site uses dedicated server functions. The legacy game submission function and direct game banner upload policies are revoked. No existing game or vote row is altered. The migration was applied to production after an isolated PostgreSQL test run. The upload function was deployed with JWT verification enabled.

## Operational flow

1. Admins enter a reason and open submissions with the Showdown controls. A future closing time can be set or changed until voting begins.
2. Confirmed members can save drafts and submit a team or solo entry. A cover (1200 × 675 WebP) and one to four screenshots are required. The browser converts images and strips metadata; the server checks the WebP structure, dimensions, size, identity, and event window.
3. Admins close submissions and start voting immediately or at a scheduled time. Each eligible account gets one final vote, enforced by the database primary key and transaction. The server rejects own and team votes.
4. Admins close voting, review reports, and publish results with a recorded reason. Ordinary members see totals only after publication.

## Verification

Run `npm test`, `npm run build`, and `npm audit --omit=dev --audit-level=high`. The tests use PGlite, an isolated PostgreSQL runtime, so they do not create or modify production accounts or entries. They cover registration eligibility, forged identifiers, verified image records, drafts, team ownership, vote restrictions and replay, publication, direct table denial, and upload header validation.

The automated checks do not exercise a complete authenticated browser upload against production. A manual end-to-end check with consenting test participants is still needed before opening submissions to everyone. In particular, verify upload, teammate refresh, admin moderation, and voting from real signed-in accounts. Do not use the event schedule until that check is complete.

External itch.io and GitHub games remain on their own origins; AXOLOTL does not host or execute game builds. Browser uploads are limited to passive WebP images. The upload header check rejects mismatched and extended formats, but is not a malware scanner or complete image decoder. Supabase and Vercel availability, client connectivity, and payment confirmation remain external dependencies.
