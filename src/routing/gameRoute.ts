import type { ScheduledGame } from "../services/games";

export function gameUrl(game: ScheduledGame): string {
  const p = new URLSearchParams({
    gameId: game.id, startsAt: game.startsAt,
    away: game.away.name, awayCode: game.away.abbreviation,
    home: game.home.name, homeCode: game.home.abbreviation,
    venue: game.venue, timeTbd: String(game.timeTbd),
  });
  if (game.away.logo) p.set("awayLogo", game.away.logo);
  if (game.home.logo) p.set("homeLogo", game.home.logo);
  return "?" + p.toString();
}

export function gameFromSearch(search: string): ScheduledGame | null {
  const p = new URLSearchParams(search);
  const id = p.get("gameId"), startsAt = p.get("startsAt");
  const away = p.get("away"), home = p.get("home");
  const awayCode = p.get("awayCode"), homeCode = p.get("homeCode");
  if (!id || !startsAt || !Number.isFinite(Date.parse(startsAt)) ||
      !away || !home || !awayCode || !homeCode) return null;
  const logo = (key: string) => {
    const value = p.get(key) || "";
    return /^https:\/\/(?:a\.espncdn\.com|cdn\.nba\.com)\//.test(value) ? value : undefined;
  };
  return { id, startsAt, away: { name: away, abbreviation: awayCode, logo: logo("awayLogo") },
    home: { name: home, abbreviation: homeCode, logo: logo("homeLogo") },
    venue: p.get("venue") || "", timeTbd: p.get("timeTbd") === "true" };
}
