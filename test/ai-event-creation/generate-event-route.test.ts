import { describe, expect, test, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";

const clerk = vi.hoisted(() => ({ auth: vi.fn() }));

vi.mock("@clerk/nextjs/server", () => ({ auth: clerk.auth }));

import { POST } from "../../app/api/generate-event/route";

const fetchMock = vi.fn();

// Each test acts as a distinct user so the per-user request window never
// carries over between cases.
beforeEach(() => {
  clerk.auth.mockResolvedValue({ userId: crypto.randomUUID() });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const validPayload = {
  title: "React 19 Meetup",
  description: "A meetup about React 19.",
  category: "tech",
  suggestedCapacity: 50,
  suggestedTicketType: "free",
};

function request(body: unknown) {
  return new NextRequest("http://localhost/api/generate-event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function modelReply(content: string) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

describe("AC-002: stable server contract", () => {
  beforeEach(() => {
    process.env.CLOD_API_KEY = "test-key";
    fetchMock.mockReset();
  });

  test("AC-002: a missing prompt returns 400 with an error", async () => {
    const res = await POST(request({}));

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ error: "Prompt is required" });
  });

  test("AC-002: an unauthenticated request is rejected", async () => {
    clerk.auth.mockResolvedValueOnce({ userId: null });

    const res = await POST(request({ prompt: "A React meetup" }));

    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("AC-002: an oversized prompt is rejected before calling the provider", async () => {
    const res = await POST(request({ prompt: "x".repeat(501) }));

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("AC-002: a valid prompt returns the generated JSON shape", async () => {
    fetchMock.mockResolvedValue(modelReply(JSON.stringify(validPayload)));

    const res = await POST(request({ prompt: "A React meetup" }));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(validPayload);
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.clod.io/v1/chat/completions");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toMatchObject({
      messages: [{ role: "user", content: expect.stringContaining("A React meetup") }],
      response_format: { type: "json_object" },
    });
  });
});

describe("AC-003: provider key stays server-side", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    process.env.CLOD_API_KEY = "test-key";
  });

  test("AC-003: a missing key produces a clear server error and leaks no key", async () => {
    delete process.env.CLOD_API_KEY;

    const res = await POST(request({ prompt: "A React meetup" }));
    const body = await res.text();

    expect(res.status).toBe(500);
    expect(body).toContain("CLOD_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body).not.toContain("test-key");
  });

  test("AC-003: with a key configured, the key never appears in the response", async () => {
    process.env.CLOD_API_KEY = "sk-super-secret";
    fetchMock.mockResolvedValue(modelReply(JSON.stringify(validPayload)));

    const res = await POST(request({ prompt: "A React meetup" }));
    const body = await res.text();

    expect(body).not.toContain("sk-super-secret");
    expect(body).not.toContain("CLOD_API_KEY");
  });
});

describe("AC-005: failing safely on the server", () => {
  beforeEach(() => {
    process.env.CLOD_API_KEY = "test-key";
    fetchMock.mockReset();
  });

  test("AC-005: a provider failure returns 500 instead of crashing", async () => {
    fetchMock.mockRejectedValue(new Error("provider down"));

    const res = await POST(request({ prompt: "A React meetup" }));

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({
      error: expect.stringContaining("provider down"),
    });
  });

  test("AC-005: a provider error response surfaces its message", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "invalid_api_key" } }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await POST(request({ prompt: "A React meetup" }));

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({
      error: expect.stringContaining("invalid_api_key"),
    });
  });

  test("AC-005: malformed model JSON returns 500", async () => {
    fetchMock.mockResolvedValue(modelReply("not-json"));

    const res = await POST(request({ prompt: "A React meetup" }));

    expect(res.status).toBe(500);
  });
});