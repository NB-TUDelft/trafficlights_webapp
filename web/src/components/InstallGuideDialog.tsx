// SPDX-License-Identifier: AGPL-3.0-or-later

import { Download, Rocket, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { attachOutsideDismiss } from "@/components/TableColorMenu";
import {
  handleTabKeyNavigation,
  INSTALL_PLATFORMS,
  type InstallPlatform,
  runNativeInstallAction,
  shouldShowNativeInstall,
} from "@/lib/pwaInstall";

const ICON_SIZE = 16;
const CLOSE_ICON_SIZE = 18;
const STEP_INDEX_OFFSET = 1;
const APP_NAME = "Traffic Lights";

const TAB_LABELS: Record<InstallPlatform, string> = {
  ios: "Apple iOS",
  android: "Android",
  mac: "Mac Safari",
  desktop: "Desktop",
};

const PLATFORM_STEPS: Record<InstallPlatform, readonly [string, string, string]> = {
  ios: ["Tap Share in Safari", "Tap Add to Home Screen", "Tap Add (top right)"],
  android: [
    "Tap the menu (⋮) in Chrome",
    "Tap Add to Home screen or Install app",
    "Tap Install to confirm",
  ],
  mac: ["Click File in the top menu bar (or Share)", "Click Add to Dock…", "Click Add"],
  desktop: [
    "Click the Install icon in the address bar (Chrome, Brave, or Edge)",
    "Click Install to confirm",
    `Launch ${APP_NAME} from your desktop or apps`,
  ],
};

const NATIVE_UNAVAILABLE_HINT =
  "Direct install prompt isn't active in this browser — open in Chrome on Android or follow the 3 steps below.";

export interface InstallGuideDialogProps {
  initialPlatform: InstallPlatform;
  canPromptNative: boolean;
  onNativeInstall: () => Promise<boolean>;
  onClose: () => void;
  /** Initial hint visibility for deterministic SSR tests. */
  initialNativeHint?: boolean;
}

function useInstallDialogFocus(
  panelRef: { current: HTMLDivElement | null },
  closeRef: { current: HTMLButtonElement | null },
  onClose: () => void,
): void {
  const [opener] = useState(() =>
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );

  useEffect(() => {
    closeRef.current?.focus();
    return () => opener?.focus();
  }, [closeRef, opener]);

  useEffect(
    () =>
      attachOutsideDismiss(
        document,
        (target) => target instanceof Node && panelRef.current?.contains(target) === true,
        onClose,
      ),
    [onClose, panelRef],
  );
}

function InstallTabs({
  activeTab,
  onSelect,
}: Readonly<{
  activeTab: InstallPlatform;
  onSelect: (platform: InstallPlatform) => void;
}>) {
  const tabRefs = useRef<Partial<Record<InstallPlatform, HTMLButtonElement | null>>>({});

  return (
    <div className="install-tabs" role="tablist" aria-label="Select your device">
      {INSTALL_PLATFORMS.map((platform) => {
        const selected = platform === activeTab;
        return (
          <button
            key={platform}
            ref={(el) => {
              tabRefs.current[platform] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="install-tab"
            onClick={() => onSelect(platform)}
            onKeyDown={(event) =>
              handleTabKeyNavigation(platform, event.key, onSelect, (next) =>
                tabRefs.current[next]?.focus(),
              )
            }
          >
            {TAB_LABELS[platform]}
          </button>
        );
      })}
    </div>
  );
}

function InstallStepList({ platform }: Readonly<{ platform: InstallPlatform }>) {
  const steps = PLATFORM_STEPS[platform];
  return (
    <ol className="install-steps" aria-live="polite">
      {steps.map((step, index) => (
        <li key={step} className="install-step">
          <span className="install-step-num" aria-hidden="true">
            {index + STEP_INDEX_OFFSET}
          </span>
          <span className="install-step-text">{step}</span>
        </li>
      ))}
    </ol>
  );
}

export function InstallGuideDialog({
  initialPlatform,
  canPromptNative,
  onNativeInstall,
  onClose,
  initialNativeHint = false,
}: Readonly<InstallGuideDialogProps>) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [activeTab, setActiveTab] = useState<InstallPlatform>(initialPlatform);
  const [showNativeHint, setShowNativeHint] = useState(initialNativeHint);

  useInstallDialogFocus(panelRef, closeRef, onClose);
  const showNativeBox = shouldShowNativeInstall(activeTab, canPromptNative);

  return (
    <div className="modal-backdrop">
      <dialog
        open={true}
        className="modal-dialog install-modal-dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
      >
        <div ref={panelRef} className="install-dialog-card">
          <div className="install-dialog-header">
            <div className="install-header-copy">
              <span className="install-eyebrow">App install</span>
              <h2 id="install-guide-title" className="install-dialog-title">
                Install {APP_NAME} App
              </h2>
            </div>
            <button
              ref={closeRef}
              type="button"
              className="install-close-btn"
              aria-label="Close install guide"
              onClick={onClose}
            >
              <X size={CLOSE_ICON_SIZE} aria-hidden="true" />
            </button>
          </div>
          <div className="install-dialog-body">
            <p className="install-dialog-desc">
              Add {APP_NAME} to your device for instant launch and full-screen access.
            </p>
            <InstallTabs
              activeTab={activeTab}
              onSelect={(platform) => {
                setActiveTab(platform);
                setShowNativeHint(false);
              }}
            />
            {showNativeBox ? (
              <div className="install-native-box">
                <button
                  type="button"
                  className="install-native-btn"
                  onClick={() => {
                    runNativeInstallAction(onNativeInstall, () => setShowNativeHint(true)).catch(
                      () => undefined,
                    );
                  }}
                >
                  <Download size={ICON_SIZE} aria-hidden="true" />
                  <span>Install {APP_NAME} App</span>
                </button>
                {showNativeHint ? (
                  <p className="install-native-hint" role="status">
                    {NATIVE_UNAVAILABLE_HINT}
                  </p>
                ) : null}
              </div>
            ) : null}
            <InstallStepList platform={activeTab} />
            <div className="install-footer-actions">
              <button type="button" className="ghost-button" onClick={onClose}>
                Back
              </button>
              <button type="button" onClick={onClose}>
                <Rocket size={ICON_SIZE} aria-hidden="true" />
                <span>I&apos;ve Installed / Open {APP_NAME}</span>
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
