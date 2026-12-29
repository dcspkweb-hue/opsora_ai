/**
 * Hears and speaks voice messages. Worker only: the keys never reach the web app.
 * - Speaking: EasyVoice first (EASYVOICE_API_KEY, an OpenAI-style text-to-speech service), ElevenLabs when it fails.
 * - Hearing voice messages and live calls: ElevenLabs only.
 */
import { VOICES } from "./rules";

const API = "https://api.elevenlabs.io/v1";
const EASYVOICE = "https://easyvoice.ae/api/v1/audio/speech";
/** The AI can send voice messages. */
export const voiceReady = () => !!process.env.EASYVOICE_API_KEY || !!process.env.ELEVENLABS_API_KEY;
/** The AI can understand voice messages. */
export const listenReady = () => !!process.env.ELEVENLABS_API_KEY;
/** The AI can talk in live calls. */
export const callVoiceReady = () => !!process.env.ELEVENLABS_API_KEY;
export type Sound = { mime: string; data: Uint8Array<ArrayBuffer> };

/** The free plan allows only a few requests at once, so a refused one is tried again. */
async function send(url: string, init: () => RequestInit) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: "POST", signal: AbortSignal.timeout(25_000), ...init() });
    if (res.status !== 429 || attempt === 2) return res;
    await new Promise((done) => setTimeout(done, 1500 * (attempt + 1)));
  }
}

/** The words of a voice message, or null when it could not be understood. */
export async function listen(sound: Uint8Array<ArrayBuffer>, mime: string): Promise<string | null> {
  try {
    const res = await send(`${API}/speech-to-text`, () => {
      const form = new FormData();
      form.set("model_id", "scribe_v2");
      form.set("tag_audio_events", "false");
      form.set("file", new Blob([sound], { type: mime }), "voice");
      return { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY! }, body: form };
    });
    if (!res.ok) return null;
    const { text = "" } = (await res.json()) as { text?: string };
    return text.trim().slice(0, 2000) || null;
  } catch {
    return null;
  }
}

/** EasyVoice: MP3 in the voice set by EASYVOICE_VOICE (a free key may only use "nova"). */
async function easyVoice(text: string): Promise<Sound | null> {
  try {
    const res = await send(EASYVOICE, () => ({
      headers: { authorization: `Bearer ${process.env.EASYVOICE_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "tts-1", voice: process.env.EASYVOICE_VOICE || "nova", input: text.slice(0, 1000), response_format: "mp3" }),
    }));
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("audio/")) return null;
    const data = new Uint8Array(await res.arrayBuffer());
    return data.length > 1000 ? { mime: type.split(";")[0] || "audio/mpeg", data } : null;
  } catch {
    return null;
  }
}

/** A voice message, or null. EasyVoice gives MP3; ElevenLabs gives Ogg Opus, the format of WhatsApp voice notes. */
export async function speak(text: string, voice: string): Promise<Sound | null> {
  if (process.env.EASYVOICE_API_KEY) {
    const sound = await easyVoice(text);
    if (sound || !process.env.ELEVENLABS_API_KEY) return sound;
  }
  // The fast model does not know Urdu, Persian, Pashto, Bengali, Punjabi or Malayalam.
  const model = /[\u0679\u067E\u0686\u0688\u0691\u0698\u06A9\u06AF\u06BA\u06BE\u06C1\u06CC\u06D2\u067C\u0685\u0689\u0693\u069A\u06D0\u06CD]|[\u0980-\u09FF\u0A00-\u0A7F\u0D00-\u0D7F]/.test(text) ? "eleven_v3" : "eleven_flash_v2_5";
  try {
    const res = await send(`${API}/text-to-speech/${VOICES[voice] ?? VOICES["Calm female"]}?output_format=opus_48000_32`, () => ({
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "content-type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 1000), model_id: model }),
    }));
    if (!res.ok) return null;
    return { mime: "audio/ogg; codecs=opus", data: new Uint8Array(await res.arrayBuffer()) };
  } catch {
    return null;
  }
}
