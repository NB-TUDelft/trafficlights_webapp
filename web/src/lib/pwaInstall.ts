// SPDX-License-Identifier: AGPL-3.0-or-later

export type InstallPlatform = "ios" | "android" | "mac" | "desktop";

export const INSTALL_PLATFORMS: readonly InstallPlatform[] = ["ios", "android", "mac", "desktop"];

const IOS_UA_PATTERN = /iphone|ipad|ipod/u;
const NON_SAFARI_MAC_PATTERN = /chrome|crios|edg|fxios|opr|firefox/u;
const STEP_FORWARD = 1;
const STEP_BACKWARD = -1;
const FIRST_TAB_INDEX = 0;

export interface InstallPromptOutcome {
  outcome: "accepted" | "dismissed";
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallPromptOutcome>;
}

export interface InstallGuideSnapshot {
  isStandalone: boolean;
  isInstalled: boolean;
  canPromptNative: boolean;
  installCount: number;
}

export interface MediaQueryLike {
  matches: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface InstallWindowLike {
  matchMedia?: (query: string) => MediaQueryLike;
  navigator?: {
    userAgent?: string;
    standalone?: boolean;
  };
  addEventListener: (type: string, listener: (event: Event) => void) => void;
  removeEventListener: (type: string, listener: (event: Event) => void) => void;
}

export type NativeInstallResult = "accepted" | "dismissed" | "unavailable";

export function detectInstallPlatform(userAgent?: string, hasTouch?: boolean): InstallPlatform {
  const rawUa = userAgent ?? (typeof navigator === "undefined" ? "" : (navigator.userAgent ?? ""));
  const ua = rawUa.toLowerCase();
  const touchCapable = hasTouch ?? (typeof document !== "undefined" && "ontouchend" in document);

  if (IOS_UA_PATTERN.test(ua) || (ua.includes("macintosh") && touchCapable)) {
    return "ios";
  }
  if (ua.includes("android")) {
    return "android";
  }
  const isMacSafari =
    ua.includes("macintosh") && ua.includes("safari") && !NON_SAFARI_MAC_PATTERN.test(ua);
  if (isMacSafari) {
    return "mac";
  }
  return "desktop";
}

export function isStandaloneDisplay(
  win?: Pick<InstallWindowLike, "matchMedia" | "navigator">,
): boolean {
  const target = win ?? (typeof globalThis.window === "undefined" ? undefined : globalThis.window);
  if (!target) {
    return false;
  }
  try {
    const mediaStandalone = target.matchMedia?.("(display-mode: standalone)")?.matches === true;
    const nav = target.navigator as { standalone?: boolean } | undefined;
    return mediaStandalone || nav?.standalone === true;
  } catch {
    return false;
  }
}

export function shouldShowNativeInstall(
  platform: InstallPlatform,
  canPromptNative: boolean,
): boolean {
  return platform === "android" || (platform === "desktop" && canPromptNative);
}

export function nextPlatformTab(current: InstallPlatform, key: string): InstallPlatform | null {
  const index = INSTALL_PLATFORMS.indexOf(current);
  if (index === -1) {
    return null;
  }
  const count = INSTALL_PLATFORMS.length;
  if (key === "ArrowRight") {
    return INSTALL_PLATFORMS[(index + STEP_FORWARD) % count];
  }
  if (key === "ArrowLeft") {
    return INSTALL_PLATFORMS[(index + count + STEP_BACKWARD) % count];
  }
  if (key === "Home") {
    return INSTALL_PLATFORMS[FIRST_TAB_INDEX];
  }
  if (key === "End") {
    return INSTALL_PLATFORMS[count - STEP_FORWARD];
  }
  return null;
}

export function resolveShowInstall(
  snapshot: Pick<InstallGuideSnapshot, "isStandalone" | "isInstalled">,
): boolean {
  return !(snapshot.isStandalone || snapshot.isInstalled);
}

export function handleTabKeyNavigation(
  current: InstallPlatform,
  key: string,
  onSelect: (platform: InstallPlatform) => void,
  focusTab: (platform: InstallPlatform) => void,
): boolean {
  const next = nextPlatformTab(current, key);
  if (!next) {
    return false;
  }
  onSelect(next);
  focusTab(next);
  return true;
}

export async function runNativeInstallAction(
  onNativeInstall: () => Promise<boolean>,
  onUnavailable: () => void,
): Promise<void> {
  try {
    const triggered = await onNativeInstall();
    if (!triggered) {
      onUnavailable();
    }
  } catch {
    onUnavailable();
  }
}

function isBeforeInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  const candidate = event as Partial<BeforeInstallPromptEvent>;
  return typeof candidate.prompt === "function" && candidate.userChoice instanceof Promise;
}

