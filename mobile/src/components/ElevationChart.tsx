import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';
import { usePalette } from '../storage/store';
import type { Units } from '../pacing/units';
import { kmToUnit } from '../pacing/units';

/** Native SVG text uses the system font by default; web needs an explicit sans-serif. */
const CHART_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Roboto, sans-serif' : undefined;

/**
 * Elevation profile. `points` are [courseKm, elevationM]; the x-axis is labelled in plan
 * units over `planKm` (the course is stretched onto the plan distance).
 */
export function ElevationChart({ points, planKm, units, height = 120, markerKm }: { points: [number, number][]; planKm: number; units: Units; height?: number; markerKm?: number }) {
  const p = usePalette();
  const [width, setWidth] = useState(0);
  const courseKm = points[points.length - 1][0] || 1;
  const ys = points.map((q) => q[1]);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (hi - lo < 20) {
    const mid = (hi + lo) / 2;
    lo = mid - 10;
    hi = mid + 10;
  }
  const pad = { l: 40, r: 6, t: 8, b: 20 };
  const X = (km: number) => pad.l + (km / courseKm) * (width - pad.l - pad.r);
  const Y = (e: number) => pad.t + (1 - (e - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const step = Math.max(1, Math.floor(points.length / 300));
  const thin = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const line = thin.map(([d, e], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)},${Y(e).toFixed(1)}`).join('');
  const area = `${line}L${X(courseKm).toFixed(1)},${height - pad.b}L${X(0).toFixed(1)},${height - pad.b}Z`;
  const planU = kmToUnit(planKm, units);
  const ticks = [0, 0.5, 1];
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Elevation profile from ${Math.round(points[0][1])} to ${Math.round(points[points.length - 1][1])} metres, lowest ${Math.round(Math.min(...ys))}, highest ${Math.round(Math.max(...ys))}.`}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          {[lo, (lo + hi) / 2, hi].map((v) => (
            <Line key={v} x1={pad.l} x2={width - pad.r} y1={Y(v)} y2={Y(v)} stroke={p.border} strokeWidth={1} strokeDasharray="3 4" />
          ))}
          {[lo, hi].map((v) => (
            <SvgText key={`t${v}`} x={pad.l - 6} y={Y(v) + 4} fontSize={11} fontFamily={CHART_FONT} fill={p.muted} textAnchor="end">
              {`${Math.round(v)}m`}
            </SvgText>
          ))}
          {ticks.map((f) => (
            <SvgText key={`x${f}`} x={X(courseKm * f)} y={height - 4} fontSize={11} fontFamily={CHART_FONT} fill={p.muted} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>
              {`${(planU * f).toFixed(planU < 10 ? 1 : 0)}${f === 1 ? ` ${units}` : ''}`}
            </SvgText>
          ))}
          <Path d={area} fill={p.chartFill} />
          <Path d={line} stroke={p.chart} strokeWidth={2} fill="none" strokeLinejoin="round" />
          {markerKm != null && (
            <Line x1={X((markerKm / planKm) * courseKm)} x2={X((markerKm / planKm) * courseKm)} y1={pad.t} y2={height - pad.b} stroke={p.text} strokeWidth={2} />
          )}
        </Svg>
      )}
      {width === 0 && <View style={{ height }} />}
    </View>
  );
}
