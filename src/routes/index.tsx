import { createFileRoute } from "@tanstack/react-router";
import { ChronoGame } from "@/components/chrono-game";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CHRONO-TETHER — One Button. Infinite Momentum." },
      { name: "description", content: "Play CHRONO-TETHER, a one-button neon action platformer with charged jumps, orbital slingshots, rhythm-synced flow, recorded ghost races, 50 levels, and an AI hazard workshop." },
      { property: "og:title", content: "CHRONO-TETHER — Enter the Foundry" },
      { property: "og:description", content: "Bend time, chain slingshots, and chase the perfect supernova. One button. Infinite momentum." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
function Index() {
  return <ChronoGame />;
}
