/** Open the Ora panel from anywhere in the app and ask it something. */
export const ASK_ORA_EVENT = "opsora:ask-ora";

export function askOra(prompt: string) {
  window.dispatchEvent(new CustomEvent(ASK_ORA_EVENT, { detail: { prompt } }));
}
