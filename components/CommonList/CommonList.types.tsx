import { Button } from "@base-ui/react";
import { ComponentPropsWithoutRef, ReactNode } from "react";

export type CommonListProps = ComponentPropsWithoutRef<"ul"> & {
  totalTitle?: string;
  children: ReactNode | ReactNode[];
};

export type CommonListItemProps = ComponentPropsWithoutRef<"li"> & {
  avatar?: ReactNode;
  title: string | ReactNode;
  subtitle?: string | ReactNode;
  onRemove?: React.ComponentProps<typeof Button>["onClick"];
  /** Accessible action name for the remove button. Defaults to "Delete". */
  removeLabel?: string;
  removeDisabled?: boolean;
  onEdit?: React.ComponentProps<typeof Button>["onClick"];
};
