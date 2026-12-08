import { Button } from "@ui-sdk/react/button";
import { Drawer, DrawerBackdrop, DrawerContent, DrawerTrigger } from "@ui-sdk/react/drawer";
import { type MouseEvent, type ReactNode, useEffect, useId, useState } from "react";
import { MenuIcon, SidebarCollapseIcon, SidebarExpandIcon } from "./icons";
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
  /**
   * Whether the sidebar is minimized to an icon rail (48rem and wider). Uncontrolled when omitted;
   * the brand row's toggle flips it. Persisting the choice is the app's job.
   */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** The uncontrolled starting state, e.g. from storage or a tablet width check. */
  defaultCollapsed?: boolean;
  density?: Density;
  children: ReactNode;
}

/**
 * The frame every zsuite app shares: a sidebar with the brand, app switcher, header, nav and footer,
 * then the page, which scrolls inside zs-shell-main. Below 48rem a top bar replaces the sidebar and
 * its menu button opens the same content in a drawer, rendered a second time while open. From 48rem
 * the toggle in the brand row minimizes the sidebar to a rail of nav item icons.
 */
export function AppShell({
  app,
  apps,
  nav,
  header,
  footer,
  navOpen,
  onNavOpenChange,
  collapsed,
  onCollapsedChange,
  defaultCollapsed = false,
  density,
  children,
}: AppShellProps) {
  const sidebarId = useId();
  const [ownCollapsed, setOwnCollapsed] = useState(defaultCollapsed);
  const rail = collapsed ?? ownCollapsed;
  const toggleRail = () => {
    if (collapsed === undefined) setOwnCollapsed(!rail);
    onCollapsedChange?.(!rail);
  };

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

  // The drawer renders this a second time, without the rail toggle.
  const sidebar = (toggle?: ReactNode) => (
    <>
      <div data-slot="zs-shell-brand">
        <Wordmark name={app} />
        {toggle}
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
    <div data-slot="zs-shell" data-density={density} data-collapsed={rail ? "" : undefined}>
      <header data-slot="zs-shell-topbar">
        <Drawer side="start" open={open} onOpenChange={setOpen}>
          <DrawerTrigger aria-label="Menu" aria-expanded={open} data-cut="control">
            <MenuIcon />
          </DrawerTrigger>
          <DrawerBackdrop />
          <DrawerContent aria-label="Menu" data-density={density} onClick={closeOnNavItem}>
            <div data-slot="zs-shell-sidebar">{sidebar()}</div>
          </DrawerContent>
        </Drawer>
        <Wordmark name={app} size="sm" />
      </header>
      <aside id={sidebarId} data-slot="zs-shell-sidebar">
        {sidebar(
          <Button
            data-variant="ghost"
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!rail}
            aria-controls={sidebarId}
            onClick={toggleRail}
          >
            {rail ? <SidebarExpandIcon /> : <SidebarCollapseIcon />}
          </Button>,
        )}
      </aside>
      <main data-slot="zs-shell-main">{children}</main>
    </div>
  );
}
