import { afterEach, describe, expect, it, vi } from "vitest";
import { Api } from "../src/app/api";

// A browser whose vault was deleted (or whose session was revoked) gets 401: it must sign out, not show a blank page.
describe("server sign-out", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "unauthorized" }), { status })));

  it("calls onUnauthorized on a 401 to a signed-in call", async () => {
    answer(401); const gone = vi.fn();
    await expect(new Api("http://x", () => "tok", gone).call("GET", "/v1/vault")).rejects.toMatchObject({ status: 401 });
    expect(gone).toHaveBeenCalledOnce();
  });

  it("ignores 401 without a token or on unauthenticated calls, and other errors", async () => {
    const gone = vi.fn();
    answer(401);
    await new Api("http://x", () => null, gone).call("GET", "/v1/vault").catch(() => {});
    await new Api("http://x", () => "tok", gone).call("POST", "/v1/link/sessions", {}, {}, false).catch(() => {});
    answer(403);
    await new Api("http://x", () => "tok", gone).call("GET", "/v1/vault").catch(() => {});
    expect(gone).not.toHaveBeenCalled();
  });
});
