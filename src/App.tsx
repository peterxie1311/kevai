import { useEffect, useState } from "react";
import GameDetailsPage from "./pages/GameDetailsPage";
import SettingsPage from "./pages/SettingsPage";
import { gameFromSearch, gameUrl } from "./routing/gameRoute";
import { useAuth } from "./hooks/useAuth";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";

export default function App() {
  const { user, checking, busy, notice, submit, logout } = useAuth();
  const [search, setSearch] = useState(() => window.location.search);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    const onPop = () => { setSearch(window.location.search); setSettingsOpen(false); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  function navigate(next: string) {
    window.history.pushState(null, "", window.location.pathname + next);
    setSearch(next);
    setSettingsOpen(false);
  }
  const game = gameFromSearch(search);
  if (checking)
    return (
      <div className="checking" role="status">
        {busy ? "Signing out…" : "Checking your account…"}
      </div>
    );
  if (user && settingsOpen)
    return <SettingsPage onBack={() => setSettingsOpen(false)} />;
  if (user && game)
    return <GameDetailsPage key={search} game={game} onBack={() => navigate("")}
      onLogout={() => void logout()} onSettings={() => setSettingsOpen(true)} />;
  if (user)
    return (
      <DashboardPage
        onSelectGame={(selected) => navigate(gameUrl(selected))}
        onSettings={() => setSettingsOpen(true)}
        email={user.email ?? "Your account"}
        onLogout={() => void logout()}
      />
    );
  return <AuthPage busy={busy} notice={notice} onSubmit={submit} />;
}
