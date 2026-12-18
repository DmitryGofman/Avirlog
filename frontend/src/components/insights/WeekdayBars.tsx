import React from "react";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { STATES, weekdayShares, type StatLog } from "@/src/lib/insightsStats";
import { fonts, STATE_META } from "@/src/theme/theme";
import { EmptyNote, InsightCard, StateLegend } from "./Card";

const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const W = 320;
const H = 170;
const BASE = 142; // baseline y
const TOP = 22; // tallest bar top
const SLOT = W / 7;
const BAR = 28;

export function WeekdayBars({ logs }: { logs: StatLog[] }) {
  const { colors } = useTheme();
  const days = weekdayShares(logs);
  const totals = days.map((d) => d.left + d.right + d.both);
  const maxTotal = Math.max(...totals);

  return (
    <InsightCard
      testID="insights-weekday-bars"
      title="Days of the week"
      caption="Number of logs on each weekday, split by which side was open."
    >
      {maxTotal === 0 ? (
        <EmptyNote text="Nothing logged in this period yet." />
      ) : (
        <>
          <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
            <Line x1={0} y1={BASE} x2={W} y2={BASE} stroke={colors.divider} strokeWidth={1} />
            {days.map((d, i) => {
              const x = i * SLOT + (SLOT - BAR) / 2;
              let y = BASE;
              const unit = (BASE - TOP) / maxTotal;
              return (
                <React.Fragment key={i}>
                  {STATES.map((s) => {
                    const h = d[s] * unit;
                    if (h <= 0) return null;
                    y -= h;
                    return (
                      <Rect
                        key={s}
                        x={x}
                        y={y}
                        width={BAR}
                        height={h}
                        rx={2}
                        fill={colors[STATE_META[s].colorKey]}
                      />
                    );
                  })}
                  {totals[i] > 0 && (
                    <SvgText
                      x={i * SLOT + SLOT / 2}
                      y={y - 5}
                      fontSize={11}
                      fontFamily={fonts.bold}
                      fill={colors.onSurface}
                      textAnchor="middle"
                    >
                      {totals[i]}
                    </SvgText>
                  )}
                  <SvgText
                    x={i * SLOT + SLOT / 2}
                    y={BASE + 18}
                    fontSize={11}
                    fontFamily={fonts.medium}
                    fill={colors.onSurfaceTertiary}
                    textAnchor="middle"
                  >
                    {NAMES[i]}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
          <StateLegend />
        </>
      )}
    </InsightCard>
  );
}
