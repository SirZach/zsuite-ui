import type { ReactNode } from "react";
import { Wordmark } from "./Wordmark.tsx";

export type Density = "compact" | "comfortable";

export interface AppShellProps {
  /** The current app's name in lowercase; the sidebar brand is its Wordmark. */
  app: string;
  /** The suite's apps for the switcher, in order. Omit it when the zsuite launcher frames the app. */
  apps?: { name: string; href: string }[];
  /**
   * This app's nav: links with data-slot="zs-nav-item" and aria-current="page" on the current one.
   * A router link works as is, e.g. TanStack Router's Link sets aria-current when active.
   */
  nav: ReactNode;
  density?: Density;
  children: ReactNode;
}

/** The frame every zsuite app shares: a sidebar with the brand, app switcher and nav, then the page. */
export function AppShell({ app, apps, nav, density, children }: AppShellProps) {
  return (
    <div data-slot="zs-shell" data-density={density}>
      <aside data-slot="zs-shell-sidebar">
        <div data-slot="zs-shell-brand">
          <Wordmark name={app} />
        </div>
        {apps && (
          <nav data-slot="zs-app-switcher" aria-label="zsuite apps">
            {apps.map((other) => {
              const current = other.name === app;
              return (
                <a
                  key={other.name}
                  data-slot="zs-app-link"
                  href={other.href}
                  aria-current={current ? "page" : undefined}
                >
                  <Wordmark name={other.name} size="sm" tone={current ? "brand" : "muted"} />
                </a>
              );
            })}
          </nav>
        )}
        <nav data-slot="zs-shell-nav" aria-label={app}>
          {nav}
        </nav>
      </aside>
      <main data-slot="zs-shell-main">{children}</main>
    </div>
  );
}
