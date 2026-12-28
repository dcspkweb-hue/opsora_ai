/**
 * The voice of live calls: one private ElevenLabs agent that hears, thinks and speaks. It is set up by itself, holds no
 * company data, and keeps nothing: what it needs for a call is given to it for that call only. Worker only.
 * Free-plan friendly: the Flash v2.5 voice model and ElevenLabs' fast Gemini Flash model.
 */
import { createHash } from "node:crypto";
import { VOICES } from "./rules";

const API = "https://api.elevenlabs.io/v1/convai";
const NAME = "Opsora AI WhatsApp calls";
/** The service's own hard stop. Each company's shorter limit is kept by the worker. */
export const MAX_CALL_SECONDS = 600;
export type LiveTool = { name: string; description: string; parameters: object };
/** Why there is no voice. The user reads this. */
export class NoVoice extends Error {}

async function api<T>(path: string, method = "GET", body?: object): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "", "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (!res) throw new NoVoice("The voice service did not answer");
  if (res.ok) return (await res.json().catch(() => ({}))) as T;
  const detail = ((await res.json().catch(() => null)) as { detail?: { message?: string } } | null)?.detail?.message;
  throw new NoVoice(`The voice service refused (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
}

export const liveTools: LiveTool[] = [
  {
    name: "hand_over",
    description: "Leave a note so that a person calls back. Use it when you do not know, for complaints, payments, negotiation, legal or HR questions, or when the caller asks for a person. Then tell the caller that the team will call back.",
    parameters: { type: "object", properties: { reason: { type: "string", description: "Short, in English: what the team has to do, with the time the caller wants to be called" } }, required: ["reason"] },
  },
  {
    name: "stop_contacting",
    description: "The caller does not want to be called or written to any more. Then say sorry, say goodbye and hang up.",
    parameters: { type: "object", properties: {}, required: [] },
  },
];

export const callAgent = () => ({
  name: NAME,
  conversation_config: {
    agent: {
      // Filled in for each call. Overriding the first message itself is refused there.
      first_message: "{{greeting}}",
      language: process.env.ELEVENLABS_CALL_LANGUAGE || "en",
      dynamic_variables: { dynamic_variable_placeholders: { greeting: "Hello, how can I help you?" } },
      prompt: {
        prompt: "You are a business assistant on a phone call.",
        llm: process.env.ELEVENLABS_CALL_LLM || "gemini-2.5-flash",
        temperature: 0.3,
        tools: liveTools
          .map((t) => ({ type: "client", name: t.name, description: t.description, parameters: t.parameters, expects_response: true, response_timeout_secs: 15 }) as object)
          .concat({ type: "system", name: "end_call", description: "Hang up. Use it after you both said goodbye, or when nobody is there.", params: { system_tool_type: "end_call" } }),
      },
    },
    tts: { voice_id: VOICES["Calm female"], model_id: "eleven_flash_v2_5", agent_output_audio_format: "pcm_16000" },
    asr: { user_input_audio_format: "pcm_16000" },
    turn: { turn_timeout: 8, silence_end_call_timeout: 40 },
    conversation: {
      max_duration_seconds: MAX_CALL_SECONDS,
      client_events: ["conversation_initiation_metadata", "ping", "audio", "interruption", "user_transcript", "agent_response", "agent_response_correction", "client_tool_call", "client_error"],
    },
  },
  platform_settings: {
    auth: { enable_auth: true },
    // Opsora keeps the conversation, so the service should not.
    privacy: { record_voice: false, retention_days: 1 },
    overrides: { conversation_config_override: { agent: { prompt: { prompt: true } }, tts: { voice_id: true } } },
  },
});

const ready = new Map<string, Promise<string>>();
/** Finds the agent with this name, brings it up to date or makes it. */
export function agentId(wanted = callAgent()) {
  const tag = `v-${createHash("sha256").update(JSON.stringify(wanted)).digest("hex").slice(0, 12)}`;
  const now =
    ready.get(tag) ??
    (async () => {
      const { agents } = await api<{ agents: { agent_id: string; name: string; tags?: string[] }[] }>(`/agents?search=${encodeURIComponent(wanted.name)}&page_size=30`);
      const old = agents.find((a) => a.name === wanted.name);
      if (old?.tags?.includes(tag)) return old.agent_id;
      if (old) await api(`/agents/${old.agent_id}`, "PATCH", { ...wanted, tags: [tag] });
      const id = old?.agent_id ?? (await api<{ agent_id: string }>("/agents/create", "POST", { ...wanted, tags: [tag] })).agent_id;
      // New settings are not known everywhere at once.
      await new Promise((done) => setTimeout(done, 9000));
      return id;
    })().catch((e) => {
      ready.delete(tag);
      throw e;
    });
  ready.set(tag, now);
  return now;
}
/** A link for one conversation, valid for some minutes. */
export const signedUrl = async () => (await api<{ signed_url: string }>(`/conversation/get-signed-url?agent_id=${await agentId()}`)).signed_url;
const forget = (conversationId: string) => api(`/conversations/${conversationId}`, "DELETE").catch(() => {});

type Ended = { status: string; analysis?: { transcript_summary?: string } | null };
/** The service's own summary of a finished conversation. Then everything about it is deleted there. */
export async function takeSummary(conversationId: string, wait = 3000): Promise<string> {
  let found: Ended | null = null;
  try {
    for (let i = 0; i < 10; i++) {
      await new Promise((done) => setTimeout(done, wait));
      found = await api<Ended>(`/conversations/${conversationId}`);
      if (found.status === "done" || found.status === "failed") break;
    }
  } catch {
    /* The conversation itself is already saved in Opsora. */
  }
  await forget(conversationId);
  return found?.analysis?.transcript_summary?.trim().slice(0, 1500) ?? "";
}
