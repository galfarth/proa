import { useId, useState } from "react";
import type { ReactNode, CSSProperties } from "react";
import "./charts.css";

type Series = {
  label: string;
  color: string;
  format: (value: number) => string;
};
type Row = {
  label: string;
  shortLabel?: string;
  values: (number | null | undefined)[];
};
const valid = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Values remain available as real text; hover/focus/touch are optional shortcuts. */
export function DataChart({
  label,
  rows,
  series,
  kind = "line",
  axisLabel,
  collapseValues = false,
}: {
  label: string;
  rows: Row[];
  series: Series[];
  kind?: "line" | "bar";
  axisLabel: string;
  /** Keep the values table in a closed "Ver valores do gráfico" block. */
  collapseValues?: boolean;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const id = useId();
  const numbers = rows.flatMap((row) => row.values.filter(valid));
  if (!rows.length || !numbers.length)
    return (
      <p className="chart-empty">Sem dados disponíveis para este gráfico.</p>
    );
  const low = Math.min(0, ...numbers),
    high = Math.max(0, ...numbers);
  const span = high - low || 1;
  const width = Math.max(720, rows.length * 78 + 160);
  const x = (index: number) =>
    rows.length === 1
      ? width / 2
      : 110 + (index * (width - 220)) / (rows.length - 1);
  const y = (value: number) => 220 - ((value - low) / span) * 170;
  const format = (value: number | null | undefined, index: number) =>
    valid(value) ? series[index].format(value) : "Indisponível";
  const detail = (row: Row) =>
    `${row.label}. ${series.map((item, index) => `${item.label}: ${format(row.values[index], index)}`).join("; ")}`;
  const active = selected === null ? undefined : rows[selected];
  const values = (
    <div className="chart-values-scroll">
      <table className="chart-values">
        <caption>Valores do gráfico — {label}</caption>
        <thead>
          <tr>
            <th scope="col">Referência</th>
            {series.map((item) => (
              <th scope="col" key={item.label}>
                {item.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.label}-${index}`}>
              <th scope="row">{row.label}</th>
              {series.map((item, i) => (
                <td key={item.label}>{format(row.values[i], i)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className="data-chart" aria-label={label}>
      <p className="chart-instructions">
        Passe o mouse, use Tab ou toque para consultar. Valores completos abaixo
        do gráfico.
      </p>
      <div className="chart-scroll">
        <svg
          className="data-chart__svg"
          viewBox={`0 0 ${width} 270`}
          style={{ minWidth: Math.max(560, rows.length * 65) }}
          role="group"
          aria-label={`${label} — ${axisLabel}`}
        >
          <text x="12" y="18" className="chart-axis-title">
            {axisLabel}
          </text>
          {[0, 1, 2, 3, 4].map((index) => {
            const value = low + (span * index) / 4;
            return (
              <g key={index}>
                <line
                  x1="105"
                  x2={width - 60}
                  y1={y(value)}
                  y2={y(value)}
                  className="chart-grid"
                />
                <text x="96" y={y(value) + 4} textAnchor="end">
                  {new Intl.NumberFormat("pt-BR", {
                    maximumFractionDigits: 2,
                    notation: "compact",
                  }).format(value)}
                </text>
              </g>
            );
          })}
          {series.map((item, seriesIndex) => {
            // Each missing value ends the segment; never connect across unavailable data.
            const segments: string[][] = [[]];
            rows.forEach((row, index) => {
              const value = row.values[seriesIndex];
              if (valid(value))
                segments[segments.length - 1].push(`${x(index)},${y(value)}`);
              else segments.push([]);
            });
            return (
              <g key={item.label}>
                {kind === "line" &&
                  segments
                    .filter((segment) => segment.length > 1)
                    .map((points, index) => (
                      <polyline
                        key={index}
                        points={points.join(" ")}
                        fill="none"
                        stroke={item.color}
                        strokeWidth="2.5"
                      />
                    ))}
                {rows.map((row, index) => {
                  const value = row.values[seriesIndex];
                  if (!valid(value)) return null;
                  return (
                    <g key={index}>
                      {kind === "bar" ? (
                        <rect
                          x={x(index) - 14}
                          y={Math.min(y(value), y(0))}
                          width="28"
                          height={Math.max(
                            Math.abs(y(value) - y(0)),
                            value === 0 ? 0 : 1,
                          )}
                          fill={item.color}
                        />
                      ) : (
                        <circle
                          cx={x(index)}
                          cy={y(value)}
                          r="4"
                          fill={item.color}
                          stroke="white"
                          strokeWidth="1"
                        />
                      )}
                      {series.length === 1 &&
                        (rows.length <= 8 || kind === "bar") && (
                          <text
                            x={x(index)}
                            y={value >= 0 ? y(value) - 10 : y(value) + 16}
                            textAnchor="middle"
                            className="chart-fixed-value"
                          >
                            {item.format(value)}
                          </text>
                        )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {rows.map((row, index) => (
            <g
              key={`${row.label}-${index}`}
              role="button"
              tabIndex={0}
              aria-label={detail(row)}
              aria-describedby={selected === index ? id : undefined}
              onMouseEnter={() => setSelected(index)}
              onMouseLeave={(event) => {
                if (document.activeElement !== event.currentTarget)
                  setSelected(null);
              }}
              onFocus={() => setSelected(index)}
              onBlur={() => setSelected(null)}
              onClick={() => setSelected(index)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSelected(null);
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelected(index);
                }
              }}
            >
              <rect
                className="chart-hit"
                x={x(index) - Math.min(24, 220 / rows.length)}
                y="28"
                width={Math.min(48, 440 / rows.length)}
                height="210"
                fill="transparent"
              />
              <text x={x(index)} y="254" textAnchor="middle">
                {row.shortLabel ?? row.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {active && (
        <div id={id} role="tooltip" className="chart-tooltip">
          <strong>{active.label}</strong>
          {series.map((item, index) => (
            <span key={item.label}>
              <i style={{ background: item.color }} />
              {item.label}: <b>{format(active.values[index], index)}</b>
            </span>
          ))}
        </div>
      )}
      <div className="chart-legend" aria-label="Legenda">
        {series.map((item) => (
          <span key={item.label}>
            <i style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
      {collapseValues ? (
        <details className="chart-values-details">
          <summary>Ver valores do gráfico</summary>
          {values}
        </details>
      ) : (
        values
      )}
    </section>
  );
}

/** Existing horizontal/stacked bars keep their layout and gain full input parity. */
export function ChartValue({
  label,
  children,
  style,
}: {
  label: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="chart-value"
      style={style}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement))
          setOpen(false);
      }}
    >
      <button
        type="button"
        className="chart-value__target"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        {children}
      </button>
      {open && (
        <span id={id} role="tooltip" className="chart-value__tooltip">
          {label}
        </span>
      )}
    </span>
  );
}
