# The Cartel Barber

A responsive React and Vite website for The Cartel Barber, using the supplied logo and customer haircut photos. The booking flow and barber dashboard connect to Supabase when configured. Without credentials, the website runs as a design preview and does not store or send booking requests.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add the Supabase project URL and public publishable key. For local-only overrides, prefer `.env.development.local`; it is ignored by Git and overrides `.env.local` in Vite development mode.
4. Run `npm run dev`.

## Supabase setup

1. Create a Supabase project and apply `202612050001_initial_schema.sql` first. Confirm that every active service has its approved `duration` in `public.services`, then review and apply `20261205120700_duration_aware_booking.sql`. The additive migration backfills appointment duration snapshots from each linked service; it stops if a duration is missing/invalid or existing pending/confirmed appointments overlap. It does not update service rows or delete appointments. Then apply `20261206123500_official_service_prices.sql` to set the 15 existing services to the official prices; it updates prices only, preserves service IDs and booking relationships, and fails without changing prices if any expected service name is missing. Apply `20261206124600_remove_price_list_image.sql` to replace the price-list image on existing services. Apply `20261206171400_restore_active_service_read.sql` to grant public clients permission to read active services; row-level security still limits results to active services. Apply `20261207150000_idempotent_booking_email_notifications.sql` before deploying the updated `book-appointment` function. It adds request idempotency and email notification status columns to the existing appointments table; it creates no new tables. Finally, apply `20261208100000_barber_admin_dashboard_access.sql` for the administrator dashboard. It permits the `completed` appointment status and grants the authenticated role the table privileges needed for admin appointment and service management; existing row-level security policies continue to limit those operations to allowlisted barber administrators. For the current development work, apply the booking prerequisites and this dashboard migration to the development project only; do not apply them to production until separately approved.
2. Create or invite the barber's user in Supabase Auth, then copy their user ID. As the project owner, run this in the Supabase SQL Editor, replacing the placeholder with that exact Auth user ID:

   ```sql
   insert into public.barber_admins (user_id)
   values ('<AUTH_USER_ID>'::uuid)
   on conflict (user_id) do nothing;
   ```

   Do not grant public or ordinary authenticated users insert access to `barber_admins`; the table has RLS enabled and no client write policy.

