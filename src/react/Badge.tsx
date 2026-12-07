import type { HTMLAttributes, ReactNode } from "react";
import { DangerIcon, InfoIcon, SuccessIcon, WarningIcon } from "./icons.tsx";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** Replaces the default icon that warning, danger, success and info carry. */
  icon?: ReactNode;
}

const DEFAULT_ICON: Partial<Record<Tone, () => ReactNode>> = {
  warning: WarningIcon,
  danger: DangerIcon,
  success: SuccessIcon,
  info: InfoIcon,
};

/** A status word in a solid cut tag. The word carries the meaning; status tones add an icon. */
export function Badge({ tone = "neutral", icon, children, ...rest }: BadgeProps) {
  const Default = DEFAULT_ICON[tone];
  return (
    <span data-slot="zs-badge" data-tone={tone === "neutral" ? undefined : tone} {...rest}>
      {icon ?? (Default && <Default />)}
      {children}
    </span>
  );
}
