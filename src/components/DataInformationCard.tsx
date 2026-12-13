import HtmlCard from "./HtmlCard";
import InformationCard from "./InformationCard";
import type { CardData } from "../types/informationCards";
export default function DataInformationCard({ card, onDelete }: { card: CardData; onDelete?: () => void }) {
  const table = card.table
    ? {
        columns: card.table.columns.map((label, index) => ({
          key: String(index),
          label,
        })),
        rows: card.table.rows.map((row) =>
          Object.fromEntries(row.map((cell, index) => [String(index), cell])),
        ),
      }
    : undefined;
  return (
    <InformationCard
      title={card.title}
      action={onDelete && <button type="button" className="card-delete-icon" title="Delete card" aria-label={`Delete ${card.title}`} onClick={onDelete}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg></button>}
      table={table}
      images={card.images}
      graph={card.graph ?? undefined}
    >
      {card.html && <HtmlCard title={card.title} content={card.html} />}
      {card.body && <p className="card-body">{card.body}</p>}
      {card.sources.length > 0 && (
        <div className="card-sources">
          <span>Sources</span>
          {card.sources.map((source, index) => (
            <a
              key={index}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {source.title || "Source"}
            </a>
          ))}
        </div>
      )}
    </InformationCard>
  );
}
