// The Flags skin's controls: the moving cloth where Skia is there to draw it,
// the simpler strip-cut cloth where it is not (the web build).
import React from "react";

import { BannerBlend } from "@/src/components/BannerBlend";
import { BannerButtons } from "@/src/components/BannerButtons";
import { FlagRig, flagRigAvailable } from "@/src/components/FlagRig";
import type { SidesLog } from "@/src/lib/blend";
import type { NostrilState } from "@/src/theme/theme";

export function Flags(props: {
  pull: boolean;
  disabled?: boolean;
  onLog: (state: NostrilState) => void;
  onLogBlend: (rightPct: number) => void;
  /** Each flag by itself. The web fallback has no such thing: there they stay linked. */
  free?: boolean;
  onLogSides: (log: SidesLog) => void;
}) {
  if (flagRigAvailable()) return <FlagRig {...props} />;
  return props.pull ? (
    <BannerBlend disabled={props.disabled} onLog={props.onLogBlend} />
  ) : (
    <BannerButtons disabled={false} onLog={props.onLog} />
  );
}
