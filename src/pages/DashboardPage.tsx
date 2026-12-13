import { useEffect, useState } from "react";
import Brand from "../components/Brand";
import GameCard from "../components/GameCard";
import {
  getUpcomingGames,
  type GameSchedule,
  type ScheduledGame,
} from "../services/games";
export default function DashboardPage({
  email,
  onLogout,
  onSelectGame,
  onSettings,
}: {
  email: string;
  onLogout: () => void;
  onSelectGame: (game: ScheduledGame) => void;
  onSettings: () => void;
}) {
  const [schedule, setSchedule] = useState<GameSchedule>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visibleGames = (schedule?.games ?? []).filter(game => {
    const searchable = [game.home.name, game.home.abbreviation, game.away.name, game.away.abbreviation, game.venue].join(" ").toLowerCase();
    return terms.every(term => searchable.includes(term));
  });
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    getUpcomingGames(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSchedule(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "We couldn’t load the NBA schedule. Check your connection and try again.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);
  const groups = new Map<string, ScheduledGame[]>();
  for (const game of visibleGames) {
    const label = new Date(game.startsAt).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(game);
  }
  return (
    <section className="dashboard games-dashboard">
      <header>
        <Brand />
        <div className="dashboard-account">
          <span>{email}</span>
          <button className="secondary" onClick={onSettings}>
            API settings
          </button>
          <button className="secondary" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>
      <main>
        <div className="schedule-heading">
          <div>
            <p className="eyebrow">YOUR COURTSIDE COMPANION</p>
            <h1>Coming up.</h1>
            <p className="muted">
              NBA matchups for the next 7 days. All times in{" "}
              {Intl.DateTimeFormat()
                .resolvedOptions()
                .timeZone.replaceAll("_", " ")}
              .
            </p>
          </div>
          <button
            className="secondary"
            disabled={loading}
            onClick={() => setAttempt((value) => value + 1)}
          >
            {loading ? "Loading…" : "Refresh games"}
          </button>
        </div>
        <div style={{display:"flex", alignItems:"center", gap:8, margin:"0 0 16px", flexWrap:"wrap"}}>
          <input type="search" aria-label="Search upcoming games" placeholder="Search teams or venues…" value={query} onChange={event => setQuery(event.target.value)} style={{flex:"1 1 220px", minWidth:0, fontSize:16, padding:"12px 16px", borderRadius:12, border:"1px solid color-mix(in srgb, currentColor 25%, transparent)", background:"transparent", color:"inherit"}} />
          {query && <button type="button" className="secondary" onClick={() => setQuery("")}>Clear</button>}
          {!loading && !error && schedule && <span className="muted" role="status">{visibleGames.length} of {schedule.games.length} games</span>}
        </div>
        {!loading && !error && !!schedule?.games.length && visibleGames.length === 0 && (
          <div className="schedule-state">No games match your search. <button className="secondary" onClick={() => setQuery("")}>Clear search</button></div>
        )}
        {loading && (
          <div className="schedule-state" role="status">
            Loading upcoming NBA games…
          </div>
        )}
        {!loading && error && (
          <div className="schedule-state" role="alert">
            <p>{error}</p>
            <button
              className="secondary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Try again
            </button>
          </div>
        )}
        {!loading && !error && schedule?.games.length === 0 && (
          <div className="schedule-state" role="status">
            No scheduled NBA games in the next 7 days. Check back soon.
          </div>
        )}
        {!loading &&
          !error &&
          [...groups].map(([day, data]) => (
            <section className="game-day" key={day}>
              <h2>
                {day}
                <span>{data.length} games</span>
              </h2>
              <div className="games-grid">
                {data.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    onSelect={onSelectGame}
                  />
                ))}
              </div>
            </section>
          ))}
        {!loading && !error && schedule && (
          <p className="schedule-source">
            Schedule: {schedule.source} · Updated{" "}
            {new Date(schedule.fetchedAt).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })}{" "}
            · Schedules may change.
          </p>
        )}
      </main>
    </section>
  );
}
