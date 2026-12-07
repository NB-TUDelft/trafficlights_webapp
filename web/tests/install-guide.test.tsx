// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, describe, expect, it, vi } from "vitest";
import { Footer } from "@/components/Footer";
import {
  InstallBanner,
  InstallFooterButton,
  InstallGuideProvider,
} from "@/components/InstallGuide";
import { InstallGuideDialog } from "@/components/InstallGuideDialog";
import { HomeView } from "@/pages/HomePage";
import { render, serverInfo } from "./view-fixtures";

const noopClose = () => undefined;
const noopInstall = () => Promise.resolve(false);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("InstallGuideDialog", () => {
  it("renders all 4 platform tabs and Apple iOS steps without the native button", () => {
    const html = render(
      <InstallGuideDialog
        initialPlatform="ios"
        canPromptNative={true}
        onNativeInstall={noopInstall}
        onClose={noopClose}
      />,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Install Traffic Lights App");
    expect(html).toContain("Apple iOS");
    expect(html).toContain("Android");
    expect(html).toContain("Mac Safari");
    expect(html).toContain("Desktop");
    expect(html).toContain("Tap Share in Safari");
    expect(html).toContain("Tap Add to Home Screen");
    expect(html).toContain("Tap Add (top right)");
    expect(html).toContain("I&#x27;ve Installed / Open Traffic Lights");
    expect(html).not.toContain("install-native-btn");
  });

  it("always shows the native button on Android and renders the fallback hint when active", () => {
    const html = render(
      <InstallGuideDialog
        initialPlatform="android"
        canPromptNative={false}
        initialNativeHint={true}
        onNativeInstall={noopInstall}
        onClose={noopClose}
      />,
    );
    expect(html).toContain("install-native-btn");
    expect(html).toContain("Tap the menu (⋮) in Chrome");
    expect(html).toContain("Tap Add to Home screen or Install app");
    expect(html).toContain("Tap Install to confirm");
    expect(html).toContain("Direct install prompt isn&#x27;t active in this browser");
  });

  it("shows Mac Safari steps without the native install CTA", () => {
    const html = render(
      <InstallGuideDialog
        initialPlatform="mac"
        canPromptNative={true}
        onNativeInstall={noopInstall}
        onClose={noopClose}
      />,
    );
    expect(html).toContain("Click File in the top menu bar (or Share)");
    expect(html).toContain("Click Add to Dock…");
    expect(html).toContain("Click Add");
    expect(html).not.toContain("install-native-btn");
  });

  it("shows the native button on Desktop only when a prompt is ready", () => {
    const withoutPrompt = render(
      <InstallGuideDialog
        initialPlatform="desktop"
        canPromptNative={false}
        onNativeInstall={noopInstall}
        onClose={noopClose}
      />,
    );
    const withPrompt = render(
      <InstallGuideDialog
        initialPlatform="desktop"
        canPromptNative={true}
        onNativeInstall={noopInstall}
        onClose={noopClose}
      />,
    );
    expect(withoutPrompt).toContain("Launch Traffic Lights from your desktop or apps");
    expect(withoutPrompt).not.toContain("install-native-btn");
    expect(withPrompt).toContain("install-native-btn");
  });
});

describe("Install entry points", () => {
  it("shows the install banner on HomeView and the Install App button in Footer", () => {
    const home = render(
      <HomeView
        state={{ sessions: [], serverInfo, created: null, error: null }}
        status="open"
        ownSessionIds={new Set()}
      />,
    );
    expect(home).toContain("Install Traffic Lights App");
    expect(home).toContain("Guide");
    expect(home).toContain("Install App");

    const footer = render(<Footer serverInfo={serverInfo} />);
    expect(footer).toContain("Install App");
  });

  it("hides the install banner and footer button in standalone mode", () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: true }),
      navigator: { standalone: false },
    });
    const home = render(
      <HomeView
        state={{ sessions: [], serverInfo, created: null, error: null }}
        status="open"
        ownSessionIds={new Set()}
      />,
    );
    expect(home).not.toContain("Install Traffic Lights App");
    expect(home).not.toContain("Install App");

    const footer = render(<Footer serverInfo={serverInfo} />);
    expect(footer).not.toContain("Install App");
  });

  it("renders dialog and toast inside InstallGuideProvider", () => {
    const html = render(
      <InstallGuideProvider initialOpen={true} initialToast="Traffic Lights installed!">
        <InstallBanner />
        <InstallFooterButton />
      </InstallGuideProvider>,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Install Traffic Lights App");
    expect(html).toContain("Install App");
    expect(html).toContain("Traffic Lights installed!");
  });
});