3. Configure different Turnstile keys for development and production. Vite development uses `VITE_TURNSTILE_SITE_KEY_DEV` (defaults to Cloudflare's official always-pass test site key, `1x00000000000000000000AA`); production builds use `VITE_TURNSTILE_SITE_KEY_PROD`. Set the production variable in your production build environment to your existing Cloudflare production site key. The previous `VITE_TURNSTILE_SITE_KEY` is still accepted as a production-only fallback so existing deployments keep working while you migrate; do not replace its value. These are public site keys; never put the secret key in a `VITE_` variable.
4. For local testing, use a separate development Supabase project so you do not change production Edge Function secrets or risk writing test bookings to production. Add the dev project's values to `.env.development.local`; this leaves any existing production values in `.env.local` untouched:

   ```dotenv
   VITE_SUPABASE_URL=https://your-dev-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-dev-project-publishable-key
   VITE_TURNSTILE_SITE_KEY_DEV=1x00000000000000000000AA
   ```

   On the development project only, set the Edge Function secrets:

   ```powershell
   $DEV_PROJECT_REF = "your-dev-project-ref"
   supabase secrets set --remote=$DEV_PROJECT_REF TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA TURNSTILE_EXPECTED_HOSTNAME=example.com TURNSTILE_ALLOW_TEST_KEYS=true
   supabase functions deploy book-appointment --remote=$DEV_PROJECT_REF --no-verify-jwt
   ```

   Cloudflare's official test secret always returns hostname `example.com` and omits the `action`; the function accepts that response only when `TURNSTILE_ALLOW_TEST_KEYS=true` and the expected hostname is exactly `example.com`. The site and secret test keys must be used together. Do not run these commands against your production project.
5. In production, keep your current Cloudflare production secret as `TURNSTILE_SECRET_KEY`, set `TURNSTILE_EXPECTED_HOSTNAME` to the real public hostname (without scheme, path, or port), and leave `TURNSTILE_ALLOW_TEST_KEYS` unset or set it to `false`. The function continues requiring Siteverify success, the `booking` action, and the matching hostname. Keep `SUPABASE_SERVICE_ROLE_KEY`, Turnstile secrets, and all notification credentials in Supabase Edge Function secrets, never in frontend variables.
6. Set Supabase Edge Function secrets for `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAME`, `RESEND_API_KEY`, `BARBER_EMAIL`, `EMAIL_FROM`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, and `BARBER_WHATSAPP`. Configure Resend with a verified sender domain and Twilio WhatsApp credentials before relying on notifications. Set test-only Turnstile variables only on the development project.
7. Deploy the production Edge Function with `supabase functions deploy book-appointment --no-verify-jwt`. It validates input and Turnstile, uses a server-only service role key, and calls the database booking RPC. A partial GiST exclusion constraint protects active appointments from overlapping, including simultaneous requests.
8. Set `VITE_TURNSTILE_SITE_KEY_PROD` in the production build environment to your existing production site key, then rebuild and deploy the frontend. Keep the existing production Siteverify secret in the production project's Supabase secrets; no production key needs to be replaced for local testing.

Admin appointments and service pricing are protected by Supabase Auth and row-level security. Public visitors can read active services and submit bookings only through the Edge Function. Database RPCs use the current active service duration for availability and booking; each appointment stores a duration snapshot so later service edits do not rewrite appointment history. Booking request IDs make a retried submission return its original appointment. Barber email notifications are claimed and recorded on the appointment row, and Resend receives an appointment-specific idempotency key to prevent duplicate sends. Failed email attempts are recorded in `appointments.barber_email_status` and `appointments.barber_email_error` and logged by the Edge Function; notification delivery remains best-effort and never rolls back a saved appointment. Appointment changes broadcast only the affected date to refresh open availability views, without exposing customer details.

The Services section groups services that share the same image, so each thumbnail appears once. Prices are listed by category at `/prices.html` and are loaded from active Supabase services; the booking form and service cards use those same prices. If Supabase cannot load the service list, the pages visibly report the issue and show the official seeded prices while disabling service-specific booking actions. The Vite build includes both the home page and the prices page.

## Salon details to confirm

The menu prices are set by `20261206123500_official_service_prices.sql`. Service durations are read from `public.services.duration`; they are not hardcoded in the frontend or updated by the duration-aware migration. The initial migration inserts seeded services only when their names do not already exist; it does not overwrite or deactivate existing services. The booking schedule is Tuesday–Sunday, 09:00–18:00, with hourly starts and no appointments that would finish after closing. The studio address, social account, and real customer reviews were not included in the project files, so the website avoids presenting invented locations, accounts, or testimonials as verified facts.
## Deploy to Netlify

1. Push this repository to GitHub/GitLab/Bitbucket (do **not** commit `node_modules`, `dist`, or any `.env*` files except `.env.example`).
2. In Netlify: **Add new site → Import an existing project** and connect the repo.
3. Build settings (already covered by `netlify.toml`):
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Node version: 20 (set in netlify.toml)
4. In **Site settings → Environment variables**, add these (Site / Deploy contexts → All):
   - `VITE_SUPABASE_URL` = your production Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` = your production anon/publishable key
   - `VITE_TURNSTILE_SITE_KEY_PROD` = your Cloudflare Turnstile production site key  
     (or `VITE_TURNSTILE_SITE_KEY` as fallback)
5. Trigger a deploy. The site is multi-page: `/` (home) and `/prices.html`.
6. After the first deploy, add your Netlify domain (and any custom domain) to the Cloudflare Turnstile widget’s Hostname Management list, otherwise the captcha will fail on the live site.
7. Supabase Edge Function `book-appointment` and all secrets (Resend, Twilio, Turnstile secret, service role, etc.) remain configured in the Supabase dashboard — they are not part of the Netlify deploy.

### Common Netlify issues fixed in this project

- Missing `@vitejs/plugin-react` in `vite.config.js` (JSX transform).
- Image filenames containing spaces (moved the three newest gallery photos to `public/assets/` with clean names).
- Minimal `.gitignore` that previously allowed `node_modules` and secrets to be committed.
- Added `netlify.toml` so build/publish settings are automatic.
