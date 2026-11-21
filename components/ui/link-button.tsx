import Link from "next/link";
import type { ComponentProps } from "react";
import buttonStyles from "./button.module.css";
import styles from "./link-button.module.css";

type LinkButtonProps = ComponentProps<typeof Link> & {
  variant?:
    "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
  size?: "default" | "xs" | "sm" | "lg";
};

/** A navigation link that looks like Button, so pages share one set of controls. */
export function LinkButton({
  className,
  variant = "default",
  size = "default",
  ...props
}: LinkButtonProps) {
  return (
    <Link
      {...props}
      data-slot="button"
      data-size={size}
      data-variant={variant}
      className={[buttonStyles.button, styles.link, className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
