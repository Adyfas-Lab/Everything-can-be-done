"use client";

import type { CanvasCard } from "./canvas-types";

type CanvasCardViewProps = {
  card: CanvasCard;
  selected: boolean;
  onUpdateNote: (id: string, content: string) => void;
  onDeleteNote: (id: string) => void;
};

export function CanvasCardView({
  card,
  selected,
  onUpdateNote,
  onDeleteNote,
}: CanvasCardViewProps) {
  const className = `canvas-object object-${card.kind}${selected ? " is-selected" : ""}`;

  if (card.kind === "metric") {
    return (
      <article className={`${className} metric-object`} data-card-id={card.id}>
        <div className="object-eyebrow"><span>KEY METRIC</span><span>AI GENERATED · 10:42</span></div>
        <h2>$24,680</h2>
        <p>Total revenue</p>
        <div className="object-positive">↗ +12.5% compared to previous period</div>
      </article>
    );
  }

  if (card.kind === "chart") {
    const heights = [35, 52, 42, 68, 57, 78, 88];
    return (
      <article className={`${className} chart-object`} data-card-id={card.id}>
        <div className="object-heading">
          <div><span className="object-eyebrow">PERFORMANCE TREND</span><p>Weekly activity</p></div>
          <span className="object-eyebrow">CHART · 7 DAYS</span>
        </div>
        <div className="object-chart">
          {heights.map((height, index) => (
            <div className="object-chart-column" key={index}>
              <div className="object-chart-bar" style={{ height: `${height}%` }} />
              <span>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}</span>
            </div>
          ))}
        </div>
      </article>
    );
  }

  if (card.kind === "insight") {
    return (
      <article className={`${className} insight-object`} data-card-id={card.id}>
        <div className="object-heading"><span className="object-eyebrow">AI INSIGHT</span><span className="object-eyebrow">SUMMARY</span></div>
        <h3>Momentum is building.</h3>
        <p>Activity increased steadily through the week, with the strongest results recorded over the weekend. Consider comparing this pattern with the previous month.</p>
      </article>
    );
  }

  if (card.kind === "table") {
    return (
      <article className={`${className} table-object`} data-card-id={card.id}>
        <div className="object-heading"><span className="object-eyebrow">CHANNEL BREAKDOWN</span><span className="object-eyebrow">TABLE · 3 ROWS</span></div>
        <table>
          <thead><tr><th>Channel</th><th>Sessions</th><th>Change</th></tr></thead>
          <tbody>
            <tr><td>Organic</td><td>4,820</td><td>+14.2%</td></tr>
            <tr><td>Direct</td><td>3,140</td><td>+8.8%</td></tr>
            <tr><td>Referral</td><td>1,560</td><td>+5.1%</td></tr>
          </tbody>
        </table>
      </article>
    );
  }

  if (card.kind === "suggestion") {
    return (
      <article className={`${className} suggestion-object`} data-card-id={card.id}>
        <div className="object-heading"><span className="object-eyebrow">SUGGESTED NEXT STEP</span><span className="object-eyebrow">AI ACTION</span></div>
        <p>Explore which source contributed most to the recent increase.</p>
        <span className="object-tag">Tools</span><span className="object-tag">Continue</span>
      </article>
    );
  }

  return (
    <article className={`${className} note-object`} data-card-id={card.id}>
      <div className="object-heading">
        <span className="object-eyebrow">NOTE · EDITABLE</span>
        <button
          className="note-delete"
          type="button"
          aria-label="Delete note"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onDeleteNote(card.id)}
        >
          ×
        </button>
      </div>
      <textarea
        value={card.content ?? ""}
        onChange={(event) => onUpdateNote(card.id, event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        aria-label="Edit note"
        spellCheck={false}
      />
    </article>
  );
}
