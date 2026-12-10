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

## Game architecture
- Keep the game simulation, input timing, procedural audio, and Canvas renderer in separate browser-safe modules under `src/game`; React owns the shell and HUD, not the 60 Hz physics loop.
- Use Matter.js for collisions and tether constraints; generate the world deterministically so runs and simulated ghosts share a consistent course.
- Read Canvas palette values from semantic CSS tokens; the renderer and interface must share the same visual system.
- Store high scores, cosmetic unlocks, and achievements locally as explicitly requested; never access browser storage before hydration.

- Keep AI hazard design in the same-origin, bounded-input streaming workshop endpoint; playable designs must validate against a bounded preset schema, never execute generated code. Custom courses belong only to the separate endless design mode and do not share competitive ghosts.
- Place one custom trap per section after the clear opening and give every custom trap a nonlethal half-cycle of at least four beats; this keeps player-designed runs navigable.
- Base trap rendering and motion on simulation frames, and record a frame-zero ghost position; real runs then share the same course timing independent of pauses and rendering rate.
- Advanced hazards replace base hazard packs and use at most two widely spaced slots per section; progression adds variety without compounding unavoidable collisions.
