# Community Q&A

The dashboard Questions tab is available to signed-in members, including members with payment pending. The public feed and discussion use `qa_feed`, `qa_detail`, and `qa_answers_list`. The Support view uses separate ticket RPCs and never enters the public search index. Organizers manage questions, reports, categories, and private tickets in Admin → Community Q&A.

## Deploy

Apply the `20270103000000` through `20270103003000` migrations in order. Deploy `supabase/functions/qa-media` with JWT verification enabled. Deploy the Vite frontend after the database and function. The `qa-media` storage bucket is private. The Edge Function requires the normal Supabase URL, service role key, and anon key environment variables.

## Limits and protection

Questions are limited to 10 per day and one per 30 seconds per member. Answers are limited to 30 per day and one per 10 seconds. Replies are limited to eight per answer. Private support tickets are limited to five per day. Images are converted to WebP in the browser, then checked again server side at 2 MB and 32–2400 pixels per side. Twelve uploads per day and six unattached images per account are allowed. All writes run through authenticated server functions; direct table access is revoked and RLS is enabled. Public content is rendered as text with a small safe Markdown subset. Email addresses, long number strings, and common secret or payment labels are rejected in public posts. Members should still review their own posts before publishing because automated detection cannot catch every sensitive detail.

Question listings are cached for one minute and use keyset pagination. Answers load only when a discussion opens. The notification bell refreshes every two minutes. No Q&A Realtime broadcast is used. Uploads abandoned before a question is saved remain private and unattached; the next upload removes that account's abandoned images after 24 hours. An account that reaches the unattached limit must wait for that cleanup window before uploading again.

## Verification

`npm test` covers unauthorized editing, organizer-only actions, duplicate votes, answer acceptance, private ticket isolation, and status/count integrity using isolated PostgreSQL. `npm run build` verifies the frontend bundle. A live smoke check should confirm that `qa-media` is active, eight default categories exist, and authenticated users can open Questions. Full browser testing with multiple signed-in accounts and real image uploads remains a release check when those sessions are available.
