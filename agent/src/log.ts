import { redact } from "./signing.js";

/** Timestamped logging. Every line is passed through redact() so keys never reach log files. */
function line(level: string, message: string) {
  return `${new Date().toISOString()} ${level} ${redact(message)}`;
}

export const log = {
  info: (message: string) => console.log(line("INFO ", message)),
  warn: (message: string) => console.warn(line("WARN ", message)),
  error: (message: string) => console.error(line("ERROR", message)),
};

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
