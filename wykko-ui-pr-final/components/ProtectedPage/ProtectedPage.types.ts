import { AccountRole } from "@/lib/auth/types";
import { ReactNode } from "react";

export type ProtectedPageProps = {
  children: ReactNode;
  role?: AccountRole;
  isProtected?: boolean
}