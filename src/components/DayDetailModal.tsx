import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Navigation, Sun, Wind as WindIcon } from "lucide-react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  LabelList,
  Cell,
} from "recharts";
import { WeatherIcon } from "./WeatherIcon";
import { useSettings } from "@/hooks/use-settings";
import { formatHour, formatMm, formatTemp, formatWind, toDisplayTemp } from "@/lib/units";
import { SunMoonCard } from "./SunMoonSection";
import type { OneCallResponse } from "@/lib/owm";
import type { OmHourly } from "@/lib/openmeteo";
import {
  localDayLabel,
  localHour,
  msToKmh,
  windTier,
  windTierTitle,
  WIND_TIER_COLOR,
  bandCeiling,
  RAIN_LADDER,
  WIND_LADDER,
  averageDegrees,
  cardinalFromDeg,
  degDelta,
} from "@/lib/weather";
import { buildCtx, pickQuote } from "@/lib/quotes";
import { buildUpcomingRain } from "@/lib/upcomingRain";
import { UpcomingRainChart } from "./UpcomingRainSection";
import { TOOLTIP_PROPS } from "@/lib/chart-theme";
import {
  type AirQuality,
  aqiTier,
  AQI_TIER_LABEL,
  AQI_TIER_COLOR,
  uvTier,
  UV_TIER_LABEL,
  UV_TIER_COLOR,
  type UvTier,
  type AqiTier,
} from "@/lib/airquality";

/** Hourly readings are bucketed into 2-hour blocks, so a day is 12 columns. */
const BLOCKS = 12;
/** Horizontal margin passed to every chart in this view, in px. */
const CHART_MARGIN_X = 18;

