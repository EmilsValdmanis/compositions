import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";

type Series = { label: string; color: string; values: number[] };
type ChartProps = {
  title: string;
  mode: "line" | "stack" | "area";
  labels: { short: string; full: string }[];
  series: Series[];
};
const width = 720;
const height = 180;
const tickCount = 4;

// One path per series even when a whole year is visible. Counts are integers
// and stacked columns share an axis based on their sum.
export function chartCeiling(series: Series[], stacked: boolean) {
  let maximum = 0;
  for (let i = 0; i < (series[0]?.values.length ?? 0); i++) {
    let high = 0;
    for (const { values } of series)
      high = stacked ? high + values[i]! : Math.max(high, values[i]!);
    maximum = Math.max(high, maximum);
  }
  const step = Math.max(1, maximum / tickCount);
  const magnitude = 10 ** Math.floor(Math.log10(step));
  return Math.ceil(step / magnitude) * magnitude * tickCount;
}

function plot(series: Series[], length: number, mode: ChartProps["mode"], ceiling: number) {
  const scale = height / ceiling;
  const slot = width / length;
  const totals = Array.from({ length }, () => 0);
  return series.map(({ values, color, label }) => {
    if (mode === "stack") {
      const columns = values
        .map((value, i) => {
          if (!value) return "";
          const y = height - totals[i]! * scale;
          totals[i] = totals[i]! + value;
          return `M${(i + 0.11) * slot} ${y}v${-value * scale}h${slot * 0.78}V${y}Z`;
        })
        .join("");
      return <path key={label} d={columns} fill={color} />;
    }
    const line = values
      .map((value, i) => `${i === 0 ? "M" : "L"}${(i + 0.5) * slot} ${height - value * scale}`)
      .join("");
    return (
      <g key={label}>
        {mode === "area" && (
          <path d={`${line}V${height}H${slot * 0.5}Z`} fill={color} fillOpacity={0.15} />
        )}
        {length === 1 ? (
          <circle cx={width / 2} cy={height - values[0]! * scale} r="5" fill={color} />
        ) : (
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </g>
    );
  });
}

export function Chart({ title, mode, labels, series }: ChartProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [focus, setFocus] = useState(false);
  const length = labels.length;
  // Scrubbing a chart changes the cursor and readout, never the annual paths.
  const { ceiling, paths } = useMemo(() => {
    const ceiling = chartCeiling(series, mode === "stack");
    return { ceiling, paths: length ? plot(series, length, mode, ceiling) : null };
  }, [series, mode, length]);
  if (!length)
    return (
      <div data-slot="chart" className="grid h-48 place-content-center @max-[30rem]:text-[0.68rem]">
        —
      </div>
    );
  const index = Math.max(0, Math.min(length - 1, picked ?? length - 1));
  const position = (i: number) => (100 * (i + 0.5)) / length + "%";
  const value = [labels[index]!.full, ...series.map((s) => s.label + " " + s.values[index])].join(
    ", ",
  );
  function point(e: PointerEvent<HTMLInputElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    setPicked(
      Math.max(
        0,
        Math.min(length - 1, Math.floor(((e.clientX - rect.left) / rect.width) * length)),
      ),
    );
  }
  const ticks = Array.from(new Set([0, Math.floor((length - 1) / 2), length - 1]));
  return (
    <div data-slot="chart" className="text-xs font-medium tabular-nums @max-[30rem]:text-[0.68rem]">
      <div className="relative mt-3 mr-1 mb-9 h-44 ml-10">
        {Array.from({ length: tickCount + 1 }, (_, i) => (
          <div
            key={i}
            style={{ "--grid-y": (100 * i) / tickCount + "%" } as CSSProperties}
            className="absolute bottom-(--grid-y) inset-x-0 border-t border-border/70"
          >
            <span className="absolute right-full -translate-y-1/2 pr-2 text-muted-foreground">
              {(ceiling * i) / tickCount}
            </span>
          </div>
        ))}
        <svg
          className="absolute size-full overflow-visible"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {paths}
        </svg>
        {ticks.map((i) => (
          <span
            key={i}
            className={`absolute top-full left-(--tick) mt-2 whitespace-nowrap text-muted-foreground ${length < 4 || (i !== 0 && i !== length - 1) ? "-translate-x-1/2" : i === 0 ? "" : "-translate-x-full"}`}
            style={{ "--tick": position(i) } as CSSProperties}
          >
            {labels[i]!.short}
          </span>
        ))}
        <input
          type="range"
          min={0}
          max={length - 1}
          step={1}
          value={index}
          aria-label={title}
          aria-valuetext={value}
          className="peer absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
          onChange={(event) => setPicked(event.currentTarget.valueAsNumber)}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setPicked(null);
          }}
          onFocus={(event) => setFocus(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => {
            setFocus(false);
            setPicked(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") event.currentTarget.blur();
          }}
        />
        <div className="pointer-events-none absolute -inset-1 rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
        {picked !== null || focus ? (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 left-(--tick) border-l border-dashed border-foreground/60"
              style={{ "--tick": position(index) } as CSSProperties}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 data-[side=right]:right-0 data-[side=left]:left-0 z-10 max-w-full rounded-xl border border-border bg-popover px-3 py-2 text-popover-foreground shadow-sm"
              data-side={index < length / 2 ? "right" : "left"}
            >
              <strong>{labels[index]!.full}</strong>
              {series.map((s) => (
                <div key={s.label} className="mt-1 flex items-center gap-1.5">
                  <span
                    className="size-2 shrink-0 rounded-full bg-(--series)"
                    style={{ "--series": s.color } as CSSProperties}
                  />
                  {s.label}
                  <strong className="ml-auto pl-2">{s.values[index]}</strong>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5">
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-xs bg-(--series)"
              style={{ "--series": s.color } as CSSProperties}
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
