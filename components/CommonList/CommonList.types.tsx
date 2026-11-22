import { Button } from "@base-ui/react";
import { ComponentPropsWithoutRef, ReactNode } from "react";

export type CommonListProps = ComponentPropsWithoutRef<"ul"> & {
  children: ReactNode | ReactNode[];
};

export type CommonListItemProps = ComponentPropsWithoutRef<"li"> & {
  avatar?: ReactNode;
  title: string | ReactNode;
  subtitle?: string | ReactNode;
  onRemove?: React.ComponentProps<typeof Button>["onClick"];
  onEdit?: React.ComponentProps<typeof Button>["onClick"];
};