function modeIcon(hours: OmHourly[]): string {
  const counts = new Map<string, number>();
  for (const h of hours) {
    const c = h.icon;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let best = hours[0]?.icon ?? "01d";
  let bestN = 0;
  for (const [k, v] of counts)
    if (v > bestN) {
      best = k;
      bestN = v;
    }
  return best;
}

function bucketHours(hours: OmHourly[]) {
  // 12 two-hour buckets keyed by start hour 0..22
  const buckets: { start: number; hours: OmHourly[] }[] = [];
  for (let s = 0; s < 24; s += 2) buckets.push({ start: s, hours: [] });
  for (const h of hours) {
    const idx = Math.floor(h.hour / 2);
    if (buckets[idx]) buckets[idx].hours.push(h);
  }
  return buckets;
}

function partRep(hours: OmHourly[]) {
  if (!hours.length) return null;
  const rep = hours.reduce((a, b) => (b.tempC > a.tempC ? b : a));
  const feels = Math.round(hours.reduce((s, h) => s + h.feelsLikeC, 0) / hours.length);
  const pop = Math.round(hours.reduce((s, h) => s + h.popPct, 0) / hours.length);
  const wind = hours.reduce((s, h) => s + h.windKmh, 0) / hours.length;
  return { icon: rep.icon, temp: Math.round(rep.tempC), feels, pop, wind };
}

export function DayDetailModal({
  data,
  omHourly,
  aqi,
  dayIndex,
  onClose,
  onChangeDay,
}: {
  data: OneCallResponse | null;
  omHourly: OmHourly[] | null;
  aqi: AirQuality | null;
  dayIndex: number | null;
  onClose: () => void;
  onChangeDay?: (dayIndex: number) => void;
}) {
  const { settings } = useSettings();
  const open = data != null && dayIndex != null;
  const [dragX, setDragX] = useState(0);
  const [animate, setAnimate] = useState(false);
  const touch = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const busy = useRef(false);
  const maxDay = (data?.daily.length ?? 1) - 1;

  const width = () => (typeof window !== "undefined" ? window.innerWidth : 400);

  // Slide the page fully off-screen, swap the day, then slide the new day in.
  const slideTo = useCallback((dir: -1 | 1, action: () => void, incoming = true) => {
    if (busy.current) return;
    busy.current = true;
    const w = width();
    setAnimate(true);
    setDragX(dir * w);
    window.setTimeout(() => {
      action();
      if (!incoming) {
        busy.current = false;
        setAnimate(false);
        setDragX(0);
        return;
      }
      setAnimate(false);
      setDragX(-dir * w);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setAnimate(true);
          setDragX(0);
          window.setTimeout(() => {
            busy.current = false;
          }, 260);
        });
      });
    }, 240);
  }, []);

  const goPrev = useCallback(() => {
    if (dayIndex == null) return;
    if (dayIndex <= 0) slideTo(1, onClose, false);
    else slideTo(1, () => onChangeDay?.(dayIndex - 1));
  }, [dayIndex, onChangeDay, onClose, slideTo]);

  const goNext = useCallback(() => {
    if (dayIndex == null) return;
    if (dayIndex < maxDay) slideTo(-1, () => onChangeDay?.(dayIndex + 1));
    else {
      setAnimate(true);
      setDragX(0);
    }
  }, [dayIndex, maxDay, onChangeDay, slideTo]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, goNext, goPrev]);

  function onTouchStart(e: React.TouchEvent) {
    if (busy.current) return;
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, active: false };
  }
  function onTouchMove(e: React.TouchEvent) {
    const s = touch.current;
    if (!s || busy.current) return;
    const t = e.touches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (!s.active) {
      if (Math.abs(dx) < 12) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) {
        touch.current = null;
        return;
      }
      s.active = true;
      setAnimate(false);
    }
    const atEnd = dx < 0 && dayIndex != null && dayIndex >= maxDay;
    setDragX(atEnd ? dx * 0.2 : dx);
  }
  function onTouchEnd() {
    const s = touch.current;
    touch.current = null;
    if (s?.active) {
      const dx = dragX;
      const threshold = Math.min(80, width() * 0.18);
      if (dx <= -threshold) {
        goNext();
        return;
      }
      if (dx >= threshold) {
        goPrev();
        return;
      }
    }
    setAnimate(true);
    setDragX(0);
  }

  if (!open) return null;

  const day = data!.daily[dayIndex!];
  const tz = data!.timezone_offset;
  const targetDate = new Date((day.dt + tz) * 1000).toISOString().slice(0, 10);
  const hours: OmHourly[] = (omHourly ?? []).filter((h) => h.date === targetDate);
  const label = localDayLabel(day.dt, tz, dayIndex!);

  const windKmh = msToKmh(day.wind_speed);
  const ctx = buildCtx({
    tempC: day.temp.day,
    feelsLikeC: day.feels_like.day,
    weatherId: day.weather[0].id,
    main: day.weather[0].main,
    windKmh,
    hour: 12,
  });
  const quote = pickQuote(ctx);

  const morning = partRep(hours.filter((h) => h.hour >= 6 && h.hour < 12));
  const afternoon = partRep(hours.filter((h) => h.hour >= 12 && h.hour < 18));
  const evening = partRep(hours.filter((h) => h.hour >= 18));

  const buckets = bucketHours(hours);
  const haveHourly = hours.length > 0;
  const upcomingRain = dayIndex === 0 ? buildUpcomingRain(data!.minutely, data!.current.dt) : null;
  const chartData = buckets.map((b) => {
    const hrs = b.hours;
    const lab = formatHour(b.start, settings.clock);
    if (!hrs.length) {
      return {
        hour: lab,
        temp: null,
        rain: 0,
        pop: 0,
        wind: 0,
        icon: "",
        windDeg: null as number | null,
      };
    }
    return {
      hour: lab,
      temp: Math.round(
        toDisplayTemp(hrs.reduce((s, h) => s + h.tempC, 0) / hrs.length, settings.temp),
      ),
      rain: +hrs.reduce((s, h) => s + h.precipMm, 0).toFixed(2),
      pop: Math.round(hrs.reduce((s, h) => s + h.popPct, 0) / hrs.length),
      wind: Math.round(hrs.reduce((s, h) => s + h.windKmh, 0) / hrs.length),
      icon: modeIcon(hrs),
      windDeg: averageDegrees(hrs.map((h) => h.windDeg)),
    };
  });

  // The 2-hour blocks the user is actually in, today only.
  const currentBlock =
    dayIndex === 0 && data ? Math.floor(localHour(data.current.dt, data.timezone_offset) / 2) : -1;

  // Match the "now" card: label only the start, min, max and end, and show an
  // icon only where the weather actually changes. A reading every two hours
  // is noise rather than information.
  const filled = chartData.map((d, i) => (d.temp == null ? -1 : i)).filter((i) => i >= 0);
  const firstIdx = filled.length ? filled[0] : -1;
  const lastIdx = filled.length ? filled[filled.length - 1] : -1;
  let minIdx = firstIdx;
  let maxIdx = firstIdx;
  for (const i of filled) {
    if (chartData[i].temp! < chartData[minIdx].temp!) minIdx = i;
    if (chartData[i].temp! > chartData[maxIdx].temp!) maxIdx = i;
  }
  const labelled = new Set([firstIdx, minIdx, maxIdx, lastIdx].filter((i) => i >= 0));

  let runningIcon = "";
  const series = chartData.map((d, i) => {
    const changed = d.icon !== "" && d.icon !== runningIcon;
    if (d.icon) runningIcon = d.icon;
    return {
      ...d,
      label: labelled.has(i) && d.temp != null ? `${d.temp}°` : "",
      // Always keep an icon on the block the user is in, even when the weather
      // hasn't changed — that's the one column they're most likely to read.
      shownIcon:
        d.icon && (changed || i === firstIdx || i === lastIdx || i === currentBlock) ? d.icon : "",
    };
  });

  const hasRain = chartData.some((d) => d.rain > 0 || d.pop >= 25);

  // Both bar charts run on a fixed ladder rather than their own peak, so a
  // quiet day draws short bars instead of filling the card like a storm. The
  // peak then rides in the card header — magnitude without an axis gutter.
  const rainPeak = chartData.reduce((m, d) => Math.max(m, d.rain), 0);
  const rainCeiling = bandCeiling(rainPeak, RAIN_LADDER);
  const windPeak = chartData.reduce((m, d) => Math.max(m, d.wind), 0);
  const windCeiling = bandCeiling(windPeak, WIND_LADDER);

  // Wind day-level tier from mean of bucketed winds
  const dayMeanWind =
    chartData.length > 0 ? chartData.reduce((s, d) => s + d.wind, 0) / chartData.length : windKmh;
  const dayWindTier = windTier(dayMeanWind);
  const windTitle = windTierTitle(dayWindTier);

  // Decide which buckets get an arrow above the bar — only meaningful direction changes.
  const arrowFlags: boolean[] = (() => {
    const out: boolean[] = new Array(chartData.length).fill(false);
    let lastShown: number | null = null;
    for (let i = 0; i < chartData.length; i++) {
      const d = chartData[i];
      if (d.windDeg == null || d.wind < 5) continue;
      if (lastShown == null || degDelta(d.windDeg, lastShown) >= 45) {
        out[i] = true;
        lastShown = d.windDeg;
      }
    }
    return out;
  })();

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-y-contain bg-background app-sheet animate-in fade-in duration-150"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      style={{
        transform: `translate3d(${dragX}px,0,0)`,
        transition: animate ? "transform 240ms cubic-bezier(0.22,0.61,0.36,1)" : "none",
        willChange: "transform",
      }}
    >
      {/* Full-bleed bar: on a wide screen a header constrained to the
          480px column reads as a floating strip rather than a page header,
          and its bottom border stops short of the edges. */}
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-[480px] items-center gap-2 px-3 pt-4 pb-3">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted/60"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="ml-auto mr-3 text-right">
            <p className="text-sm font-semibold">{label.short}</p>
            <p className="text-[11px] text-muted-foreground">{label.date}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[480px] pb-12">
        {/* Hero header */}
        <section className="px-5 pt-5">
          <div className="rounded-3xl bg-card border border-border/60 p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground capitalize">
                  {day.weather[0].description}
                </p>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-5xl font-semibold tracking-tight">
                    {formatTemp(day.temp.max, settings.temp)}
                  </span>
                  <span className="text-2xl text-muted-foreground">
                    / {formatTemp(day.temp.min, settings.temp)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Feels {formatTemp(day.feels_like.day, settings.temp)} at midday
                </p>
              </div>
              <WeatherIcon code={day.weather[0].icon} size={88} />
            </div>
            <p className="mt-4 text-sm italic text-foreground/70">"{quote}"</p>
          </div>
        </section>

        {upcomingRain?.hasRain && (
          <ChartCard title="Upcoming rain">
            <p className="text-sm text-foreground/80">{upcomingRain.summary}</p>
            <div className="mt-2 h-40 -mx-2">
              <UpcomingRainChart points={upcomingRain.points} />
            </div>
          </ChartCard>
        )}

        {/* Parts of day */}
        <section className="px-5 mt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Across the day
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {[
              { key: "Morning", v: morning },
              { key: "Afternoon", v: afternoon },
              { key: "Evening", v: evening },
            ].map((p) => (
              <div key={p.key} className="rounded-2xl border border-border/60 bg-card p-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {p.key}
                </p>
                {p.v ? (
                  <>
                    <div className="mt-1 flex items-center justify-between">
                      <WeatherIcon code={p.v.icon} size={36} />
                      <span className="text-xl font-semibold tabular-nums">
                        {formatTemp(p.v.temp, settings.temp)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Feels {formatTemp(p.v.feels, settings.temp)}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">—</p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Charts */}
        {haveHourly ? (
          <>
            <ChartCard title="Temperature">
              {/* One wrapper for the plot and the icon row so the "now" band can
                  run through both as a single column. The row's px-3 inside this
                  -mx-2 wrapper reproduces exactly the px-1 it had when it sat in
                  the (16px narrower) card. */}
              <div className="relative -mx-2">
                <CurrentBlockBand index={currentBlock} className="top-7 bottom-0" scale="point" />
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={series}
                      margin={{ top: 28, right: CHART_MARGIN_X, bottom: 0, left: CHART_MARGIN_X }}
                    >
                      <XAxis
                        dataKey="hour"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                        interval={1}
                      />
                      <YAxis hide domain={["dataMin - 2", "dataMax + 2"]} />
                      <Tooltip {...TOOLTIP_PROPS} formatter={(v: number) => [`${v}°`, "Temp"]} />
                      <Line
                        type="monotone"
                        dataKey="temp"
                        stroke="var(--chart-temp)"
                        strokeWidth={2.5}
                        dot={{
                          r: 3,
                          fill: "var(--background)",
                          stroke: "var(--chart-temp)",
                          strokeWidth: 2,
                        }}
                      >
                        <LabelList
                          dataKey="label"
                          position="top"
                          offset={8}
                          style={{ fill: "var(--foreground)", fontSize: 10, fontWeight: 500 }}
                        />
                      </Line>
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-12 -mt-1 px-3">
                  {series.map((d, i) => (
                    <div key={i} className="flex justify-center py-0.5">
                      {d.shownIcon ? (
                        <WeatherIcon code={d.shownIcon} size={18} />
                      ) : (
                        <span className="h-[18px]" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </ChartCard>

            {hasRain && (
              <ChartCard title="Rain" aside={`peak ${formatMm(rainPeak)}`}>
                <div className="relative h-36 -mx-2">
                  <CurrentBlockBand index={currentBlock} className="top-4 bottom-5" />
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={series}
                      margin={{ top: 16, right: CHART_MARGIN_X, bottom: 0, left: CHART_MARGIN_X }}
                    >
                      <XAxis
                        dataKey="hour"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                        interval={1}
                      />
                      <YAxis hide domain={[0, rainCeiling]} />
                      <Tooltip
                        {...TOOLTIP_PROPS}
                        formatter={(v: number, _n, p) => [`${v} mm · ${p.payload.pop}%`, "Rain"]}
                      />
                      <Bar dataKey="rain" radius={[6, 6, 0, 0]}>
                        {chartData.map((d, i) => (
                          <Cell
                            key={i}
                            fill="var(--chart-rain)"
                            opacity={d.pop >= 25 ? 0.9 : 0.3}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="px-2 pt-1 text-[10px] text-muted-foreground">
                  Lighter bars = below 25% chance.
                </p>
              </ChartCard>
            )}

            <ChartCard title={windTitle} aside={`peak ${formatWind(windPeak, settings.wind)}`}>
              <div className="relative h-44 -mx-2">
                <CurrentBlockBand index={currentBlock} className="top-7 bottom-5" />
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={series}
                    margin={{ top: 28, right: CHART_MARGIN_X, bottom: 0, left: CHART_MARGIN_X }}
                  >
                    <XAxis
                      dataKey="hour"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      interval={1}
                    />
                    <YAxis hide domain={[0, windCeiling]} />
                    <Tooltip
                      {...TOOLTIP_PROPS}
                      formatter={(v: number, _n, p) => {
                        const deg = (p?.payload as { windDeg: number | null })?.windDeg;
                        const dir = deg != null ? ` · ${cardinalFromDeg(deg)}` : "";
                        return [`${formatWind(v, settings.wind)}${dir}`, "Wind"];
                      }}
                    />
                    <Bar dataKey="wind" radius={[6, 6, 0, 0]}>
                      {chartData.map((d, i) => (
                        <Cell key={i} fill={WIND_TIER_COLOR[windTier(d.wind)]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {/* Direction row aligned under bars */}
              <div className="grid grid-cols-12 -mt-2 px-1">
                {chartData.map((d, i) => (
                  <div key={i} className="flex flex-col items-center text-muted-foreground">
                    {arrowFlags[i] && d.windDeg != null ? (
                      <>
                        <Navigation
                          className="h-3 w-3"
                          style={{ transform: `rotate(${d.windDeg}deg)` }}
                        />
                        <span className="text-[9px] leading-tight">
                          {cardinalFromDeg(d.windDeg)}
                        </span>
                      </>
                    ) : (
                      <span className="h-3 w-3" />
                    )}
                  </div>
                ))}
              </div>
            </ChartCard>
          </>
        ) : (
          <section className="px-5 mt-4">
            <div className="rounded-2xl border border-border/60 bg-card p-6 text-center text-sm text-muted-foreground">
              Hour-by-hour detail isn't available this far ahead.
            </div>
          </section>
        )}

        {/* Today-only: UV + Air quality (page footer) */}
        {dayIndex === 0 && (
          <section className="px-5 mt-4">
            <div className="grid grid-cols-2 gap-2">
              <UvCard uvi={day.uvi ?? data!.current.uvi ?? 0} />
              <AqiCard aqi={aqi?.aqi ?? null} />
            </div>
          </section>
        )}

        {/* Sun + Moon full card (end of page) */}
        <section className="px-5 mt-4">
          <div className="rounded-3xl bg-card border border-border/60 p-6 shadow-sm">
            <SunMoonCard
              sunrise={day.sunrise}
              sunset={day.sunset}
              currentDt={dayIndex === 0 ? data!.current.dt : null}
              tzOffset={tz}
              moonPhase={day.moon_phase}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Subtle band behind a chart marking the 2-hour block the user is in.
 *
 * Recharts' own ReferenceArea can't do this: on a band axis it measures from
 * the start of x1's band to the start of x2's, so highlighting a single block
 * needs x2 to be the *next* block — and the last block of the day has none, so
 * it silently renders an empty group. The geometry is simple enough to do
 * directly: a chart laid out with a horizontal margin of CHART_MARGIN_X splits
 * the remaining width into BLOCKS equal bands, so band i starts at
 * `CHART_MARGIN_X + i * bandWidth`. That matches Recharts to the pixel and has
 * no special case at either end.
 */
/**
 * The soft column marking the block the user is in.
 *
 * [scale] has to match the chart underneath, because Recharts places a
 * category differently in each:
 *
 *   band  - BarChart. Category i owns the whole slot from i/BLOCKS to
 *           (i+1)/BLOCKS, and the bar is centred inside it.
 *   point - LineChart. There are no slots; tick i sits on the single point
 *           i/(BLOCKS-1), with the first on the left edge and the last on
 *           the right.
 *
 * Drawing slots over a line chart put the band half a slot right of the
 * tick at 00h and half a slot left of it by the end of the day — which is
 * why the band looked offset from the hour labels and icons below it.
 */
function CurrentBlockBand({
  index,
  className = "",
  scale = "band",
}: {
  index: number;
  className?: string;
  scale?: "band" | "point";
}) {
  if (index < 0 || index >= BLOCKS) return null;
  const plot = `(100% - ${2 * CHART_MARGIN_X}px)`;
  // The band keeps a slot's width in both cases, so the marker looks the
  // same from chart to chart; only where it is anchored changes.
  const width = `(${plot} / ${BLOCKS})`;
  const left =
    scale === "point"
      ? // Centred on the tick.
        `calc(${CHART_MARGIN_X}px + ${plot} * ${index} / ${BLOCKS - 1} - ${width} / 2)`
      : `calc(${CHART_MARGIN_X}px + ${width} * ${index})`;
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute rounded-md bg-foreground/[0.07] ${className}`}
      style={{ left, width: `calc(${width})` }}
    />
  );
}

function ChartCard({
  title,
  aside,
  children,
}: {
  title: string;
  /** Right-aligned readout beside the title — the peak, so the chart can be
   *  read for magnitude without a numeric axis down the side. */
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="px-5 mt-4">
      <div className="rounded-3xl bg-card border border-border/60 p-4 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </h3>
          {aside && <span className="text-xs text-muted-foreground tabular-nums">{aside}</span>}
        </div>
        <div className="mt-2">{children}</div>
      </div>
    </section>
  );
}

function TierPill({
  segments,
  activeIndex,
  color,
}: {
  segments: number;
  activeIndex: number;
  color: string;
}) {
  return (
    <div className="mt-3 flex gap-1">
      {Array.from({ length: segments }).map((_, i) => (
        <div
          key={i}
          className="h-1.5 flex-1 rounded-full"
          style={{
            background: i === activeIndex ? color : "var(--muted)",
            opacity: i === activeIndex ? 1 : 0.6,
          }}
        />
      ))}
    </div>
  );
}

function UvCard({ uvi }: { uvi: number }) {
  const peak = Math.round(uvi);
  const tier: UvTier = uvTier(peak);
  const tiers: UvTier[] = ["low", "moderate", "high", "very-high", "extreme"];
  const idx = tiers.indexOf(tier);
  return (
    <div className="rounded-3xl bg-card border border-border/60 p-4 shadow-sm">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Sun className="h-3.5 w-3.5" /> UV
      </div>
      <div className="mt-1 text-2xl font-semibold" style={{ color: UV_TIER_COLOR[tier] }}>
        {UV_TIER_LABEL[tier]}
      </div>
      <div className="text-xs text-muted-foreground">peak {peak}</div>
      <TierPill segments={tiers.length} activeIndex={idx} color={UV_TIER_COLOR[tier]} />
    </div>
  );
}

function AqiCard({ aqi }: { aqi: number | null }) {
  if (aqi == null) {
    return (
      <div className="rounded-3xl bg-card border border-border/60 p-4 shadow-sm">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <WindIcon className="h-3.5 w-3.5" /> Air quality
        </div>
        <div className="mt-1 text-2xl font-semibold text-muted-foreground">—</div>
        <div className="text-xs text-muted-foreground">Unavailable</div>
      </div>
    );
  }
  const tier: AqiTier = aqiTier(aqi);
  const tiers: AqiTier[] = ["good", "fair", "passable", "poor", "hazardous"];
  const idx = tiers.indexOf(tier);
  return (
    <div className="rounded-3xl bg-card border border-border/60 p-4 shadow-sm">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <WindIcon className="h-3.5 w-3.5" /> Air quality
      </div>
      <div className="mt-1 text-2xl font-semibold" style={{ color: AQI_TIER_COLOR[tier] }}>
        {AQI_TIER_LABEL[tier]}
      </div>
      <div className="text-xs text-muted-foreground">EAQI {Math.round(aqi)}</div>
      <TierPill segments={tiers.length} activeIndex={idx} color={AQI_TIER_COLOR[tier]} />
    </div>
  );
}
