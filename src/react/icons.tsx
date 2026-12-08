import type { ReactNode } from "react";

// Lucide geometry, drawn with the square caps and mitred joins svg[data-icon] sets.
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg data-icon="" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

export const WarningIcon = () => (
  <Icon>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </Icon>
);

export const DangerIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="10" />
    <path d="m15 9-6 6" />
    <path d="m9 9 6 6" />
  </Icon>
);

export const SuccessIcon = () => (
  <Icon>
    <path d="M20 6 9 17l-5-5" />
  </Icon>
);

export const InfoIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </Icon>
);

export const TrendUpIcon = () => (
  <Icon>
    <path d="M7 7h10v10" />
    <path d="M7 17 17 7" />
  </Icon>
);

export const TrendDownIcon = () => (
  <Icon>
    <path d="m7 7 10 10" />
    <path d="M17 7v10H7" />
  </Icon>
);

export const MenuIcon = () => (
  <Icon>
    <path d="M4 6h16" />
    <path d="M4 12h16" />
    <path d="M4 18h16" />
  </Icon>
);

export const SidebarCollapseIcon = () => (
  <Icon>
    <path d="M3 3h18v18H3z" />
    <path d="M9 3v18" />
    <path d="m16 15-3-3 3-3" />
  </Icon>
);

export const SidebarExpandIcon = () => (
  <Icon>
    <path d="M3 3h18v18H3z" />
    <path d="M9 3v18" />
    <path d="m14 9 3 3-3 3" />
  </Icon>
);
