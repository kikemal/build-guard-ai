import { afterEach, describe, expect, it, vi } from "vitest";

const API_BASE = "http://localhost:3000";

class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = (await response.json()) as { code?: string; message?: string };
    throw new ApiError(
      response.status,
      body.code ?? "http_error",
      body.message ?? response.statusText
    );
  }
  return (await response.json()) as T;
}

describe("dashboard apiFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns typed JSON on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => ({ id: "p1", name: "Tower" }),
      })
    );

    const result = await apiFetch<{ id: string; name: string }>("/projects/p1");
    expect(result.id).toBe("p1");
    expect(result.name).toBe("Tower");
  });

  it("throws ApiError on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
        json: async () => ({ code: "project_not_found", message: "missing" }),
      })
    );

    await expect(apiFetch("/projects/x")).rejects.toBeInstanceOf(ApiError);
  });
});
