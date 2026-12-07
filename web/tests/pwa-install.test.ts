// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from "vitest";
import {
  type BeforeInstallPromptEvent,
  createPwaInstallStore,
  detectInstallPlatform,
  handleTabKeyNavigation,
  type InstallWindowLike,
  isStandaloneDisplay,
  nextPlatformTab,
  resolveShowInstall,
  runNativeInstallAction,
  shouldShowNativeInstall,
} from "@/lib/pwaInstall";

function createFakeWindow(options?: {
  standaloneMedia?: boolean;
  navigatorStandalone?: boolean;
  userAgent?: string;
}) {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  let mediaListener: (() => void) | null = null;
  let mediaMatches = options?.standaloneMedia ?? false;

  const win: InstallWindowLike = {
    navigator: {
      userAgent: options?.userAgent ?? "",
      standalone: options?.navigatorStandalone ?? false,
    },
    matchMedia: () => ({
      get matches() {
        return mediaMatches;
      },
      addEventListener: (_type, listener) => {
        mediaListener = listener;
      },
      removeEventListener: (_type, listener) => {
        if (mediaListener === listener) {
          mediaListener = null;
        }
      },
    }),
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set<(event: Event) => void>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener);
    },
  };

  function dispatch(type: string, event: Event): void {
    for (const listener of listeners.get(type) ?? []) {
      listener(event);
    }
  }

  function setMediaStandalone(matches: boolean): void {
    mediaMatches = matches;
    mediaListener?.();
  }

  return { win, dispatch, setMediaStandalone, listeners };
}

function makePromptEvent(outcome: "accepted" | "dismissed", rejectPrompt = false) {
  let prevented = false;
  const prompt = vi.fn(() =>
    rejectPrompt ? Promise.reject(new Error("prompt failed")) : Promise.resolve(),
  );
  const event = {
    preventDefault: () => {
      prevented = true;
    },
    prompt,
    userChoice: Promise.resolve({ outcome }),
  } as unknown as BeforeInstallPromptEvent;
  return { event, prompt, wasPrevented: () => prevented };
}

describe("detectInstallPlatform", () => {
  it("detects iPhone, iPad, and touch-capable iPadOS Safari as ios", () => {
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
        true,
      ),
    ).toBe("ios");
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
        true,
      ),
    ).toBe("ios");
  });

  it("detects Android browsers as android", () => {
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
        true,
      ),
    ).toBe("android");
  });

  it("detects desktop macOS Safari as mac, and macOS Chrome/Edge/Firefox as desktop", () => {
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
        false,
      ),
    ).toBe("mac");
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        false,
      ),
    ).toBe("desktop");
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
        false,
      ),
    ).toBe("desktop");
  });

  it("defaults Linux and Windows browsers to desktop", () => {
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        false,
      ),
    ).toBe("desktop");
  });
});

describe("isStandaloneDisplay", () => {
  it("returns true for display-mode: standalone or navigator.standalone", () => {
    expect(isStandaloneDisplay(createFakeWindow({ standaloneMedia: true }).win)).toBe(true);
    expect(isStandaloneDisplay(createFakeWindow({ navigatorStandalone: true }).win)).toBe(true);
    expect(isStandaloneDisplay(createFakeWindow().win)).toBe(false);
  });

  it("returns false when matchMedia throws", () => {
    const broken = {
      matchMedia: () => {
        throw new Error("unsupported");
      },
    };
    expect(isStandaloneDisplay(broken)).toBe(false);
  });
});

describe("shouldShowNativeInstall", () => {
  it("always shows on Android, shows on Desktop only with deferred prompt, never on Safari", () => {
    expect(shouldShowNativeInstall("android", false)).toBe(true);
    expect(shouldShowNativeInstall("android", true)).toBe(true);
    expect(shouldShowNativeInstall("desktop", false)).toBe(false);
    expect(shouldShowNativeInstall("desktop", true)).toBe(true);
    expect(shouldShowNativeInstall("ios", true)).toBe(false);
    expect(shouldShowNativeInstall("mac", true)).toBe(false);
  });
});

