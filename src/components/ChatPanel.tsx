import { supabase } from "../services/auth";
import CardPreview from "./CardPreview";
import type { CardProposal, SavedCard } from "../types/informationCards";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";

import ChatAnswer from "./ChatAnswer";
import {
  askAboutGame,
  type GameContext,
  type ChatTurn,
} from "../services/gameChat";
import type { ResponsePart } from "../api/chatgpt";

interface Props {
  gameTitle: string;
  game: GameContext;
  onCardSaved: (card: SavedCard) => void;
  hidden: boolean;
  sideMode?: boolean;
  onToggleLayout?: () => void;
  onClose: () => void;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
}
export default function ChatPanel({
  gameTitle,
  game,
  onCardSaved,
  hidden,
  onClose,
  closeButtonRef,
  sideMode = false,
  onToggleLayout,
}: Props) {
  const [mode, setMode] = useState<"auto" | "text" | "html">("auto");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<
    (ChatTurn & {
      parts?: ResponsePart[];
      incomplete?: boolean;
      cards?: CardProposal[];
    })[]
  >([]);
  const [headers, setHeaders] = useState<{id:string;title:string}[]>([]);
  const [chatId, setChatId] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historySearch, setHistorySearch] = useState("");
  const [sidebarOpen,setSidebarOpen] = useState(() => window.innerWidth >= 1000);
  useEffect(() => { if (sideMode) setSidebarOpen(false); }, [sideMode]);
  const gameKey = game.gameKey || game.gameId || game.title;
  async function refreshHeaders() {
    const {data,error} = await supabase.from("user_chat_headers").select("id,title").eq("game_key",gameKey).order("updated_at",{ascending:false});
    if(error) throw error;
    setHeaders(data || []);
    return data || [];
  }
  async function openChat(id:string) {
    setLoadingHistory(true);
    try {
      const {data,error} = await supabase.from("user_chat_lines").select("role,content,parts,cards,incomplete").eq("chat_id",id).order("id",{ascending:true});
      if(error) throw error;
      setMessages((data || []).map(row => ({...row,parts:row.parts || undefined,cards:row.cards || undefined})));
      setChatId(id);
    } catch { setError("Unable to load chat history."); }
    finally { setLoadingHistory(false); }
  }
  useEffect(() => {
    setChatId(""); setMessages([]); setLoadingHistory(true);
    void refreshHeaders().then(rows => rows[0] ? openChat(rows[0].id) : setLoadingHistory(false)).catch(() => {setError("Unable to load chat history.");setLoadingHistory(false);});
  }, [gameKey]);
  async function saveLine(id:string, line:ChatTurn & {parts?:ResponsePart[];cards?:CardProposal[];incomplete?:boolean}) {
    const {error} = await supabase.from("user_chat_lines").insert({chat_id:id,...line});
    if(error) throw error;
    const {error:headerError} = await supabase.from("user_chat_headers").update({updated_at:new Date().toISOString()}).eq("id",id);
    if(headerError) throw headerError;
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);
  async function send(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || active.current || loadingHistory) return;
    const controller = new AbortController();
    active.current = controller;
    const conversation: ChatTurn[] = [
      ...messages.map(({ role, content }) => ({ role, content })),
      { role: "user", content },
    ];
    setMessages((previous) => [...previous, { role: "user", content }]);
    setDraft("");
    setBusy(true);
    setError("");
    try {
      let id = chatId;
      if (!id) {
        const {data,error} = await supabase.from("user_chat_headers").insert({game_key:gameKey,game_title:game.title,title:content.slice(0,100)}).select("id").single();
        if(error || !data) throw new Error("Unable to create chat history.");
        id = data.id;
        setChatId(id);
      }
      await saveLine(id,{role:"user",content});
      await refreshHeaders();
      const answer = await askAboutGame(game, conversation, controller.signal, mode);
      if (!controller.signal.aborted) {
        const line = {role:"assistant" as const,content:answer.text,parts:answer.parts,cards:answer.cards,incomplete:answer.incomplete};
        setMessages((previous) => [
          ...previous,
          {
            role: "assistant",
            content: answer.text,
            parts: answer.parts,
            incomplete: answer.incomplete,
            cards: answer.cards,
          },
        ]);
        try { await saveLine(id,line); await refreshHeaders(); }
        catch { setError("Answer received, but chat history could not be saved."); }
      }
    } catch (caught) {
      if (!controller.signal.aborted) {
        setError(
          caught instanceof Error ? caught.message : "Unable to send message.",
        );
        setDraft(content);
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  function stop() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setError("Request stopped. You can send another message.");
  }
  return (
    <aside className="game-chat" hidden={hidden} aria-label="Game chat">
      <div className={`kev-chat-shell ${sidebarOpen ? "history-open" : "history-closed"}`}>
      <button type="button" className="kev-chat-scrim" aria-label="Hide history" tabIndex={sidebarOpen ? 0 : -1} onClick={()=>setSidebarOpen(false)} />
      <nav className="kev-chat-sidebar" aria-hidden={!sidebarOpen} inert={!sidebarOpen} aria-label="Conversation history">
        <div className="kev-chat-brand"><strong>KevAI</strong><button type="button" aria-label="Hide history" onClick={()=>setSidebarOpen(false)}>‹</button></div>
        <button type="button" className="kev-new-chat" disabled={busy || loadingHistory} onClick={()=>{setChatId("");setMessages([]);setDraft("");setError("");if(sideMode || window.innerWidth<1000)setSidebarOpen(false);}}>＋ New chat</button>
        <input aria-label="Search chats" placeholder="Search chats" value={historySearch} onChange={e=>setHistorySearch(e.target.value)} />
        <p className="eyebrow">YOUR CHATS</p>
        <div className="kev-history-list">
        {headers.filter(h=>h.title.toLowerCase().includes(historySearch.toLowerCase())).map(h=><button type="button" key={h.id} aria-current={h.id===chatId?"true":undefined} disabled={busy || loadingHistory} onClick={()=>{void openChat(h.id);if(sideMode || window.innerWidth<1000)setSidebarOpen(false);}} title={h.title}>{h.title}</button>)}
        {!headers.length && <small>No conversations yet</small>}
        </div>
      </nav>
      <section className="kev-chat-main">
      <header className="kev-chat-top">
        <button type="button" className="kev-icon-button" aria-label="Toggle chat history" aria-expanded={sidebarOpen} onClick={()=>setSidebarOpen(v=>!v)}>☰</button>
        <div className="kev-chat-title"><strong>KevAI</strong><small>{gameTitle}</small></div>
        <button type="button" className="kev-icon-button" aria-label={sideMode ? "Expand chat" : "Dock chat on right"} title={sideMode ? "Expand chat" : "Dock chat on right"} onClick={onToggleLayout}>{sideMode ? "⛶" : "◫"}</button>
        <button ref={closeButtonRef} className="chat-close" aria-label="Minimise chat" title="Minimise chat" onClick={onClose}>−</button>
      </header>
      <div ref={log} className="chat-messages" role="log" aria-live="polite">
        {!messages.length && !loadingHistory && <div className="chat-intro">
          <span aria-hidden="true">✦</span>
          <h3>What would you like to know?</h3>
          <p>
            Ask about injuries, lineups, or the latest team news. Web search is
            available for current information, with clickable sources.
          </p>
          <div className="chat-prompt-hints">{["Compare both teams","Show player statistics","Create a matchup dashboard"].map(hint=><button key={hint} type="button" className="secondary" onClick={()=>{setDraft(hint);setMode("html");}}>{hint}</button>)}</div>
        </div>}
        {loadingHistory && <p role="status" className="chat-progress">Loading conversation…</p>}
        {messages.map((message, index) => (
          <div className={`chat-message ${message.role}`} key={index}>
            <span>{message.role === "user" ? "You" : "KevAI"}</span>
            {message.parts?.length ? (
              <ChatAnswer parts={message.parts} />
            ) : (
              message.content
            )}
            {message.cards?.map((proposal) => (
              <CardPreview
                key={proposal.id}
                proposal={proposal}
                game={game}
                onSaved={onCardSaved}
              />
            ))}
            {message.incomplete && <small>Response may be incomplete.</small>}
          </div>
        ))}
        {busy && (
          <p role="status" className="chat-progress">
            Researching your question…
          </p>
        )}
      </div>
      <form className="chat-composer" onSubmit={send}>
        <div className="kev-composer-box">
        <textarea id="game-message" aria-label="Your message" rows={2} maxLength={4000} placeholder="Ask anything about this game…" value={draft} onChange={event=>setDraft(event.target.value)} />
        <div className="kev-composer-toolbar">
          <select aria-label="Response format" value={mode} disabled={busy} onChange={event=>setMode(event.target.value as typeof mode)}>
            <option value="auto">Auto</option><option value="text">Text only</option><option value="html">HTML card</option>
          </select>
          {busy ? <button type="button" className="kev-send" aria-label="Stop response" onClick={stop}>■</button> : <button className="kev-send" disabled={loadingHistory || !draft.trim()} type="submit" aria-label="Send message">↑</button>}
        </div>
        </div>
        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
        <p>
          Messages are sent to OpenAI. Sources may change; verify important
          updates.
        </p>
      </form>
      </section>
      </div>
    </aside>
  );
}
