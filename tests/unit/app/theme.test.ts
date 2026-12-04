import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";

// Validate the shipped CSS, including aliases, rather than a second palette.
const sources = ["palette", "semantic", "foundations", "framework"].map(
  (name) => readFileSync(resolve("app/theme", `${name}.css`), "utf8"),
);

function tokens(dark: boolean) {
  const values = new Map<string, string>();
  for (const source of sources) {
    for (const [, selector, body] of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selectors = selector.replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (selectors.startsWith("@") || (!dark && selectors === ".dark"))
        continue;
      for (const [, key, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g))
        values.set(key, value.trim());
    }
  }
  function get(name: string, visited: string[] = []): string {
    if (visited.includes(name))
      throw new Error(`Circular theme alias: ${name}`);
    const value = values.get(name);
    if (!value) throw new Error(`Missing theme token: ${name}`);
    return value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, reference: string) =>
      get(reference, [...visited, name]),
    );
  }
  return { values, get };
}

function luminance(hex: string) {
  if (!/^#[\da-f]{6}$/i.test(hex))
    throw new Error(`Expected hex color: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test.each([false, true])("theme aliases resolve with dark=%s", (dark) => {
  const { values, get } = tokens(dark);
  for (const key of values.keys()) expect(get(key), key).not.toMatch(/\bvar\(/);
  expect(get("--primary")).toBe(get("--wykko-action-primary-background"));
  expect(get("--success")).toBe(get("--wykko-status-success-background"));
});

test.each([false, true])("text pairs meet 4.5:1 with dark=%s", (dark) => {
  const { get } = tokens(dark);
  const pairs: [string, string][] = [];
  for (const surface of ["canvas", "card", "popover", "subtle"])
    for (const text of ["primary", "secondary", "muted", "link"])
      pairs.push([`text-${text}`, `surface-${surface}`]);
  for (const action of ["primary", "secondary"]) {
    pairs.push([`action-${action}-foreground`, `action-${action}-background`]);
    pairs.push([
      action === "secondary"
        ? "action-secondary-hover-foreground"
        : `action-${action}-foreground`,
      `action-${action}-hover`,
    ]);
  }
  pairs.push(
    ["action-danger-foreground", "action-danger-background"],
    ["action-danger-background", "surface-card"],
    ["action-danger-hover-foreground", "action-danger-hover"],
  );
  for (const group of [
    "avatar",
    "brand-subtle",
    "nav-active",
    ...["success", "warning", "error", "info", "inactive"].map(
      (tone) => `status-${tone}`,
    ),
    ...["pending", "recorded", "posted"].map((state) => `score-${state}`),
    ...["first", "second", "third", "fourth"].map((place) => `result-${place}`),
  ]) {
    pairs.push([
      `${group}-foreground`,
      group === "brand-subtle" ? group : `${group}-background`,
    ]);
  }
  pairs.push(["nav-foreground", "nav-background"]);
  pairs.push(["nav-foreground", "nav-strip-background"]);
  pairs.push(["nav-foreground", "nav-strip-hover"]);
  for (const text of ["primary", "secondary"])
    pairs.push([`text-${text}`, "action-quiet-hover"]);
  pairs.push(["nav-active-foreground", "nav-hover-background"]);
  pairs.push(["table-header-foreground", "table-header-background"]);
  for (const row of ["background", "alternate", "hover"])
    pairs.push(["table-row-foreground", `table-row-${row}`]);
  for (const [foreground, background] of pairs)
    expect(
      contrast(get(`--wykko-${foreground}`), get(`--wykko-${background}`)),
      `${foreground} on ${background}`,
    ).toBeGreaterThanOrEqual(4.5);
});

test.each([false, true])(
  "controls remain distinguishable with dark=%s",
  (dark) => {
    const { get } = tokens(dark);
    for (const foreground of ["control-border", "control-focus-ring"])
      for (const background of [
        "control-background",
        "surface-card",
        "surface-canvas",
      ])
        expect(
          contrast(get(`--wykko-${foreground}`), get(`--wykko-${background}`)),
          `${foreground} against ${background}`,
        ).toBeGreaterThanOrEqual(3);
  },
);
