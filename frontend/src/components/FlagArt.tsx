// One flag as a still SVG: the picture used in previews, and on the web, where
// the moving cloth (FlagRig) has no Skia to run on.
import React, { useMemo, useRef } from "react";
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Stop, Text } from "react-native-svg";

import { flagArt } from "@/src/lib/flagArt";
import type { ClothKind, Hue } from "@/src/lib/skins";
import type { NostrilState } from "@/src/theme/theme";

let seq = 0;

export function FlagArt({ side, cloth, hue, words = true }: { side: NostrilState; cloth: ClothKind; hue: Hue; words?: boolean }) {
  const id = useRef(`flag${seq++}`).current;
  const art = useMemo(() => flagArt(side, cloth, hue), [side, cloth, hue]);
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${art.width} ${art.height}`} preserveAspectRatio="xMidYMin meet">
      <Defs>
        <LinearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={hue.top} />
          <Stop offset="1" stopColor={hue.hem} />
        </LinearGradient>
        <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          {[0, 0.25, 0.5, 0.75, 1].map((o, i) => (
            <Stop key={o} offset={o} stopColor="#FFFFFF" stopOpacity={i % 2} />
          ))}
        </LinearGradient>
        <ClipPath id={`${id}o`}>
          <Path d={art.outline} />
        </ClipPath>
      </Defs>
      {art.paths.map((p, i) => {
        const path = (
          <Path
            key={i}
            d={p.d}
            fill={p.fill === "cloth" ? `url(#${id}c)` : p.fill === "sheen" ? `url(#${id}s)` : (p.fill ?? "none")}
            stroke={p.stroke}
            strokeWidth={p.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={p.dash}
            opacity={p.opacity}
          />
        );
        return p.clip ? (
          <G key={i} clipPath={`url(#${id}o)`}>
            {path}
          </G>
        ) : (
          path
        );
      })}
      {words &&
        art.texts.map((t) => (
          <Text
            key={t.text}
            x={art.width / 2}
            y={t.y}
            textAnchor="middle"
            fontFamily={t.bold ? "Geist-SemiBold" : "Geist-Medium"}
            fontSize={t.size}
            fill={t.color}
          >
            {t.text}
          </Text>
        ))}
    </Svg>
  );
}
