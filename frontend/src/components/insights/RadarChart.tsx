import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polygon, Text as SvgText } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { radarAxes, STATES, type StatLog } from "@/src/lib/insightsStats";
import { fonts, spacing, STATE_META } from "@/src/theme/theme";
import { EmptyNote, InsightCard, StateLegend } from "./Card";

const W = 300;
const H = 250;
const CX = 150;
const CY = 124;
const R = 80;

interface Series {
  color: string;
  values: number[]; // 0..1 of `max`
}

function Spider({
  labels,
  series,
  max,
  rings,
}: {
  labels: string[];
  series: Series[];
  max: number;
  rings: number[];
}) {
  const { colors } = useTheme();
  const n = labels.length;
  const angle = (i: number) => (-90 + (360 / n) * i) * (Math.PI / 180);
  const pt = (i: number, f: number) => ({
    x: CX + Math.cos(angle(i)) * R * f,
    y: CY + Math.sin(angle(i)) * R * f,
  });
  const poly = (f: number[]) =>
    f
      .map((v, i) => {
        const p = pt(i, Math.min(1, v / max));
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
      {rings.map((r) => (
        <Polygon
          key={r}
          points={poly(Array(n).fill(r * max))}
          fill="none"
          stroke={colors.divider}
          strokeWidth={1}
        />
      ))}
      {labels.map((_, i) => {
        const p = pt(i, 1);
        return <Line key={i} x1={CX} y1={CY} x2={p.x} y2={p.y} stroke={colors.divider} strokeWidth={1} />;
      })}
      {series.map((s, k) => (
        <Polygon
          key={k}
          points={poly(s.values)}
          fill={s.color}
          fillOpacity={0.22}
          stroke={s.color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      ))}
      {series.map((s, k) =>
        s.values.map((v, i) => {
          const p = pt(i, Math.min(1, v / max));
          return <Circle key={`${k}-${i}`} cx={p.x} cy={p.y} r={3} fill={s.color} />;
        }),
      )}
      <SvgText
        x={CX + 4}
        y={CY - R * rings[rings.length - 1] - 3}
        fontSize={9}
        fontFamily={fonts.regular}
        fill={colors.onSurfaceTertiary}
      >
        {`${Math.round(max * 100)}%`}
      </SvgText>
      {labels.map((label, i) => {
        const lx = CX + Math.cos(angle(i)) * (R + 24);
        const ly = CY + Math.sin(angle(i)) * (R + 20) + 4;
        return (
          <SvgText
            key={label}
            x={lx}
            y={ly}
            fontSize={12}
            fontFamily={fonts.medium}
            fill={colors.onSurface}
            textAnchor="middle"
          >
            {label}
          </SvgText>
        );
      })}
    </Svg>
  );
}

export function RadarChart({ logs, showScores }: { logs: StatLog[]; showScores: boolean }) {
  const { colors } = useTheme();
  const data = radarAxes(logs);
  const rings = [0.25, 0.5, 0.75, 1];
  const maxShare = Math.max(data.share.left, data.share.both, data.share.right);
  const max = Math.min(1, Math.max(0.4, Math.ceil(maxShare * 10) / 10));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const labels = [
    `Both ${pct(data.share.both)}`,
    `Right ${pct(data.share.right)}`,
    `Left ${pct(data.share.left)}`,
  ];
  const shareValues = [data.share.both, data.share.right, data.share.left];

  return (
    <>
      <InsightCard
        testID="insights-radar"
        title="Balance of sides"
        caption="How your logs split between Left, Both and Right. The further a corner stretches, the more often that side was open."
      >
        {data.total === 0 ? (
          <EmptyNote text="Nothing logged in this period yet." />
        ) : (
          <Spider
            labels={labels}
            series={[{ color: colors.brand, values: shareValues }]}
            max={max}
            rings={rings}
          />
        )}
      </InsightCard>

      {showScores && (
        <InsightCard
          testID="insights-radar-scores"
          title="How each side feels"
          caption="Average mood, energy and focus (1 to 10) for the logs where each side was open."
        >
          {data.scores == null ? (
            <EmptyNote text="No scores recorded yet. Add context to your logs." />
          ) : (
            <>
              <Spider
                labels={["Mood", "Energy", "Focus"]}
                series={STATES.flatMap((s) => {
                  const sc = data.scores?.[s];
                  return sc
                    ? [{ color: colors[STATE_META[s].colorKey], values: [sc.mood, sc.energy, sc.focus] }]
                    : [];
                })}
                max={1}
                rings={rings}
              />
              <View style={styles.legend}>
                <StateLegend />
              </View>
            </>
          )}
        </InsightCard>
      )}
    </>
  );
}

const styles = StyleSheet.create({ legend: { marginTop: spacing.xs } });
