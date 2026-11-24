"use client";

import * as React from "react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { cn } from "cn";
import type { ButtonProps } from "./button";
import buttonStyles from "./button.module.css";
import styles from "./toggle-group.module.css";

type ItemAppearance = Pick<ButtonProps, "variant" | "size">;

const ToggleGroupContext = React.createContext<ItemAppearance>({});

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  style,
  children,
  ...props
}: ToggleGroupPrimitive.Props &
  ItemAppearance & {
    spacing?: number;
  }) {
  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      orientation={orientation}
      style={(state) =>
        ({
          "--toggle-group-gap": spacing,
          ...(typeof style === "function" ? style(state) : style),
        }) as React.CSSProperties
      }
      className={(state) =>
        cn(
          styles.group,
          typeof className === "function" ? className(state) : className,
        )
      }
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant = "outline",
  size = "default",
  ...props
}: TogglePrimitive.Props & ItemAppearance) {
  const context = React.useContext(ToggleGroupContext);

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={context.variant ?? variant}
      data-size={context.size ?? size}
      className={(state) =>
        cn(
          buttonStyles.button,
          styles.item,
          typeof className === "function" ? className(state) : className,
        )
      }
      {...props}
    >
      {children}
    </TogglePrimitive>
  );
}

export { ToggleGroup, ToggleGroupItem };
