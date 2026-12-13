<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application rules
- Use one shared BrandLogo component for the app header and sign-in page, with install icons derived from the same uploaded image, so brand presentation stays consistent.
- Keep installability manifest-only with static icons and iOS head tags; do not add a service worker because authenticated data must remain uncached.
- Use reusable disclosure sections for secondary options and keep all existing form state and submit logic intact, so presentation changes do not remove functionality.
- Use the tested visible-item splitter for compact lists, keeping all remaining items reachable through a disclosure instead of removing them.
- Keep profile connection lists in a reusable browser component using existing RLS-protected reads, so profile navigation never bypasses visibility rules.
- Keep route pages in TanStack file routes and reusable match logic in browser-safe modules, so scoring and statistics share one tested implementation.
- Enforce match visibility and ownership in PostgreSQL, including child rows and private photo access, so direct API requests cannot bypass UI permissions.
- Keep invite credentials out of general match projections and validate claiming through a narrowly scoped database function.
- Generate story images in the browser at a stable portrait resolution, avoiding server-native canvas dependencies.
- Store ephemeral stories as private image references with database-enforced 24-hour expiry; signed URLs stay short-lived to bound post-expiry access.
- Keep story media limits and reshare eligibility in src/lib/social.ts; reshares go only through the reshare_story database function and reuse the original file, so mentions and ownership cannot be forged from the client.
- Keep private chat messages tied to two-player challenges; enforce participants, blocks, response transitions and scheduling through RLS and scoped database functions.
- Keep Strava workouts separate from scored matches until the player supplies real opponents and results; link them atomically and at most once.
- Include participant match IDs in the following feed and notify registered players through a database trigger; sharing reuses the original match without copying scores or changing creator ownership.
- Pin the open DM chat to window.visualViewport and hide the bottom nav while a text field is focused on touch devices, so the mobile keyboard keeps header, latest messages and composer on screen.
- Render the public landing at / for everyone, signed-in visitors included (their CTAs lead to /feed), so the landing stays server-rendered for crawlers and the app home lives at /feed.
- Keep the waitlist insert-only from the browser (column-level INSERT grant, no SELECT) and validate entries with the shared zod schema, so sign-ups can never be read from the web.
- Load the voice coach SDK with a dynamic import inside the click handler, because it is browser-only and must not run during SSR.
- Keep voice coach rules (demo vs full mode, demo time limit, agent context) in src/lib/voice-coach.ts and the session logic in the shared useVoiceCoach hook, so the landing demo and the signed-in coach never diverge.
- Keep roles in user_roles and check them with has_role; admin-only data comes from SECURITY DEFINER functions that verify the caller's role, so the client check only decides what to show.
- Compute player level in PostgreSQL when a rival confirms a match (rating_delta, mirrored in src/lib/rating.ts for previews) and guard rating columns with a trigger, so clients can never write their own level.
- Keep the initial-level questionnaire (questions, weights, eligibility) in src/lib/level-quiz.ts and render it with the shared LevelQuiz component, so the feed prompt and the profile compute the same starting level.
- Flag fictional players with profiles.is_demo and exclude them from admin metrics, so demo content never inflates real numbers.
- Keep token balances, bets and tournament match results writable only through SECURITY DEFINER functions (place_bet, certify_tournament_match, cancel_tournament_match, create_tournament_match), with the payout maths mirrored in src/lib/betting.ts for previews, so clients can never mint tokens or forge a result.
