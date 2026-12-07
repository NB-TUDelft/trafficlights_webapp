// SPDX-License-Identifier: AGPL-3.0-or-later

import { ArrowRight } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { InstallGuideDialog } from "@/components/InstallGuideDialog";
import {
  detectInstallPlatform,
  type InstallPlatform,
  isStandaloneDisplay,
  pwaInstallStore,
  resolveShowInstall,
} from "@/lib/pwaInstall";

const ARROW_SIZE = 15;
const TOAST_DURATION_MS = 2600;
const APP_NAME = "Traffic Lights";

interface InstallGuideContextValue {
  showInstall: boolean;
  openGuide: () => void;
}

const InstallGuideContext = createContext<InstallGuideContextValue | null>(null);

export function useInstallGuide(): InstallGuideContextValue {
  const ctx = useContext(InstallGuideContext);
  if (ctx) {
    return ctx;
  }
  return {
    showInstall: !isStandaloneDisplay(),
    openGuide: () => undefined,
  };
}

function useInstallToast(
  installCount: number,
  onInstalled: () => void,
  initialToast: string | null,
): { toast: string | null; showToast: (message: string) => void } {
  const [toast, setToast] = useState<string | null>(initialToast);
  const seenInstallCount = useRef(installCount);

  useEffect(() => {
    if (installCount > seenInstallCount.current) {
      seenInstallCount.current = installCount;
      onInstalled();
      setToast(`${APP_NAME} installed!`);
    }
  }, [installCount, onInstalled]);

  useEffect(() => {
    if (toast === null) {
      return;
    }
    const timer = globalThis.setTimeout(() => setToast(null), TOAST_DURATION_MS);
    return () => globalThis.clearTimeout(timer);
  }, [toast]);

  return { toast, showToast: setToast };
}

export interface InstallGuideProviderProps {
  children: ReactNode;
  /** Initial dialog state for deterministic SSR tests. */
  initialOpen?: boolean;
  /** Initial toast message for deterministic SSR tests. */
  initialToast?: string | null;
}

export function InstallGuideProvider({
  children,
  initialOpen = false,
  initialToast = null,
}: Readonly<InstallGuideProviderProps>) {
  const snapshot = useSyncExternalStore(
    pwaInstallStore.subscribe,
    pwaInstallStore.getSnapshot,
    pwaInstallStore.getServerSnapshot,
  );
  const [open, setOpen] = useState(initialOpen);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");

  useEffect(() => {
    pwaInstallStore.init();
  }, []);

  const closeGuide = useCallback(() => setOpen(false), []);
  const { toast, showToast } = useInstallToast(snapshot.installCount, closeGuide, initialToast);

  const openGuide = useCallback(() => {
    setPlatform(detectInstallPlatform());
    setOpen(true);
  }, []);

  const handleNativeInstall = useCallback(async () => {
    const result = await pwaInstallStore.promptNativeInstall();
    if (result === "unavailable") {
      return false;
    }
    if (result === "accepted") {
      showToast(`Installing ${APP_NAME}…`);
    }
    return true;
  }, [showToast]);

  const value = useMemo<InstallGuideContextValue>(
    () => ({ showInstall: resolveShowInstall(snapshot), openGuide }),
    [openGuide, snapshot],
  );

  return (
    <InstallGuideContext.Provider value={value}>
      {children}
      {open ? (
        <InstallGuideDialog
          initialPlatform={platform}
          canPromptNative={snapshot.canPromptNative}
          onNativeInstall={handleNativeInstall}
          onClose={closeGuide}
        />
      ) : null}
      {toast === null ? null : <output className="install-toast">{toast}</output>}
    </InstallGuideContext.Provider>
  );
}

export function InstallBanner() {
  const { showInstall, openGuide } = useInstallGuide();
  if (!showInstall) {
    return null;
  }
  return (
    <button type="button" className="install-banner" onClick={openGuide}>
      <span className="install-banner-copy">
        <span className="install-banner-title">Install {APP_NAME} App</span>
        <span className="install-banner-sub">
          Add to your device for instant launch &amp; full-screen access
        </span>
      </span>
      <span className="install-banner-cta">
        Guide <ArrowRight size={ARROW_SIZE} aria-hidden="true" />
      </span>
    </button>
  );
}

export function InstallFooterButton() {
  const { showInstall, openGuide } = useInstallGuide();
  if (!showInstall) {
    return null;
  }
  return (
    <>
      <span aria-hidden="true"> · </span>
      <button type="button" className="footer-install-btn" onClick={openGuide}>
        Install App
      </button>
    </>
  );
}
