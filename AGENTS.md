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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Project rules

- Portal data (companies, business units, categories, reports, users, roles) is typed in `src/lib/portal-data.ts` and reached only through `usePortal()` in `src/components/portal-provider.tsx`, so the sample in-memory store can be swapped for backend data without touching pages.
- Report access rules live in pure functions in `src/lib/portal-data.ts` (`accessibleFor`, `inScope`) with tests in `src/test/`; the UI check is not security, the backend must enforce the same rules.
- Power BI visuals are never rebuilt in React: the report viewer route only hosts the embed container for the official `powerbi-client` SDK, and embed tokens are issued by a server function.
- Routing is TanStack Router (fixed by the stack), not React Router.
- Power BI embedding is "app owns data": a server function authenticates as a service principal and issues a per-report embed token only after checking the caller's portal permissions, because users are not assumed to hold Power BI licences; never embed with the user's own Power BI access token.
