// Two finishes any colour theme can wear: true dark (a black page, dimmer
// skins) and glass (see-through cards). Pure colour maths, so the app, the
// widgets and the watch agree. Tested in tests/finish.test.ts.
import { contrast, darken, lighten } from "./customTheme.ts";
import type { SkyTint } from "./sky.ts";
import { inkOn, type Hue, type Look } from "./skins.ts";
import { customPalette, type NostrilState, type Palette } from "../theme/theme.ts";

const BLACK = "#000000";

/** The same hue, lifted until it reads on black. */
function lift(hex: string): string {
  let c = hex;
  for (let i = 0; i < 12 && contrast(c, BLACK) < 5; i++) c = lighten(c, 0.1);
  return c;
}

export function nightPalette(p: Palette): Palette {
  return {
    ...customPalette(BLACK, "#E6E8EC", "#17191F", "#9BA1AD", lift(p.stateLeft), lift(p.stateBoth), lift(p.stateRight), true),
    surfaceSecondary: "#0C0D11",
  };
}

const DIM = 0.3;
const sides = <T, U>(s: Record<NostrilState, T>, f: (v: T) => U): Record<NostrilState, U> => ({
  left: f(s.left),
  both: f(s.both),
  right: f(s.right),
});

/** Both skins with the lights down. */
export function nightLook(look: Look): Look {
  return {
    flags: sides(look.flags, (h): Hue => {
      const top = darken(h.top, DIM);
      const readable = contrast(h.ink, top) >= 3;
      return { top, hem: darken(h.hem, DIM), ink: readable ? h.ink : inkOn(top), edge: readable ? h.edge : inkOn(top) };
    }),
    split: sides(look.split, (c) => darken(c, DIM)),
  };
}

export function nightTint(t: SkyTint): SkyTint {
  return { ...t, dim: t.dim * 0.6 };
}

/** Cards become panes over the page's own glow (components/Glass.tsx). */
export function glassPalette(p: Palette, dark: boolean): Palette {
  return {
    ...p,
    surfaceSecondary: dark ? "#FFFFFF14" : "#FFFFFF80",
    surfaceTertiary: dark ? "#FFFFFF1C" : "#FFFFFF99",
    brandSecondary: dark ? "#FFFFFF1C" : "#FFFFFF99",
    brandTertiary: dark ? "#FFFFFF1C" : "#FFFFFF99",
    border: dark ? "#FFFFFF33" : p.onSurface + "24",
  };
}
