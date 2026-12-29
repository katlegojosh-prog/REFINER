import { describe, expect, it, vi } from "vitest";

import { HELPER, HELPER_SYSTEM_PROMPT, askHelper } from "./helper";

function reply(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })) as unknown as typeof fetch;
}

describe("askHelper", () => {
  it("sends only the question and the fixed prompt, and returns the answer", async () => {
    const fetcher = reply({
      choices: [{ message: { content: "  Open Add, then scan the barcode.  " } }],
    });

    await expect(askHelper("How do I add milk?", fetcher)).resolves.toBe(
      "Open Add, then scan the barcode.",
    );

    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0] as [string, RequestInit];
    expect(url).toBe(HELPER.baseUrl);
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body)) as {
      model: string;
      stream: boolean;
      messages: { role: string; content: string }[];
    };
    expect(body.model).toBe(HELPER.model);
    expect(body.stream).toBe(false);
    expect(body.messages).toEqual([
      { role: "system", content: HELPER_SYSTEM_PROMPT },
      { role: "user", content: "How do I add milk?" },
    ]);
  });

  it("throws one plain error when the request fails", async () => {
    await expect(askHelper("Hello", reply({}, 503))).rejects.toThrow(
      "The free helper did not answer.",
    );
  });

  it("treats an empty answer as no answer", async () => {
    await expect(
      askHelper("Hello", reply({ choices: [{ message: { content: "  " } }] })),
    ).rejects.toThrow("The free helper did not answer.");
  });

  it("gives up when the service hangs past the time limit", async () => {
    // Real fetch rejects when its signal aborts. The fake does the same.
    const hanging = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("Timed out", "AbortError")),
          );
        }),
    ) as unknown as typeof fetch;

    await expect(askHelper("Hello", hanging, 10)).rejects.toThrow(
      "The free helper did not answer.",
    );
  });
});
