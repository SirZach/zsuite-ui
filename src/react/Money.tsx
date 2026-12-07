import type { HTMLAttributes } from "react";

/** Money that is not real yet. These are the only reasons to hatch. */
export type MoneyState = "pending" | "unfunded" | "overspent";

export interface MoneyProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  value: number;
  /** ISO currency code. Without one the figure is a plain two-decimal amount, as in tables. */
  currency?: string;
  locale?: string;
  /** Hatches the figure and adds the state word for screen readers. */
  state?: MoneyState;
}

/** A tabular figure with a leading minus sign; negative reads danger, zero reads muted. */
export function Money({ value, currency, locale, state, ...rest }: MoneyProps) {
  const amount = value || 0; // drops -0
  const text = new Intl.NumberFormat(
    locale,
    currency
      ? { style: "currency", currency }
      : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  ).format(amount);

  return (
    <span
      data-slot="zs-money"
      data-numeric=""
      data-negative={amount < 0 ? "" : undefined}
      data-zero={amount === 0 ? "" : undefined}
      data-hatch={state}
      {...rest}
    >
      {text}
      {state && <span data-slot="zs-sr-only">, {state}</span>}
    </span>
  );
}
