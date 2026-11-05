"use client";

import { Button } from "@/components/ui/button";
import { landingPath } from "@/lib/auth/types";
import type { AccessDeniedProps } from "../Session.types";

const AccessDenied = ({ requiredRole }: AccessDeniedProps) => {
  return (
    <>
      <h1>Access denied</h1>
      <p>
        This page is for{" "}
        {requiredRole === "admin" ? "administrators" : "scorekeepers"}.
      </p>
      <Button onClick={() => window.location.replace(landingPath())}>
        Go to your workspace
      </Button>
    </>
  );
};

export default AccessDenied;
