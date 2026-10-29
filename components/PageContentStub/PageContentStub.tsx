"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/Session";

const PageContentStub = ({ title }: { title: string }) => {
  const { busy, notice, logout } = useSession();
  return (
    <>
      <h1>{title}</h1>
      <p>Your tournament workspace will appear here when it’s ready.</p>
      {notice && <Alert {...notice} />}
      <Button disabled={busy} onClick={() => void logout()}>
        {busy ? "Signing out…" : "Sign out"}
      </Button>
    </>
  );
}

export default PageContentStub;
