import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  LabelList,
} from "recharts";
import { ChevronRight, CloudRain, Leaf, Sun } from "lucide-react";
import { WeatherIcon } from "./WeatherIcon";
import { WindChip } from "./WindChip";
import type { OneCallResponse } from "@/lib/owm";
import {
  aqiTier,
  AQI_TIER_LABEL,
  AQI_TIER_COLOR,
  uvTier,
  UV_TIER_LABEL,
  UV_TIER_COLOR,
  type AirQuality,
} from "@/lib/airquality";
import { buildCtx, pickQuote } from "@/lib/quotes";
import { bandCeiling, localHour, msToKmh, RAIN_LADDER } from "@/lib/weather";
import { useSettings } from "@/hooks/use-settings";
import { formatHour, formatMm, formatTemp, toDisplayTemp } from "@/lib/units";
import { buildUpcomingRain } from "@/lib/upcomingRain";
import { UpcomingRainChart } from "./UpcomingRainSection";
import { SunArc } from "./SunMoonSection";

/**
 * The share of the Now card's plot height the rain bars may fill.
 *
 * The day view gives rain a card of its own, where a tall bar is the
 * subject. Here it shares the plot with the temperature line, and that line
 * is what the card is about — unbounded, a single wet hour drew a bar to the
 * top of the card and read as a downpour next to the day view's quieter
 * blocks. Capping the band keeps the bars honest against the same ladder
 * while leaving them clearly secondary to the line.
 */
const RAIN_BAND = 0.45;

