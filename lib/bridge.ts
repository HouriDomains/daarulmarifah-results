import { mergeSheetSubjects, parseConfig, serializeConfig, type PortalConfig } from "./portal";

/**
 * The staff portal saves into the school spreadsheet through a small Apps Script
 * web app (see google-apps-script/Code.gs). These helpers talk to it.
 */

export class BridgeNotConfigured extends Error {}
export class BridgeError extends Error {}

function bridgeUrl(): string {
  return process.env.PORTAL_BRIDGE_URL?.trim() ?? "";
}

export function bridgeConfigured(): boolean {
  return Boolean(bridgeUrl());
}

async function callBridge<T>(payload: Record<string, unknown>, fresh: boolean): Promise<T> {
  const url = bridgeUrl();
  if (!url) throw new BridgeNotConfigured("The portal storage is not connected yet.");
  const secret = process.env.PORTAL_BRIDGE_SECRET?.trim() ?? "";

  const init: RequestInit & { next?: { revalidate: number } } = {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ secret, ...payload }),
    redirect: "follow",
  };
  if (fresh) init.cache = "no-store";
  else init.next = { revalidate: 15 };

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new BridgeError("Could not reach the portal storage.");
  }
  if (!res.ok) throw new BridgeError(`Portal storage returned an error (${res.status}).`);

  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BridgeError("Portal storage returned an invalid response.");
  }
  const error = (data as { error?: unknown })?.error;
  if (error) throw new BridgeError(String(error));
  return data as T;
}

function toTextRows(rows: unknown): string[][] {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) =>
    Array.isArray(row)
      ? row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))
      : []
  );
}

export type PortalSnapshot = {
  config: PortalConfig | null;
  sheet: string[][];
  /** Tab name the sheet values came from. */
  tab: string;
  /** All session tabs in the workbook (the Portal tab is left out). */
  tabs: string[];
};

export async function readConfig(fresh = true): Promise<PortalConfig | null> {
  const data = await callBridge<{ config?: unknown }>({ action: "readConfig" }, fresh);
  return parseConfig(toTextRows(data.config));
}

export async function readSheet(
  sheet: string | null | undefined,
  fresh = true
): Promise<{ values: string[][]; tab: string; tabs: string[] }> {
  const data = await callBridge<{ sheet?: unknown; tab?: unknown; tabs?: unknown }>(
    { action: "readSheet", sheet: sheet ?? "" },
    fresh
  );
  return {
    values: toTextRows(data.sheet),
    tab: String(data.tab ?? ""),
    tabs: Array.isArray(data.tabs) ? data.tabs.map((name) => String(name)) : [],
  };
}

/** Config plus one session sheet. `sheet` overrides the saved current session tab. */
export async function readPortal(
  fresh = true,
  sheet?: string | null
): Promise<PortalSnapshot> {
  const config = await readConfig(fresh);
  const wanted = sheet ?? config?.settings.sheet ?? "";
  const { values, tab, tabs } = await readSheet(wanted, fresh);
  if (config) mergeSheetSubjects(config, values);
  return { config, sheet: values, tab, tabs };
}

export async function saveConfig(config: PortalConfig): Promise<void> {
  await callBridge({ action: "writeConfig", rows: serializeConfig(config) }, true);
}

export async function updateSheetCells(
  sheet: string,
  updates: { a1: string; value: string }[]
): Promise<void> {
  if (updates.length === 0) return;
  await callBridge({ action: "updateCells", sheet, updates }, true);
}

export async function appendSheetHeaders(sheet: string, headers: string[]): Promise<void> {
  if (headers.length === 0) return;
  await callBridge({ action: "appendHeaders", sheet, headers }, true);
}

export async function createSheet(name: string, rows: string[][]): Promise<string> {
  const data = await callBridge<{ tab?: unknown }>(
    { action: "createSheet", name, rows },
    true
  );
  return String(data.tab ?? name);
}

export async function appendSheetRows(sheet: string, rows: string[][]): Promise<void> {
  if (rows.length === 0) return;
  await callBridge({ action: "appendRows", sheet, rows }, true);
}

export async function renameSheet(from: string, to: string): Promise<void> {
  await callBridge({ action: "renameSheet", from, to }, true);
}

export async function deleteSheet(name: string): Promise<void> {
  await callBridge({ action: "deleteSheet", name }, true);
}
