import { afterEach, describe, expect, it, vi } from "vitest";

import { createErrorLanes, laneFor, statusFromError } from "./errorLanes";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("error lanes", () => {
  it("keeps a background read error in the quiet lane and never the banner", () => {
    const banner = vi.fn();
    const quiet = vi.fn();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const lanes = createErrorLanes({ banner, quiet });
    const error = Object.assign(new Error("permission denied for table users"), {
      code: "42501",
    });

    lanes.background("invites")(error);

    expect(banner).not.toHaveBeenCalled();
    expect(quiet).toHaveBeenCalledWith("invites", true);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("background read failed (invites, 403)"),
    );
    expect(statusFromError(error)).toBe(403);

    lanes.backgroundOk("invites");
    expect(quiet).toHaveBeenLastCalledWith("invites", false);
  });

  it("keeps an action error in the banner lane with its plain line", () => {
    const banner = vi.fn();
    const quiet = vi.fn();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const lanes = createErrorLanes({ banner, quiet });

    lanes.action(new Error("permission denied for table products"));

    expect(banner).toHaveBeenCalledWith(
      "You cannot make this change. Ask the owner to check your role.",
    );
    expect(quiet).not.toHaveBeenCalled();
  });

  it("classifies the two lanes", () => {
    expect(laneFor("background-read")).toBe("quiet");
    expect(laneFor("user-action")).toBe("banner");
  });
});
