import { Button as ButtonPrimitive } from "@base-ui/react/button";
import styles from "./button.module.css";

type ButtonProps = ButtonPrimitive.Props & {
  variant?:
    | "default"
    | "outline"
    | "secondary"
    | "ghost"
    | "destructive"
    | "link";
  size?:
    | "default"
    | "xs"
    | "sm"
    | "lg"
    | "icon"
    | "icon-xs"
    | "icon-sm"
    | "icon-lg";
};

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      {...props}
      data-slot="button"
      data-size={size}
      data-variant={variant}
      className={[styles.button, className].filter(Boolean).join(" ")}
    />
  );
}

export { Button };
