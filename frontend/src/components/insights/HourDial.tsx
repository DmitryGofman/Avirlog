import React from "react";
import Svg, { Path, Text as SvgText } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { hourlyShares, STATES, type State, type StatLog } from "@/src/lib/insightsStats";
import { fonts, STATE_META } from "@/src/theme/theme";
import { EmptyNote, InsightCard, StateLegend } from "./Card";

const S = 280;
const C = S / 2;
const R_OUT = 100;
const R_IN = 62;
const GAP = 1.2; // degrees between segments

function segment(h: number): string {
  const a0 = ((h * 15 + GAP / 2 - 90) * Math.PI) / 180;
  const a1 = (((h + 1) * 15 - GAP / 2 - 90) * Math.PI) / 180;
  const p = (r: number, a: number) => `${(C + Math.cos(a) * r).toFixed(2)} ${(C + Math.sin(a) * r).toFixed(2)}`;
  return `M ${p(R_OUT, a0)} A ${R_OUT} ${R_OUT} 0 0 1 ${p(R_OUT, a1)} L ${p(R_IN, a1)} A ${R_IN} ${R_IN} 0 0 0 ${p(R_IN, a0)} Z`;
}

export function HourDial({ logs }: { logs: StatLog[] }) {
  const { colors } = useTheme();
  const hours = hourlyShares(logs);
  const totals = hours.map((c) => c.left + c.right + c.both);
  const maxTotal = Math.max(...totals);

  return (
    <InsightCard
      testID="insights-hour-dial"
      title="Your day on a clock"
      caption="Each slice is one hour of the day, midnight at the top. Its colour is the side most often open then; a stronger colour means more logs."
    >
      {maxTotal === 0 ? (
        <EmptyNote text="Nothing logged in this period yet." />
      ) : (
        <>
          <Svg width="100%" height={260} viewBox={`0 0 ${S} ${S}`}>
            {hours.map((c, h) => {
              if (totals[h] === 0) {
                return <Path key={h} d={segment(h)} fill={colors.divider} />;
              }
              let best: State = STATES[0];
              for (const s of STATES) if (c[s] > c[best]) best = s;
              return (
                <Path
                  key={h}
                  d={segment(h)}
                  fill={colors[STATE_META[best].colorKey]}
                  fillOpacity={0.25 + 0.75 * (totals[h] / maxTotal)}
                />
              );
            })}
            {[0, 6, 12, 18].map((h) => {
              const a = ((h * 15 - 90) * Math.PI) / 180;
              return (
                <SvgText
                  key={h}
                  x={C + Math.cos(a) * (R_OUT + 20)}
                  y={C + Math.sin(a) * (R_OUT + 20) + 4}
                  fontSize={12}
                  fontFamily={fonts.medium}
                  fill={colors.onSurfaceTertiary}
                  textAnchor="middle"
                >
                  {h}
                </SvgText>
              );
            })}
            <SvgText
              x={C}
              y={C + 2}
              fontSize={22}
              fontFamily={fonts.bold}
              fill={colors.onSurface}
              textAnchor="middle"
            >
              {logs.length}
            </SvgText>
            <SvgText
              x={C}
              y={C + 20}
              fontSize={11}
              fontFamily={fonts.regular}
              fill={colors.onSurfaceTertiary}
              textAnchor="middle"
            >
              logs
            </SvgText>
          </Svg>
          <StateLegend />
        </>
      )}
    </InsightCard>
  );
}
