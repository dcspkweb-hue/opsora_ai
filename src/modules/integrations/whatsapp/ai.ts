/** Writes WhatsApp answers with free language models (Groq first when it has a key, then OpenRouter's free models). */

/** OpenRouter's free router picks whichever free model has room, so it goes first; named models are a fallback. */
const ROUTER = "openrouter/free";
const FREE_MODELS = [ROUTER, "google/gemma-4-31b-it:free", "z-ai/glm-5.3:free"];
/** Free models are often rate-limited for a moment: the router is asked again this many times. */
const ROUTER_TRIES = 3;
const GROQ_MODEL = "openai/gpt-oss-120b";
/**
 * The owner chose to let OpenRouter use free models that may keep or train on prompts: with "deny" almost
 * none are left and the few that are stay rate-limited. WHATSAPP_AI_PRIVATE=1 asks for private models only.
 */
const PRIVATE = process.env.WHATSAPP_AI_PRIVATE === "1";

/** Only free models, whatever the environment says, so the WhatsApp AI can't run up a bill. */
function models(): { provider: "groq" | "openrouter"; model: string }[] {
  const configured = (process.env.OPENROUTER_MODELS ?? process.env.OPENROUTER_MODEL ?? "").split(",").map((m) => m.trim()).filter((m) => m.endsWith(":free") || m === "openrouter/free");
  return [
    ...(process.env.GROQ_API_KEY ? [{ provider: "groq" as const, model: GROQ_MODEL }] : []),
    ...(process.env.OPENROUTER_API_KEY
      ? [...new Set([...configured, ...FREE_MODELS])].flatMap((model) => Array.from({ length: model === ROUTER ? ROUTER_TRIES : 1 }, () => ({ provider: "openrouter" as const, model })))
      : []),
  ];
}
export const aiReady = () => models().length > 0;

export type Turn = { role: "system" | "user" | "assistant"; content: string };
/** Why no model answered. A person reads this. */
export class AiDown extends Error {}

/** Busy models are left alone for a minute, so the next message does not wait for them again. */
const restUntil = new Map<string, number>();

/** The first good answer, trying each model in turn. Returns the text and which model wrote it. */
export async function complete(messages: Turn[], budgetMs = 60_000): Promise<{ text: string; model: string; ms: number }> {
  const began = Date.now();
  const list = models().sort((a, b) => (restUntil.get(a.model) ?? 0) - (restUntil.get(b.model) ?? 0));
  if (!list.length) throw new AiDown("the AI service is not connected yet");
  for (const [i, { provider, model }] of list.entries()) {
    // A second try of the same model waits a moment, so a short rate limit can pass.
    if (i > 0 && list[i - 1].model === model) await new Promise((r) => setTimeout(r, 1500));
    const left = budgetMs - (Date.now() - began);
    if (left < 3000) break;
    try {
      const groq = provider === "groq";
      const res = await fetch(groq ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(Math.min(25_000, left)),
        headers: {
          authorization: `Bearer ${groq ? process.env.GROQ_API_KEY : process.env.OPENROUTER_API_KEY}`,
          "content-type": "application/json",
          ...(groq ? {} : { "HTTP-Referer": process.env.APP_URL ?? "https://opsora.ai", "X-Title": "Opsora AI WhatsApp" }),
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.3,
          ...(groq ? { max_completion_tokens: 900, reasoning_effort: "low", include_reasoning: false } : { max_tokens: 900, reasoning: { effort: "low", exclude: true }, provider: { data_collection: PRIVATE ? "deny" : "allow" } }),
        }),
      });
      const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string | null } }[] } | null;
      const text = (data?.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
      if (res.ok && text) return { text, model: `${provider}:${model}`, ms: Date.now() - began };
      // The router is never rested: each call may land on a different free model.
      if (model !== ROUTER) restUntil.set(model, Date.now() + ([401, 402, 404].includes(res.status) ? 600_000 : 60_000));
    } catch {
      if (model !== ROUTER) restUntil.set(model, Date.now() + 60_000);
    }
  }
  throw new AiDown(Date.now() - began >= budgetMs - 3000 ? "the AI took too long" : "the AI is busy at the moment");
}
