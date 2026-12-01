import { getAccessToken } from "../utils/cookies";
import { refreshAccessToken } from "../services/api";

export interface TokenItem {
  id: string;
  name: string;
  created_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  daily_request_quota: number | null;
  usage: {
    date: string;
    requests: number;
    remaining: number | null;
    resets_at: string;
  };
}
export interface TokenPage {
  items: TokenItem[];
  next_cursor: string | null;
}
export interface TokenCreation {
  token: string;
  item: TokenItem;
}

const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const utcTimestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/.test(value) &&
  Number.isFinite(Date.parse(value));
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const quota = (value: unknown): value is number | null =>
  value === null || (count(value) && value >= 1 && value <= 2147483647);

function tokenItem(value: unknown): value is TokenItem {
  if (!record(value) || !record(value.usage)) return false;
  const usage = value.usage;
  return (
    uuid(value.id) &&
    typeof value.name === "string" &&
    Array.from(value.name.trim()).length >= 1 &&
    Array.from(value.name).length <= 80 &&
    !Array.from(value.name).some(
      (char) =>
        char.charCodeAt(0) < 32 ||
        (char.charCodeAt(0) >= 127 && char.charCodeAt(0) <= 159),
    ) &&
    utcTimestamp(value.created_at) &&
    (value.expires_at === null || utcTimestamp(value.expires_at)) &&
    (value.revoked_at === null || utcTimestamp(value.revoked_at)) &&
    quota(value.daily_request_quota) &&
    typeof usage.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(usage.date) &&
    utcTimestamp(`${usage.date}T00:00:00Z`) &&
    count(usage.requests) &&
    (value.daily_request_quota === null
      ? usage.remaining === null
      : count(usage.remaining) &&
        usage.remaining <= value.daily_request_quota) &&
    utcTimestamp(usage.resets_at)
  );
}

function validResponse(value: unknown, method: string): boolean {
  if (!record(value)) return false;
  if (method === "POST")
    return (
      typeof value.token === "string" &&
      /^vllm_[A-Za-z0-9_-]{43}$/.test(value.token) &&
      tokenItem(value.item)
    );
  return (
    Array.isArray(value.items) &&
    value.items.length <= 50 &&
    value.items.every(tokenItem) &&
    (value.next_cursor === null || uuid(value.next_cursor))
  );
}

// Only a definite authentication rejection permits replay, never a network failure.
export async function tokenRequest<T>(
  path: string,
  method: string,
  valid: () => boolean | Promise<boolean>,
  body?: unknown,
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!(await valid())) throw new Error("Identity changed");
    const jwt = getAccessToken();
    if (!jwt || jwt.startsWith("vllm_")) throw new Error("JWT required");
    const response = await fetch(`/api/tokens${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!(await valid())) throw new Error("Identity changed");
    if (response.status === 401 && attempt === 0) {
      await refreshAccessToken();
      continue;
    }
    if (
      response.status !==
      (method === "POST" ? 201 : method === "DELETE" ? 204 : 200)
    )
      throw new Error("Token request failed");
    if (response.status === 204) return undefined as T;
    const data: unknown = await response.json();
    if (!validResponse(data, method)) throw new Error("Invalid token response");
    if (!(await valid())) throw new Error("Identity changed");
    return data as T;
  }
  throw new Error("Authentication failed");
}
