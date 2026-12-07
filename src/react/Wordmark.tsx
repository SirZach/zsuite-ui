import { Fragment, type HTMLAttributes } from "react";

// The cut Z: a solid glyph with the Cut's two chamfered corners.
const Z_PATH = "M6 0H40V9L13 39H40V42L34 48H0V39L27 9H0V6Z";

export interface WordmarkProps extends HTMLAttributes<HTMLSpanElement> {
  /** The product name in lowercase: zsuite, znab, zbay, subplanz. CSS uppercases it. */
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  /** muted for an app that is not the current one: the Z takes the text color. */
  tone?: "brand" | "muted";
}

/** The name with a cut Z for every letter z, read once by assistive tech as the name. */
export function Wordmark({ name, size, tone, ...rest }: WordmarkProps) {
  const parts = name.split(/z/i);
  return (
    <span
      data-slot="zs-wordmark"
      data-size={size === "md" ? undefined : size}
      data-tone={tone === "muted" ? "muted" : undefined}
      role="img"
      aria-label={name}
      {...rest}
    >
      {parts.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed name never reorder
        <Fragment key={i}>
          {i > 0 && (
            <svg viewBox="0 0 40 48" aria-hidden="true">
              <path d={Z_PATH} />
            </svg>
          )}
          {text && <span aria-hidden="true">{text}</span>}
        </Fragment>
      ))}
    </span>
  );
}
