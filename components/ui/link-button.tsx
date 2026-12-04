import Link from "next/link";
import type { ComponentProps } from "react";
import buttonStyles from "./button.module.css";

type LinkButtonProps = ComponentProps<typeof Link> & {
  variant?:
    "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
  size?: "default" | "xs" | "sm" | "lg" | "icon";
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
      className={[buttonStyles.button, className].filter(Boolean).join(" ")}
    />
  );
}
