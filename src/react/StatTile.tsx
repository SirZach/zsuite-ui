import type { ReactNode } from "react";
import { TrendDownIcon, TrendUpIcon } from "./icons.tsx";

export interface StatTileProps {
  label: ReactNode;
  /** The formatted figure, for example "14" or <Money value={42.8} currency="USD" />. */
  value: ReactNode;
  /** Words, not just a number: "5 ready to list", "4% vs November". */
  delta?: ReactNode;
  trend?: "up" | "down";
  /** The orange bevel: at most one tile per view. */
  accent?: boolean;
}

/** One headline number in a cut card. */
export function StatTile({ label, value, delta, trend, accent }: StatTileProps) {
  return (
    <div data-slot="zs-card" data-accent={accent ? "" : undefined}>
      <div data-slot="zs-stat">
        <span data-slot="zs-stat-label">{label}</span>
        <span data-slot="zs-stat-value">{value}</span>
        {delta && (
          <span data-slot="zs-stat-delta" data-trend={trend}>
            {trend === "up" && <TrendUpIcon />}
            {trend === "down" && <TrendDownIcon />}
            {delta}
          </span>
        )}
      </div>
    </div>
  );
}
