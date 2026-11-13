import type { ReactNode } from "react";
import ProtectedPage from "@/components/ProtectedPage";
import AdminLayout from "./_components/AdminLayout";

export const metadata = { title: "Administrator | RingReady" };

export default function AdminWorkspaceLayout({ children }: { children: ReactNode }) {
  return <ProtectedPage role="admin"><AdminLayout>{children}</AdminLayout></ProtectedPage>;
}