export function TodaySection({
  data,
  locName,
  aqi,
  onOpenDay,
}: {
  data: OneCallResponse;
  locName: string;
  aqi: AirQuality | null;
  onOpenDay?: () => void;
}) {
  const { settings } = useSettings();
  const { current, hourly, timezone_offset } = data;
  const windKmh = msToKmh(current.wind_speed);
  const ctx = buildCtx({
    tempC: current.temp,
    feelsLikeC: current.feels_like,
    weatherId: current.weather[0].id,
    main: current.weather[0].main,
    windKmh,
    hour: localHour(current.dt, timezone_offset),
  });
  const quote = pickQuote(ctx);
  const uvi = current.uvi ?? 0;

  const slice = hourly.slice(0, 8);
  // The chart plots display units so the axis and labels agree with the
  // headline temperature; the quote context above stays in °C.
  const temps = slice.map((h) => Math.round(toDisplayTemp(h.temp, settings.temp)));
  const tMin = Math.min(...temps);
  const tMax = Math.max(...temps);
  const minIdx = temps.indexOf(tMin);
  const maxIdx = temps.indexOf(tMax);
  const chartData = slice.map((h, i) => ({
    hour: formatHour(localHour(h.dt, timezone_offset), settings.clock),
    temp: temps[i],
    rain: +(h.rain?.["1h"] ?? 0).toFixed(2),
    label: i === minIdx ? `${tMin}°` : i === maxIdx ? `${tMax}°` : "",
  }));
  const hasRain = chartData.some((d) => d.rain > 0);
  // Fixed ladder, not the slice's own peak: otherwise a 0.2 mm drizzle drew
  // the same bars as a downpour. The tallest bar carries the value, so the
  // scale stays readable without an axis down the side.
  const rainPeak = Math.max(...chartData.map((d) => d.rain), 0);
  // Divided by the band, so a bar at the ladder's ceiling reaches that
  // fraction of the plot and no more.
  const rainCeiling = bandCeiling(rainPeak, RAIN_LADDER) / RAIN_BAND;

  // Icon row: show first, last, and any change vs. previous
  const iconCodes = slice.map((h) => h.weather[0].icon);
  const shownIcons = iconCodes.map((code, i) => {
    if (i === 0 || i === iconCodes.length - 1) return code;
    return code !== iconCodes[i - 1] ? code : "";
  });

  const upcoming = buildUpcomingRain(data.minutely, current.dt);

  return (
    <section className="app-section px-5">
      <button
        onClick={onOpenDay}
        className="app-card w-full rounded-3xl bg-card border border-border/60 p-6 text-left transition hover:bg-muted/40"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Now
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-6xl font-semibold tracking-tight tabular-nums">
                {formatTemp(current.temp, settings.temp)}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Feels like {formatTemp(current.feels_like, settings.temp)} · {current.weather[0].main}
            </p>
          </div>
          <WeatherIcon code={current.weather[0].icon} size={88} />
        </div>

        <p className="mt-4 text-sm italic text-foreground/70">"{quote}"</p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <WindChip kmh={windKmh} showSpeed />
          {/* UV only once it is worth acting on — a "Low" chip at 3am is noise.
              Air quality always, since it is the reading people came for and
              it was previously buried at the foot of the day view. */}
          {uvi >= 3 && (
            <ReadingChip
              icon={<Sun className="h-3.5 w-3.5" />}
              label="UV"
              value={UV_TIER_LABEL[uvTier(uvi)]}
              color={UV_TIER_COLOR[uvTier(uvi)]}
            />
          )}
          {hasRain && (
            <ReadingChip
              icon={<CloudRain className="h-3.5 w-3.5" />}
              label="Rain"
              value={`peak ${formatMm(rainPeak)}`}
              color="var(--chart-rain)"
            />
          )}
          {aqi != null && (
            <ReadingChip
              icon={<Leaf className="h-3.5 w-3.5" />}
              label="Air"
              value={AQI_TIER_LABEL[aqiTier(aqi.aqi)]}
              color={AQI_TIER_COLOR[aqiTier(aqi.aqi)]}
            />
          )}
        </div>

        <div className="mt-6 -mx-2 h-44">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="hour"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <YAxis yAxisId="rain" hide domain={[0, rainCeiling]} />
              <YAxis yAxisId="temp" hide domain={["dataMin - 2", "dataMax + 2"]} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  fontSize: 12,
                }}
                formatter={(value: number, name: string) =>
                  name === "rain" ? [`${value} mm`, "Rain"] : [`${value}°`, "Temp"]
                }
              />
              <Bar
                yAxisId="rain"
                dataKey="rain"
                fill="var(--chart-rain)"
                radius={[6, 6, 0, 0]}
                barSize={12}
                opacity={hasRain ? 0.75 : 0}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="temp"
                stroke="var(--chart-temp)"
                strokeWidth={2.5}
                dot={{
                  r: 3.5,
                  fill: "var(--background)",
                  stroke: "var(--chart-temp)",
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 5,
                  fill: "var(--background)",
                  stroke: "var(--chart-temp)",
                  strokeWidth: 2,
                }}
              >
                <LabelList
                  dataKey="label"
                  position="top"
                  offset={10}
                  style={{
                    fill: "var(--foreground)",
                    fontSize: 11,
                    fontWeight: 600,
                    // The rain bars share this plot area, so a label can land
                    // on one. A card-coloured halo keeps it legible wherever
                    // it falls instead of going dark-on-blue.
                    stroke: "var(--card)",
                    strokeWidth: 3,
                    paintOrder: "stroke",
                  }}
                />
              </Line>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        {/* Icon row aligned under the 8 columns */}
        <div className="grid grid-cols-8 px-1 -mt-1">
          {shownIcons.map((code, i) => (
            <div key={i} className="flex justify-center">
              {code ? <WeatherIcon code={code} size={20} /> : <span className="h-[20px]" />}
            </div>
          ))}
        </div>

        {upcoming.hasRain && (
          <>
            <div className="mt-5 border-t border-border/60" />
            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Upcoming rain
                </p>
                <span className="text-xs text-muted-foreground tabular-nums">
                  peak {formatMm(upcoming.peakMm)}/h
                </span>
              </div>
              <p className="mt-1 text-sm text-foreground/80">{upcoming.summary}</p>
              <div className="mt-2 -mx-2 h-24">
                <UpcomingRainChart points={upcoming.points} />
              </div>
            </div>
          </>
        )}

        <div className="mt-5 border-t border-border/60" />
        <div className="mt-4">
          <SunArc
            sunrise={current.sunrise}
            sunset={current.sunset}
            currentDt={current.dt}
            tzOffset={timezone_offset}
          />
        </div>

        {/* The whole card opens today's detail, but a hover tint says nothing
            on a touch screen — without this row the hour-by-hour view had no
            visible entrance at all. */}
        <div className="mt-4 flex items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground">
          Today in detail
          <ChevronRight className="h-3.5 w-3.5" />
        </div>
      </button>
    </section>
  );
}

/** Small tinted reading beside the wind chip — UV, air quality. */
function ReadingChip({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground">
      {icon}
      {label}
      <span className="font-semibold" style={{ color }}>
        {value}
      </span>
    </span>
  );
}
