import { afterEach, expect, test, vi } from "vitest";

import { getOverview, post } from "./api";

const validOverview = {
  connections: [],
  keys: [],
  requests: [],
  devices: [],
  limits: [],
  aliases: [],
  paths: [],
  pins: [],
  credentials: [],
  features: [],
  policy: {},
  today: {},
  month: {},
  at_ms: 1,
};

function mockFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response>,
) {
  const fn = vi.fn(handler);
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("getOverview issues same-origin no-store GET with UI header", async () => {
  const fetchMock = mockFetch(() => Response.json(validOverview));

  const result = await getOverview();

  expect(result).toEqual(validOverview);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe("/admin/api/ui/overview");
  expect(init?.method).toBe("GET");
  expect(init?.cache).toBe("no-store");
  expect(init?.mode).toBe("same-origin");
  expect(init?.redirect).toBe("error");
  expect(init?.signal).toBeInstanceOf(AbortSignal);
  expect((init!.headers as Record<string, string>)["X-Vamp-UI"]).toBe("1");
});

test("getOverview rejects invalid response shape", async () => {
  mockFetch(() => Response.json({ ...validOverview, at_ms: "not-a-number" }));

  await expect(getOverview()).rejects.toThrow("invalid overview response");
});

test("post sends JSON body with content type and UI header", async () => {
  const fetchMock = mockFetch(() => Response.json({ ok: true }));

  const result = await post<{ ok: boolean }>("do_thing", { foo: 1 });

  expect(result).toEqual({ ok: true });
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe("/admin/api/ui/do_thing");
  expect(init?.method).toBe("POST");
  expect(init?.body).toBe(JSON.stringify({ foo: 1 }));
  const headers = init!.headers as Record<string, string>;
  expect(headers["Content-Type"]).toBe("application/json");
  expect(headers["X-Vamp-UI"]).toBe("1");
  expect(init?.cache).toBe("no-store");
  expect(init?.mode).toBe("same-origin");
});

test("post surfaces API error message from body", async () => {
  mockFetch(
    () =>
      new Response(JSON.stringify({ error: "boom" }), {
        status: 500,
        statusText: "Internal Server Error",
        headers: { "Content-Type": "application/json" },
      }),
  );

  await expect(post("broken", {})).rejects.toThrow("boom");
});

test("post falls back to status text when error body is not JSON", async () => {
  mockFetch(() => new Response("nope", { status: 418, statusText: "I'm a teapot" }));

  await expect(post("teapot", {})).rejects.toThrow("418 I'm a teapot");
});

test("post returns parsed successful response body", async () => {
  mockFetch(() => Response.json({ value: 42 }));

  await expect(post("get_value", {})).resolves.toEqual({ value: 42 });
});

test("getOverview forwards abort signal to fetch", async () => {
  const controller = new AbortController();
  let captured: AbortSignal | undefined;
  mockFetch((_url, init) => {
    captured = init?.signal ?? undefined;
    return Response.json(validOverview);
  });

  const promise = getOverview(controller.signal);
  controller.abort();

  await expect(promise).resolves.toEqual(validOverview);
  expect(captured).toBeInstanceOf(AbortSignal);
  expect(captured).not.toBe(controller.signal);
});
