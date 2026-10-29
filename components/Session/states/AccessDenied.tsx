"use client";

import { Button } from "@/components/ui/button";
import { landingPath } from "@/lib/auth/types";
import { useSession } from "../Session.provider";
import type { AccessDeniedProps } from "../Session.types";

const AccessDenied = ({ requiredRole }: AccessDeniedProps) => {
  const { account } = useSession();

  return (
    <>
      <h1>Access denied</h1>
      <p>
        This page is for{" "}
        {requiredRole === "admin" ? "administrators" : "scorekeepers"}.
      </p>
      <Button
        onClick={() => window.location.replace(landingPath(account.accountRole))}
      >
        Go to your workspace
      </Button>
    </>
  );
};

export default AccessDenied;