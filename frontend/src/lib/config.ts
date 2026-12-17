// Feature flags.
//
// ACCOUNTS_ENABLED gates email/Google sign-in and cloud sync. It is OFF for
// the first release: AvirLog ships fully functional as a local, on-device app
// (no backend required). Flip this to true once a production backend is
// deployed and EXPO_PUBLIC_BACKEND_URL points at it — sign-in then reappears
// in Settings and api() resumes talking to the server when authenticated.
export const ACCOUNTS_ENABLED = false;

// ---- Skins ----
export type SkinId = "horizon" | "classic" | "banners" | "instrument";

export interface SkinMeta {
  id: SkinId;
  name: string;
  description: string;
}

export const SKINS: SkinMeta[] = [
  {
    id: "horizon",
    name: "Horizon",
    description: "Moonlit lakes and sunlit peaks in a twilight journal.",
  },
  {
    id: "classic",
    name: "Classic",
    description: "Simple buttons in sage and clay.",
  },
  {
    id: "banners",
    name: "Living Banners",
    description: "A changing sky, real moon phases and flowing banners.",
  },
  {
    id: "instrument",
    name: "Instrument",
    description: "Monochrome controls, a live clock and precise readouts.",
  },
];

export const DEFAULT_SKIN: SkinId = "horizon";