describe("nextPlatformTab", () => {
  it("wraps left/right and jumps to Home/End", () => {
    expect(nextPlatformTab("ios", "ArrowRight")).toBe("android");
    expect(nextPlatformTab("desktop", "ArrowRight")).toBe("ios");
    expect(nextPlatformTab("ios", "ArrowLeft")).toBe("desktop");
    expect(nextPlatformTab("mac", "Home")).toBe("ios");
    expect(nextPlatformTab("ios", "End")).toBe("desktop");
    expect(nextPlatformTab("ios", "Enter")).toBeNull();
  });

  it("navigates and focuses the next tab on keyboard arrows", () => {
    const selected: string[] = [];
    const focused: string[] = [];
    expect(
      handleTabKeyNavigation(
        "ios",
        "ArrowRight",
        (p) => selected.push(p),
        (p) => focused.push(p),
      ),
    ).toBe(true);
    expect(selected).toEqual(["android"]);
    expect(focused).toEqual(["android"]);
    expect(
      handleTabKeyNavigation(
        "ios",
        "Tab",
        (p) => selected.push(p),
        (p) => focused.push(p),
      ),
    ).toBe(false);
  });
});

describe("resolveShowInstall and runNativeInstallAction", () => {
  it("hides install entry points when standalone or installed", () => {
    expect(resolveShowInstall({ isStandalone: false, isInstalled: false })).toBe(true);
    expect(resolveShowInstall({ isStandalone: true, isInstalled: false })).toBe(false);
    expect(resolveShowInstall({ isStandalone: false, isInstalled: true })).toBe(false);
  });

  it("calls onUnavailable when native install is unavailable or rejects", async () => {
    const onUnavailable = vi.fn();
    await runNativeInstallAction(() => Promise.resolve(true), onUnavailable);
    expect(onUnavailable).not.toHaveBeenCalled();

    await runNativeInstallAction(() => Promise.resolve(false), onUnavailable);
    expect(onUnavailable).toHaveBeenCalledTimes(1);

    await runNativeInstallAction(() => Promise.reject(new Error("boom")), onUnavailable);
    expect(onUnavailable).toHaveBeenCalledTimes(2);
  });
});

describe("createPwaInstallStore", () => {
  it("captures beforeinstallprompt, prompts once, and reacts to appinstalled", async () => {
    const store = createPwaInstallStore();
    const fake = createFakeWindow();
    const changes = vi.fn();
    const unsubscribe = store.subscribe(changes);
    const cleanup = store.init(fake.win);

    expect(store.getSnapshot()).toEqual({
      isStandalone: false,
      isInstalled: false,
      canPromptNative: false,
      installCount: 0,
    });
    expect(await store.promptNativeInstall()).toBe("unavailable");

    fake.dispatch("beforeinstallprompt", new Event("beforeinstallprompt"));
    expect(store.getSnapshot().canPromptNative).toBe(false);

    const accepted = makePromptEvent("accepted");
    fake.dispatch("beforeinstallprompt", accepted.event);
    expect(accepted.wasPrevented()).toBe(true);
    expect(store.getSnapshot().canPromptNative).toBe(true);

    expect(await store.promptNativeInstall()).toBe("accepted");
    expect(accepted.prompt).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().canPromptNative).toBe(false);
    expect(await store.promptNativeInstall()).toBe("unavailable");

    const dismissed = makePromptEvent("dismissed");
    fake.dispatch("beforeinstallprompt", dismissed.event);
    expect(await store.promptNativeInstall()).toBe("dismissed");

    const broken = makePromptEvent("accepted", true);
    fake.dispatch("beforeinstallprompt", broken.event);
    expect(await store.promptNativeInstall()).toBe("dismissed");

    fake.dispatch("appinstalled", new Event("appinstalled"));
    expect(store.getSnapshot().isInstalled).toBe(true);
    expect(store.getSnapshot().installCount).toBe(1);

    fake.setMediaStandalone(true);
    expect(store.getSnapshot().isStandalone).toBe(true);

    expect(changes).toHaveBeenCalled();
    unsubscribe();
    cleanup();
    expect(fake.listeners.get("beforeinstallprompt")?.size).toBe(0);
  });

  it("keeps init idempotent and returns a stable server snapshot", () => {
    const store = createPwaInstallStore();
    const fake = createFakeWindow();
    const cleanupA = store.init(fake.win);
    const cleanupB = store.init(fake.win);
    expect(cleanupA).toBe(cleanupB);
    expect(store.getServerSnapshot()).toEqual({
      isStandalone: false,
      isInstalled: false,
      canPromptNative: false,
      installCount: 0,
    });
    cleanupA();
  });
});
