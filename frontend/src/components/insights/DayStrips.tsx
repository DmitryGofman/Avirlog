import React from "react";
import Svg, { Rect, Text as SvgText } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { dailyTimeline, STATES, type StatLog } from "@/src/lib/insightsStats";
import { fonts, STATE_META } from "@/src/theme/theme";
import { EmptyNote, InsightCard, StateLegend } from "./Card";

const W = 320;
const LABEL_W = 56;
const ROW = 20;
const BAR_H = 12;
const DAYS = 14;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function label(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d}`;
}

export function DayStrips({ logs, endDate }: { logs: StatLog[]; endDate?: string }) {
  const { colors } = useTheme();
  const rows = dailyTimeline(logs, DAYS, endDate);
  const any = rows.some((r) => r.total > 0);
  const barW = W - LABEL_W;

  return (
    <InsightCard
      testID="insights-day-strips"
      title="Day by day"
      caption="The last 14 days, newest at the bottom. Each strip shows the share of Left, Both and Right that day."
    >
      {!any ? (
        <EmptyNote text="Nothing logged in the last 14 days." />
      ) : (
        <>
          <Svg width="100%" height={rows.length * ROW + 2} viewBox={`0 0 ${W} ${rows.length * ROW + 2}`}>
            {rows.map((r, i) => {
              const y = i * ROW + 2;
              let x = LABEL_W;
              return (
                <React.Fragment key={r.date}>
                  <SvgText
                    x={0}
                    y={y + BAR_H - 1}
                    fontSize={11}
                    fontFamily={fonts.medium}
                    fill={colors.onSurfaceTertiary}
                  >
                    {label(r.date)}
                  </SvgText>
                  <Rect x={LABEL_W} y={y} width={barW} height={BAR_H} rx={3} fill={colors.divider} />
                  {r.total > 0 &&
                    STATES.map((s) => {
                      const w = r.share[s] * barW;
                      if (w <= 0) return null;
                      const rect = (
                        <Rect
                          key={s}
                          x={x}
                          y={y}
                          width={w}
                          height={BAR_H}
                          fill={colors[STATE_META[s].colorKey]}
                        />
                      );
                      x += w;
                      return rect;
                    })}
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
