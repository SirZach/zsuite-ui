import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { AppShell, Badge, Money, StatTile, Wordmark } from "../src/react/index.ts";
import { unregisterDom } from "./dom.ts";

// Testing Library binds screen to the global document when it loads, so load it after dom.ts.
const { cleanup, render, screen } = await import("@testing-library/react");

afterEach(cleanup);
afterAll(unregisterDom);

describe("Wordmark", () => {
  test("is one image named in lowercase, with a cut Z for every z", () => {
    render(<Wordmark name="subplanz" />);
    const mark = screen.getByRole("img", { name: "subplanz" });
    expect(mark.getAttribute("data-slot")).toBe("zs-wordmark");
    expect(mark.querySelectorAll("svg")).toHaveLength(1);
    expect(mark.textContent).toBe("subplan");
    expect(mark.lastElementChild?.tagName.toLowerCase()).toBe("svg");
  });

  test("passes size and muted tone through as data attributes", () => {
    render(<Wordmark name="zbay" size="lg" tone="muted" />);
    const mark = screen.getByRole("img", { name: "zbay" });
    expect(mark.getAttribute("data-size")).toBe("lg");
    expect(mark.getAttribute("data-tone")).toBe("muted");
  });
});

describe("Money", () => {
  test("formats with grouping, two decimals and a leading minus sign", () => {
    render(<Money value={-1204.18} />);
    const money = screen.getByText("-1,204.18");
    expect(money.getAttribute("data-slot")).toBe("zs-money");
    expect(money.hasAttribute("data-negative")).toBe(true);
  });

  test("marks zero so it reads muted", () => {
    render(<Money value={0} />);
    expect(screen.getByText("0.00").hasAttribute("data-zero")).toBe(true);
  });

  test("formats a currency when one is given", () => {
    render(<Money value={42.8} currency="USD" />);
    expect(screen.getByText("$42.80")).toBeTruthy();
  });

  test.each([
    ["pending", "pending"],
    ["unfunded", "unfunded"],
    ["overspent", "overspent"],
  ] as const)("state %s hatches the figure and names the state for screen readers", (state, word) => {
    const { container } = render(<Money value={-62.48} state={state} />);
    const money = container.querySelector('[data-slot="zs-money"]')!;
    expect(money.getAttribute("data-hatch")).toBe(state);
    expect(money.querySelector('[data-slot="zs-sr-only"]')?.textContent).toBe(`, ${word}`);
  });

  test("has no hatch without a state", () => {
    const { container } = render(<Money value={13.67} />);
    expect(container.querySelector("[data-hatch]")).toBeNull();
  });
});

describe("Badge", () => {
  test("warning, danger, success and info carry a default icon", () => {
    for (const tone of ["warning", "danger", "success", "info"] as const) {
      const { container } = render(<Badge tone={tone}>status</Badge>);
      const badge = container.querySelector('[data-slot="zs-badge"]')!;
      expect(badge.getAttribute("data-tone")).toBe(tone);
      expect(badge.querySelector("svg")).not.toBeNull();
      cleanup();
    }
  });

  test("neutral and accent need no icon", () => {
    const { container } = render(<Badge tone="accent">ready</Badge>);
    expect(container.querySelector("svg")).toBeNull();
  });
});

describe("StatTile", () => {
  test("renders label, value and a worded trend in a card", () => {
    const { container } = render(
      <StatTile label="Drafts" value="14" delta="5 ready to list" trend="up" accent />,
    );
    const card = container.querySelector('[data-slot="zs-card"]')!;
    expect(card.hasAttribute("data-accent")).toBe(true);
    expect(card.querySelector('[data-slot="zs-stat-value"]')?.textContent).toBe("14");
    expect(card.querySelector('[data-slot="zs-stat-delta"]')?.getAttribute("data-trend")).toBe("up");
    expect(screen.getByText("5 ready to list")).toBeTruthy();
  });
});

describe("AppShell", () => {
  const apps = [
    { name: "znab", href: "/znab" },
    { name: "zbay", href: "/zbay" },
    { name: "subplanz", href: "/subplanz" },
  ];

  test("brands the sidebar with the current app and marks it current in the switcher", () => {
    render(
      <AppShell app="zbay" apps={apps} density="comfortable" nav={<a data-slot="zs-nav-item" href="/" aria-current="page">Dashboard</a>}>
        <p>content</p>
      </AppShell>,
    );
    const switcher = screen.getByRole("navigation", { name: "zsuite apps" });
    const current = switcher.querySelector('[aria-current="page"]')!;
    expect(current.getAttribute("href")).toBe("/zbay");
    expect(current.querySelector('[data-slot="zs-wordmark"]')?.getAttribute("data-tone")).toBeNull();
    const others = switcher.querySelectorAll('[data-slot="zs-app-link"]:not([aria-current])');
    expect(others).toHaveLength(2);
    for (const link of others) {
      expect(link.querySelector('[data-slot="zs-wordmark"]')?.getAttribute("data-tone")).toBe("muted");
    }
    expect(screen.getByRole("main").textContent).toBe("content");
  });

  test("sets the density and marks the current nav item", () => {
    const { container } = render(
      <AppShell app="znab" density="compact" nav={<a data-slot="zs-nav-item" href="/budget" aria-current="page">Budget</a>}>
        <p>grid</p>
      </AppShell>,
    );
    expect(container.querySelector('[data-slot="zs-shell"]')?.getAttribute("data-density")).toBe("compact");
    expect(screen.getByRole("link", { name: "Budget" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("navigation", { name: "zsuite apps" })).toBeNull();
  });
});
