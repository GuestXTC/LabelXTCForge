import { getCredential } from "./credentialStore";
import { serverApiBase } from "./printReach";

/** The token the print routes already use; one server, one bearer. */
const SERVER_TOKEN_CRED = "server-token";

const ANSWER_MS = 20_000;

export type TemplateStatus = "draft" | "approved" | "archived";

export interface TemplateSummary {
  id: string;
  name: string;
  folder: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  status: TemplateStatus;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateVersionSummary {
  id: string;
  templateId: string;
  version: number;
  note: string | null;
  author: string | null;
  sha256: string;
  createdAt: string;
}

export interface TemplateDetail {
  template: TemplateSummary;
  current: TemplateVersionSummary & { designFile: unknown };
}

/**
 * Why a call did not land. `no_server` is this build having no server at all
 * (the desktop shell), which is a different message from a server out of reach.
 */
export type TemplateFailure =
  | { kind: "no_server" }
  | { kind: "unauthorized" }
  | { kind: "unreachable" }
  | { kind: "error"; message: string };

export type TemplateResult<T> = { kind: "ok"; value: T } | TemplateFailure;

const UNEXPECTED: TemplateFailure = { kind: "error", message: "unexpected answer from the server" };

async function authorization(): Promise<Record<string, string>> {
  const token = await getCredential(SERVER_TOKEN_CRED);
  if (!token) return {};
  try {
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

/** Reads the server's ToolError message, so the drawer can say what a 409 was about. */
async function failureOf(res: Response): Promise<TemplateFailure> {
  if (res.status === 401) return { kind: "unauthorized" };
  const text = await res.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null && "errors" in body) {
      const errors = (body as { errors: unknown }).errors;
      if (Array.isArray(errors) && typeof errors[0] === "string") return { kind: "error", message: errors[0] };
    }
  } catch {
    // Not the ToolError shape; the status alone has to do.
  }
  return { kind: "error", message: `HTTP ${res.status}` };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<TemplateResult<T>> {
  if (serverApiBase === undefined) return { kind: "no_server" };
  let res: Response;
  try {
    res = await fetch(`${serverApiBase}${path}`, {
      ...init,
      headers: { ...init.headers, ...(await authorization()) },
      signal: AbortSignal.timeout(ANSWER_MS),
    });
  } catch {
    return { kind: "unreachable" };
  }
  if (!res.ok) return failureOf(res);
  try {
    return { kind: "ok", value: (await res.json()) as T };
  } catch {
    return UNEXPECTED;
  }
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function listTemplates(filter: { folder?: string; q?: string } = {}): Promise<TemplateResult<TemplateSummary[]>> {
  const query = new URLSearchParams();
  if (filter.folder) query.set("folder", filter.folder);
  if (filter.q) query.set("q", filter.q);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await request<{ templates: TemplateSummary[] }>(`/templates${suffix}`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.templates } : result;
}

export const getTemplate = (id: string): Promise<TemplateResult<TemplateDetail>> =>
  request<TemplateDetail>(`/templates/${encodeURIComponent(id)}`);

export const listTemplateVersions = async (id: string): Promise<TemplateResult<TemplateVersionSummary[]>> => {
  const result = await request<{ versions: TemplateVersionSummary[] }>(`/templates/${encodeURIComponent(id)}/versions`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.versions } : result;
};

export interface NewTemplateInput {
  name: string;
  folder?: string;
  designFile: unknown;
  note?: string;
  author?: string;
}

export const createTemplate = (input: NewTemplateInput): Promise<TemplateResult<TemplateSummary>> =>
  request<TemplateSummary>("/templates", jsonInit("POST", input));

export const addTemplateVersion = (
  id: string,
  input: { designFile: unknown; note?: string; author?: string },
): Promise<TemplateResult<TemplateVersionSummary>> =>
  request<TemplateVersionSummary>(`/templates/${encodeURIComponent(id)}/versions`, jsonInit("POST", input));

export const rollbackTemplate = (id: string, version: number): Promise<TemplateResult<TemplateVersionSummary>> =>
  request<TemplateVersionSummary>(`/templates/${encodeURIComponent(id)}/rollback/${version}`, { method: "POST" });

export const publishTemplate = (id: string): Promise<TemplateResult<TemplateSummary>> =>
  request<TemplateSummary>(`/templates/${encodeURIComponent(id)}/publish`, { method: "POST" });

export const archiveTemplate = (id: string): Promise<TemplateResult<TemplateSummary>> =>
  request<TemplateSummary>(`/templates/${encodeURIComponent(id)}`, { method: "DELETE" });

/** The line a failure shows; the drawer prints it as-is. */
export function failureText(failure: TemplateFailure, t: TemplateStrings): string {
  switch (failure.kind) {
    case "no_server":
      return t.noServer;
    case "unauthorized":
      return t.unauthorized;
    case "unreachable":
      return t.unreachable;
    case "error":
      return failure.message;
  }
}

/** The drawer's own labels, handed in so the component stays dictionary-free. */
export interface TemplateStrings {
  noServer: string;
  unauthorized: string;
  unreachable: string;
}
