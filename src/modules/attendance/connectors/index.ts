import type { CloudConnector } from "./types";

/**
 * Registered cloud connectors. None ship yet: each vendor cloud (ZKBio, etc.)
 * needs its API documentation and credentials first. Add one file per vendor
 * implementing CloudConnector and list it here.
 */
export const cloudConnectors: Record<string, CloudConnector> = {};

export function getCloudConnector(id: string): CloudConnector | null {
  return Object.hasOwn(cloudConnectors, id) ? cloudConnectors[id] : null;
}
