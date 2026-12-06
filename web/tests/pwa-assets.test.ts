// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = resolve(import.meta.dirname, "..");
const PUBLIC_DIR = resolve(WEB_ROOT, "public");
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_COLOR_RGB = 2;

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

interface WebManifest {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: ManifestIcon[];
}

function readPngHeader(relativePath: string): {
  validSignature: boolean;
  chunkType: string;
  width: number;
  height: number;
  colorType: number;
} {
  const bytes = readFileSync(resolve(PUBLIC_DIR, relativePath));
  return {
    validSignature: bytes.subarray(0, 8).equals(PNG_SIGNATURE),
    chunkType: bytes.subarray(12, 16).toString("ascii"),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes.readUInt8(25),
  };
}

describe("PWA manifest and icons", () => {
  it("declares explicit id, scope, and raster PNG icons for desktop and mobile install", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(PUBLIC_DIR, "manifest.webmanifest"), "utf8"),
    ) as WebManifest;

    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");

    const byKey = new Map(manifest.icons.map((icon) => [`${icon.sizes}:${icon.purpose}`, icon]));
    expect(byKey.get("192x192:any")?.type).toBe("image/png");
    expect(byKey.get("512x512:any")?.type).toBe("image/png");
    expect(byKey.get("512x512:maskable")?.type).toBe("image/png");

    // Android WebAPK generation fails or degrades when an SVG uses sizes="any".
    expect(manifest.icons.some((icon) => icon.sizes === "any")).toBe(false);

    for (const icon of manifest.icons) {
      expect(icon.src.startsWith("/")).toBe(true);
      const [expectedWidth, expectedHeight] = icon.sizes.split("x").map(Number);
      const header = readPngHeader(icon.src.slice(1));
      expect(header.validSignature).toBe(true);
      expect(header.chunkType).toBe("IHDR");
      expect(header.width).toBe(expectedWidth);
      expect(header.height).toBe(expectedHeight);
      if (icon.purpose === "maskable") {
        expect(header.colorType).toBe(PNG_COLOR_RGB);
      }
    }
  });

  it("ships an opaque 180x180 apple-touch-icon and sized icon.svg", () => {
    const apple = readPngHeader("apple-touch-icon.png");
    expect(apple).toEqual({
      validSignature: true,
      chunkType: "IHDR",
      width: 180,
      height: 180,
      colorType: PNG_COLOR_RGB,
    });

    const svg = readFileSync(resolve(PUBLIC_DIR, "icon.svg"), "utf8");
    expect(svg).toContain('width="128"');
    expect(svg).toContain('height="128"');
  });

  it("links mobile/iOS PWA tags in index.html without blocking pinch zoom", () => {
    const html = readFileSync(resolve(WEB_ROOT, "index.html"), "utf8");
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain(
      '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
    );
    expect(html).toContain(
      '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />',
    );
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Traffic Lights" />');
    expect(html).not.toContain("user-scalable=no");
  });
});
