export const statuses = [
  "SAVED",
  "APPLIED",
  "INTERVIEWING",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type Status = (typeof statuses)[number];
export type User = { email: string; id: string };
export type Draft = {
  company: string;
  jobTitle: string;
  status: Status;
  appliedOn: string | null;
  jobDescription: string | null;
};
export type Job = Draft & { id: string; createdAt: string; updatedAt: string };
export type Skill = { id: string; name: string };
export type Analysis = {
  id: string;
  applicationId: string;
  summary: string;
  requiredSkills: string[];
  matchedSkills: string[];
  missingSkills: string[];
  isStale: boolean;
  analyzedAt: string;
};
export type Stats = { total: number; byStatus: Record<Status, number> };
export type Page = {
  items: Job[];
  total: number;
  page: number;
  pageSize: number;
};
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public fields?: Record<string, string[]>,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch("/api/v1/" + path, {
    method,
    signal,
    credentials: "same-origin",
    cache: "no-store",
    ...(data !== undefined
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    const error = body?.error;
    throw new ApiError(
      error?.code ?? "NETWORK_ERROR",
      error?.message ?? "Unable to complete the request.",
      error?.fields,
    );
  }
  return body;
}
export const label = (s: Status) => s[0] + s.slice(1).toLowerCase();
export const dateOnly = (s: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(s + "T00:00:00Z"));
