import { Drawer, DrawerBackdrop, DrawerContent, DrawerTrigger } from "@ui-sdk/react/drawer";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { MenuIcon } from "./icons";
import { Wordmark } from "./Wordmark";

export type Density = "compact" | "comfortable";

/** The CSS breakpoint: narrower than this, the sidebar becomes a top bar and a drawer. */
const DESKTOP = "(min-width: 48rem)";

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
  /** Sidebar content under the brand and switcher, above the nav. */
  header?: ReactNode;
  /** Sidebar content pinned to the bottom. */
  footer?: ReactNode;
  /** The mobile nav drawer's open state, for apps that open or close it themselves. Uncontrolled when omitted. */
  navOpen?: boolean;
  onNavOpenChange?: (open: boolean) => void;
  density?: Density;
  children: ReactNode;
}

/**
 * The frame every zsuite app shares: a sidebar with the brand, app switcher, header, nav and footer,
 * then the page, which scrolls inside zs-shell-main. Below 48rem a top bar replaces the sidebar and
 * its menu button opens the same content in a drawer, rendered a second time while open.
 */
export function AppShell({
  app,
  apps,
  nav,
  header,
  footer,
  navOpen,
  onNavOpenChange,
  density,
  children,
}: AppShellProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = navOpen ?? ownOpen;
  const setOpen = (next: boolean) => {
    if (navOpen === undefined) setOwnOpen(next);
    onNavOpenChange?.(next);
  };

  // The drawer only belongs to narrow screens, so widening past the breakpoint closes it.
  useEffect(() => {
    if (!open || typeof matchMedia !== "function") return;
    const desktop = matchMedia(DESKTOP);
    const onChange = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  });

  const closeOnNavItem = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('[data-slot="zs-nav-item"]')) setOpen(false);
  };

  const sidebar = (
    <>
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
      {header && <div data-slot="zs-shell-header">{header}</div>}
      <nav data-slot="zs-shell-nav" aria-label={app}>
        {nav}
      </nav>
      {footer && <div data-slot="zs-shell-footer">{footer}</div>}
    </>
  );

  return (
    <div data-slot="zs-shell" data-density={density}>
      <header data-slot="zs-shell-topbar">
        <Drawer side="start" open={open} onOpenChange={setOpen}>
          <DrawerTrigger aria-label="Menu" aria-expanded={open} data-cut="control">
            <MenuIcon />
          </DrawerTrigger>
          <DrawerBackdrop />
          <DrawerContent aria-label="Menu" data-density={density} onClick={closeOnNavItem}>
            <div data-slot="zs-shell-sidebar">{sidebar}</div>
          </DrawerContent>
        </Drawer>
        <Wordmark name={app} size="sm" />
      </header>
      <aside data-slot="zs-shell-sidebar">{sidebar}</aside>
      <main data-slot="zs-shell-main">{children}</main>
    </div>
  );
}
