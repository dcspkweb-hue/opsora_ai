"use client";

import { useState } from "react";

/**
 * Local state that starts from server data and follows it when the server
 * sends fresh data (a background `router.refresh()`), so lists update on
 * screen without the user reloading. Local edits work as before until the
 * next refresh brings the saved version back from the server.
 */
export function useServerState<T>(serverValue: T) {
  const [value, setValue] = useState(serverValue);
  const [lastServerValue, setLastServerValue] = useState(serverValue);

  // React's "adjust state when a prop changes" pattern: runs during render, no extra paint.
  if (serverValue !== lastServerValue) {
    setLastServerValue(serverValue);
    setValue(serverValue);
  }

  return [value, setValue] as const;
}
