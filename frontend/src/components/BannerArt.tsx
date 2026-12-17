import React from "react";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text as Label,
} from "react-native-svg";
import { journalTitle, NostrilState } from "@/src/theme/theme";

const silk = {
  left: ["#13204D", "#365B9E", "#253E7B", "#577AC0", "#293E76", "#17254F"],
  right: ["#531C28", "#AC4531", "#8B2F2B", "#C35A38", "#912F27", "#591D24"],
  both: ["#322340", "#65517D", "#49365C", "#80648A", "#594164", "#332440"],
};
const gold = "#FFDB97";
const ivory = "#FFF5D8";
const threads = Array.from(
  { length: 85 },
  (_, i) => `M5 ${18 + i * 4}h136`,
).join("");
const waves = Array.from(
  { length: 13 },
  (_, i) => `M14 ${272 + i * 6} q18 -18 39 -3 t40 0 t39 -3`,
).join("");

function Emblem({ left }: { left: boolean }) {
  return (
    <G>
      <Circle
        cx={73}
        cy={98}
        r={58}
        fill={left ? "url(#leftGlow)" : "url(#rightGlow)"}
      />
      <Circle
        cx={73}
        cy={98}
        r={47}
        fill="none"
        stroke={gold}
        strokeWidth={0.7}
        opacity={0.65}
      />
      <Circle
        cx={73}
        cy={98}
        r={42}
        fill="none"
        stroke={ivory}
        strokeDasharray="1 4"
        opacity={0.7}
      />
      {left ? (
        <G fill={ivory}>
          <Path d="M82 68A31 31 0 1 0 102 111A26 26 0 0 1 82 68Z" />
          <Path d="M90 76L92 86L99 88L92 90L90 100L88 90L81 88L88 86Z M68 61l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" />
        </G>
      ) : (
        <G fill={ivory}>
          {Array.from({ length: 24 }, (_, i) => (
            <Path
              key={i}
              transform={`rotate(${15 * i} 73 98)`}
              d={i % 2 ? "M73 65l1.5 8h-3Z" : "M73 58l2 15h-4Z"}
            />
          ))}
          <Circle cx={73} cy={98} r={21} />
          <Circle cx={73} cy={98} r={23} stroke={gold} fill="none" />
        </G>
      )}
    </G>
  );
}

function BannerArt({ side }: { side: NostrilState }) {
  const both = side === "both",
    left = side === "left";
  const width = both ? 60 : 146,
    x = width / 2;
  const accent = left ? "#B7DAFF" : gold;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${width} 404`}
      preserveAspectRatio="xMidYMin meet"
    >
      <Defs>
        <LinearGradient id={side + "Silk"} x1="0%" x2="100%" y1="0%" y2="0%">
          {silk[side].map((color, i) => (
            <Stop key={i} offset={i / 5} stopColor={color} />
          ))}
        </LinearGradient>
        <LinearGradient id={side + "Shade"} x1="0%" x2="0%" y1="0%" y2="100%">
          <Stop offset={0} stopColor="#110C24" stopOpacity={0.54} />
          <Stop offset={0.2} stopColor="#180C24" stopOpacity={0} />
          <Stop offset={1} stopColor="#110920" stopOpacity={0.66} />
        </LinearGradient>
        <RadialGradient id={side + "Glow"} cx="50%" cy="50%" r="50%">
          <Stop offset={0} stopColor={accent} stopOpacity={0.65} />
          <Stop offset={1} stopColor={accent} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {[x - (both ? 14 : 47), x, x + (both ? 14 : 47)].map((cx) => (
        <G key={cx}>
          <Path d={`M${cx} 1v18`} stroke={silk[side][1]} strokeWidth={9} />
          <Path d={`M${cx - 3} 1v16m6 0V1`} stroke={gold} strokeWidth={0.8} />
        </G>
      ))}
      <Path
        d={`M4 12H${width - 4}V360L${x} 396L4 360Z`}
        fill={`url(#${side}Silk)`}
        stroke={gold}
        strokeWidth={1.4}
      />
      <Path
        d={`M4 12H${width - 4}V360L${x} 396L4 360Z`}
        fill={`url(#${side}Shade)`}
      />
      {!both && (
        <Path d={threads} stroke={ivory} strokeWidth={0.5} opacity={0.105} />
      )}
      <Path
        d={`M9 18H${width - 9}V356L${x} 386L9 356Z`}
        stroke={gold}
        fill="none"
        strokeWidth={0.8}
      />
      <Path
        d={`M13 22H${width - 13}V353L${x} 378L13 353Z`}
        stroke={gold}
        fill="none"
        opacity={0.68}
        strokeDasharray="2 3"
        strokeWidth={0.8}
      />
      {both ? (
        <G>
          <Circle cx={30} cy={98} r={15} fill="#261F3A" stroke={gold} />
          <Path d="M30 83A15 15 0 0 0 30 113Z" fill={ivory} />
          <Path d="M30 41v32m0 50v36m0 74v118" stroke={gold} opacity={0.6} />
          <Label
            x={30}
            y={194}
            textAnchor="middle"
            fontSize={16}
            fill={ivory}
            fontFamily={journalTitle.fontFamily}
          >
            Both
          </Label>
          {[56, 141, 254, 292, 330].map((y) => (
            <Path
              key={y}
              d={`M30 ${y - 9}l5 9-5 9-5-9Z`}
              stroke={gold}
              fill="#594164"
            />
          ))}
        </G>
      ) : (
        <G>
          <Emblem left={left} />
          <Path
            d="M15 44L34 24M112 24l19 20M28 159h35l10-5 10 5h35M28 235h35l10 5 10-5h35"
            stroke={gold}
            strokeWidth={0.9}
            fill="none"
          />
          <Label
            x={73}
            y={196}
            fontFamily={journalTitle.fontFamily}
            fontSize={32}
            textAnchor="middle"
            fill={ivory}
          >
            {left ? "Left" : "Right"}
          </Label>
          <Label
            x={73}
            y={219}
            fontSize={12}
            letterSpacing={2.6}
            textAnchor="middle"
            fill={gold}
          >
            {left ? "IDA" : "PINGALA"}
          </Label>
          <G stroke={accent} strokeWidth={1.1} fill="none" opacity={0.84}>
            {left ? (
              <Path d={waves} />
            ) : (
              <G>
                {[0, 1, 2, 3, 4].map((i) => (
                  <Path
                    key={i}
                    transform={`translate(0 ${i * 6})`}
                    d="M14 309L39 272L52 286L79 250L111 298L124 280L132 294M14 320L38 298L66 320L92 293L132 325"
                  />
                ))}
              </G>
            )}
          </G>
        </G>
      )}
      <Path d={`M${x} 348l6 9-6 9-6-9Z`} fill={gold} />
    </Svg>
  );
}
export function LeftBannerArt() {
  return <BannerArt side="left" />;
}
export function RightBannerArt() {
  return <BannerArt side="right" />;
}
export function BothBannerArt() {
  return <BannerArt side="both" />;
}
