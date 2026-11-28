import type { ReactNode } from "react"

/** Small presentational pieces of the Quiet Chamber folio. No calculation lives here. */

export type BadgeKind = "p0" | "p1" | "ok" | "warn" | "insuff" | "unavail" | "neutral"

export function Badge({ kind, children }: { kind: BadgeKind; children: ReactNode }) {
  return <span className={`badge badge-${kind}`}>{children}</span>
}

export function FolioCard({ children, pad = false, recessed = false }: { children: ReactNode; pad?: boolean; recessed?: boolean }) {
  return <div className={`folio-card${pad ? " folio-pad" : ""}${recessed ? " folio-recessed" : ""}`}>{children}</div>
}

export function FolioRow({
  main,
  value,
  sub,
  recessed = false,
  heading = false,
}: {
  main: ReactNode
  value?: ReactNode
  sub?: ReactNode
  recessed?: boolean
  heading?: boolean
}) {
  return (
    <div className={`folio-row${recessed ? " insuff-row" : ""}${heading ? " folio-row-head" : ""}`}>
      <div className="folio-row-main">
        {main}
        {sub ? <div className="folio-sub">{sub}</div> : null}
      </div>
      {value !== undefined ? <div className="folio-row-val tnum">{value}</div> : null}
    </div>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="stat-grid">{children}</div>
}

export function StatTile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="stat-tile">
      <div className="stat-label">{label}</div>
      <div className="stat-val tnum">{value}</div>
      {note ? <div className="stat-note tnum">{note}</div> : null}
    </div>
  )
}

export function Caveat({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <div className={`caveat-block${warn ? " warn" : ""}`} role={warn ? "note" : undefined}>
      {children}
    </div>
  )
}

export function Disclosure({ summary, children, flush = false }: { summary: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <details className={`fold${flush ? " fold-flush" : ""}`}>
      <summary>{summary}</summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

/** The text alternative to a chart: a real table, inside a disclosure, in a focusable scroll region. */
export function TextTable({
  summary,
  label,
  columns,
  rows,
}: {
  summary: string
  label: string
  columns: string[]
  rows: ReactNode[][]
}) {
  return (
    <details className="fold fold-table">
      <summary>{summary}</summary>
      <div className="data-table-wrap" role="region" aria-label={label} tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className={cellIndex > 0 ? "tnum" : undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export function FigureBox({
  id,
  title,
  range,
  caption,
  after,
  children,
  tabIndex,
}: {
  id?: string
  title: ReactNode
  range?: ReactNode
  caption?: ReactNode
  /** Rendered after the caption: the chart's text-table alternative. */
  after?: ReactNode
  children: ReactNode
  tabIndex?: number
}) {
  return (
    <figure className="figure-box" id={id} tabIndex={tabIndex}>
      <div className="fig-head">
        <p className="fig-title">{title}</p>
        {range ? <span className="fig-range tnum">{range}</span> : null}
      </div>
      {children}
      {caption ? <figcaption className="fig-cap">{caption}</figcaption> : null}
      {after}
    </figure>
  )
}
