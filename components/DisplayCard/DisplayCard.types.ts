import type { Badge } from "@/components/ui/badge";
import type { ComponentProps, ReactNode } from "react";

export type DisplayCardProps = {
  title: string;
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  badge?: {
    label: string;
    variant?: ComponentProps<typeof Badge>["variant"];
  };
  fields?: readonly {
    id: string;
    label: string;
    value: ReactNode;
  }[];
  actions?: ReactNode;
};
