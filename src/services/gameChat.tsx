import { validateCard, type CardProposal } from "../types/informationCards";
import {
  createChatGPTClient,
  responseParts,
  responseText,
} from "../api/chatgpt";
import { ApiError } from "../api/http";
import { supabaseConfig } from "../config";
import { auth } from "./auth";
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}
export interface GameContext {
  gameId?: string;
  gameKey?: string;
  title: string;
  startsAt: string;
  venue: string;
}
const client = createChatGPTClient({
  endpoint: `${supabaseConfig.url}/functions/v1/game-chat`,
  getAccessToken: auth.getAccessToken,
});
export async function askAboutGame(
  game: GameContext,
  conversation: ChatTurn[],
  signal?: AbortSignal,
  responseMode: "auto" | "text" | "html" = "auto",
) {
  try {
    const response = await client.respond(
      {
        game,
        responseMode,
        supportsDataCards: true,
        input: conversation
          .slice(-11)
          .map((turn, index, turns) => ({
            ...turn,
            content: turn.content.slice(
              0,
              index === turns.length - 1 ? 4000 : 1400,
            ),
          })),
      },
      signal,
    );
    const cards: CardProposal[] =
      response.status === "incomplete"
        ? []
        : response.output
            .filter(
              (item) =>
                item.type === "function_call" &&
                (item.name === "propose_information_card" || item.name === "create_html_card"),
            )
            .slice(0, 3)
            .map((item) => ({
              id: createCardId(),
              card: parseCard(item.name, item.arguments || "{}"),
            }));
    const text =
      responseText(response) ||
      (cards.length
        ? "Here’s a card preview. Review it and click Yes to add it to this game."
        : "");
    if (!text.trim())
      throw new Error("The AI returned no answer. Please try again.");
    return {
      text,
      cards,
      parts: responseParts(response),
      incomplete: response.status === "incomplete",
    };
  } catch (error) {
    if (error instanceof ApiError) {
      const data = error.data as { error?: unknown } | undefined;
      throw new Error(
        typeof data?.error === "string"
          ? data.error
          : "Unable to connect to chat. Please try again.",
      );
    }
    throw error;
  }
}

function parseCard(name: string | undefined, args: string) {
  const value = JSON.parse(args);
  if (name !== "create_html_card") return validateCard(value);
  return validateCard({title: value.title, body: "", sources: value.sources, images: [], table: null, graph: null, html: {markup: value.html, css: value.css, height: value.height}});
}

// UUID v4 using secure random bytes, including on HTTP origins.
function createCardId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join("-");
}

