# Authentication setup

The client only uses the Supabase **publishable** key. The production values are in `.env.production`; `.env.local` can override them for local development and is ignored by Git. Never put a `service_role` key in this project.

Before deploying, configure these server-side settings in the Supabase dashboard:

1. In **Authentication → URL Configuration**, set the Site URL to `https://www.axolotl.co.in/`. Allow `https://www.axolotl.co.in/**` and `http://localhost:5173/**` as redirect URLs.
2. In **Authentication → Providers → Email**, keep email confirmation enabled and configure a production SMTP provider. Set Supabase's password-strength policy to match or exceed the UI's 12-character requirement.
3. Enable CAPTCHA protection for sign-up, sign-in, and password recovery in the Auth security settings before launch.
4. Configure Google sign-in with credentials stored in Google Cloud and Supabase. Add `https://www.axolotl.co.in` and `http://localhost:5173` as authorized JavaScript origins in Google Cloud.

Google must allow this Supabase callback URL:

`https://fpdbwplgjoydoakwpsqb.supabase.co/auth/v1/callback`

The app sends users back to `#projects` after email confirmation or OAuth. The redirect origin must be included in Supabase's redirect allow-list. No profile metadata is used as an authorization signal; any future app data must live in RLS-protected tables with ownership policies.
