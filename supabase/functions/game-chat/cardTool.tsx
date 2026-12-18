const text = { type: "string" };
function object(properties: Record<string, unknown>) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}
export const informationCardTool = {
  type: "function",
  name: "propose_information_card",
  description:
    "When the user asks to put information into a card, propose a card for preview and explicit approval. This does not save anything. Use only facts already obtained in this conversation or verified through search, retaining source URLs. Never invent statistics or graph points. Use tables for requested comparisons, rankings, rosters and game logs. Keep one player, team or game per row and one requested attribute or statistic per column. Preserve the requested detail rather than collapsing multiple statistics into a generic Value or Notes cell. Two columns are appropriate only when the information actually has two fields. Include the season or date range and units in the title, body or headers. Use Not available for unverified cells, never zero or an invented value. If no useful tabular data is available, explain what is missing instead of fabricating a table. Do not call this tool unless a card was requested. The application handles saving only after the user clicks Yes.",
  strict: true,
  parameters: object({
    title: text,
    body: text,
    sources: { type: "array", items: object({ title: text, url: text }) },
    images: {
      type: "array",
      items: object({ src: text, alt: text, caption: text }),
    },
    table: {
      anyOf: [
        { type: "null" },
        object({
          columns: {
            type: "array",
            description: "Ordered headers, 1 to 10. Match the user request. For a player comparison, use Player, Team, PPG, RPG, APG when those statistics are requested and available; for game logs use Date, Opponent, MIN, PTS, REB, AST. These are layout examples, not a requirement to add unrequested statistics.",
            items: text,
          },
          rows: {
            type: "array",
            description: "Up to 80 rows. Every row must contain exactly one cell per column in the same order. Separate each statistic into its matching column. Preserve requested rows; explain any unavailable data or truncation in body. Format verified numbers as strings and use Not available for missing values.",
            items: { type: "array", items: text },
          },
        }),
      ],
    },
    graph: {
      anyOf: [
        { type: "null" },
        object({
          label: text,
          points: {
            type: "array",
            items: object({ label: text, value: { type: "number" } }),
          },
        }),
      ],
    },
  }),
};

export const htmlCardTool = {
  type: "function",
  name: "create_html_card",
  description: "Propose a custom HTML/CSS information card for user approval. Use for rich layouts, dashboards, SVG charts or custom tables. Use verified facts only, cite sources, label units and dates. No scripts, forms, links inside markup, or network access except verified official NBA headshot images. When player pictures are requested, use actual img elements with verified official NBA headshot URLs on https://cdn.nba.com/headshots/nba/ (exact format https://cdn.nba.com/headshots/nba/latest/1040x760/PLAYER_ID.png, no query string), descriptive alt text and responsive sizing. Resolve player IDs from official NBA player pages (the numeric ID in /player/ID is sufficient evidence to construct the standard headshot URL). Never invent IDs. Construct the standard URL from a confirmed ID even if search does not expose the image URL itself; do not claim the image was tested. If a verified headshot is unavailable, omit it and clearly state that. Always render player names as visible plain text, not hyperlinks; roster links belong in sources. Do not substitute roster links for pictures. Use responsive HTML fragments and inline SVG. For every HTML card, keep the document and outermost content wrapper backgrounds transparent, with no full-card background, gradient or image. Use color-scheme: light dark and theme-aware text colors (CanvasText or prefers-color-scheme); preserve contrast in both modes. Local chart, badge and data panel backgrounds are allowed. Use fluid widths, responsive grids and horizontally scrollable wide tables; never break words into individual letters. Keep markup under 16000 characters, CSS under 6000, and combined payload under 25000. Height in pixels from 120 to 1600.",
  strict: true,
  parameters: object({
    title: text,
    html: text,
    css: text,
    height: { type: "integer" },
    sources: { type: "array", items: object({ title: text, url: text }) },
  }),
};