function snapshotsEqual(a: InstallGuideSnapshot, b: InstallGuideSnapshot): boolean {
  return (
    a.isStandalone === b.isStandalone &&
    a.isInstalled === b.isInstalled &&
    a.canPromptNative === b.canPromptNative &&
    a.installCount === b.installCount
  );
}

interface ListenerHandlers {
  onBeforeInstallPrompt: (event: BeforeInstallPromptEvent) => void;
  onAppInstalled: () => void;
  onDisplayModeChange: () => void;
}

function attachWindowListeners(target: InstallWindowLike, handlers: ListenerHandlers): () => void {
  const handlePrompt = (event: Event) => {
    if (!isBeforeInstallPromptEvent(event)) {
      return;
    }
    event.preventDefault();
    handlers.onBeforeInstallPrompt(event);
  };
  const mediaQuery = target.matchMedia?.("(display-mode: standalone)");
  target.addEventListener("beforeinstallprompt", handlePrompt);
  target.addEventListener("appinstalled", handlers.onAppInstalled);
  mediaQuery?.addEventListener?.("change", handlers.onDisplayModeChange);
  return () => {
    target.removeEventListener("beforeinstallprompt", handlePrompt);
    target.removeEventListener("appinstalled", handlers.onAppInstalled);
    mediaQuery?.removeEventListener?.("change", handlers.onDisplayModeChange);
  };
}

export interface PwaInstallStore {
  init: (win?: InstallWindowLike) => () => void;
  getSnapshot: () => InstallGuideSnapshot;
  getServerSnapshot: () => InstallGuideSnapshot;
  subscribe: (listener: () => void) => () => void;
  promptNativeInstall: () => Promise<NativeInstallResult>;
}

const SERVER_SNAPSHOT: InstallGuideSnapshot = {
  isStandalone: false,
  isInstalled: false,
  canPromptNative: false,
  installCount: 0,
};

async function runInstallPrompt(
  promptEvent: BeforeInstallPromptEvent,
): Promise<NativeInstallResult> {
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    return choice.outcome === "accepted" ? "accepted" : "dismissed";
  } catch {
    return "dismissed";
  }
}

interface StoreState {
  listeners: Set<() => void>;
  deferredPrompt: BeforeInstallPromptEvent | null;
  cleanupListeners: (() => void) | null;
  snapshot: InstallGuideSnapshot;
}

function emitSnapshot(state: StoreState, next: InstallGuideSnapshot): void {
  if (snapshotsEqual(next, state.snapshot)) {
    return;
  }
  state.snapshot = next;
  for (const listener of state.listeners) {
    listener();
  }
}

function initStore(state: StoreState, win?: InstallWindowLike): () => void {
  const target = win ?? (typeof globalThis.window === "undefined" ? undefined : globalThis.window);
  if (!target) {
    return () => undefined;
  }
  if (state.cleanupListeners !== null) {
    return state.cleanupListeners;
  }
  emitSnapshot(state, { ...state.snapshot, isStandalone: isStandaloneDisplay(target) });
  const detach = attachWindowListeners(target, {
    onBeforeInstallPrompt: (event) => {
      state.deferredPrompt = event;
      emitSnapshot(state, { ...state.snapshot, canPromptNative: true });
    },
    onAppInstalled: () => {
      state.deferredPrompt = null;
      emitSnapshot(state, {
        ...state.snapshot,
        isInstalled: true,
        canPromptNative: false,
        installCount: state.snapshot.installCount + STEP_FORWARD,
      });
    },
    onDisplayModeChange: () => {
      emitSnapshot(state, { ...state.snapshot, isStandalone: isStandaloneDisplay(target) });
    },
  });
  state.cleanupListeners = () => {
    detach();
    state.cleanupListeners = null;
  };
  return state.cleanupListeners;
}

export function createPwaInstallStore(): PwaInstallStore {
  const state: StoreState = {
    listeners: new Set<() => void>(),
    deferredPrompt: null,
    cleanupListeners: null,
    snapshot: { ...SERVER_SNAPSHOT },
  };

  function promptNativeInstall(): Promise<NativeInstallResult> {
    if (!state.deferredPrompt) {
      return Promise.resolve("unavailable");
    }
    const promptEvent = state.deferredPrompt;
    state.deferredPrompt = null;
    emitSnapshot(state, { ...state.snapshot, canPromptNative: false });
    return runInstallPrompt(promptEvent);
  }

  return {
    init: (win) => initStore(state, win),
    getSnapshot: () => state.snapshot,
    getServerSnapshot: () => SERVER_SNAPSHOT,
    subscribe: (listener) => {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    promptNativeInstall,
  };
}

export const pwaInstallStore = createPwaInstallStore();

export function initPwaInstallListener(): () => void {
  return pwaInstallStore.init();
}
