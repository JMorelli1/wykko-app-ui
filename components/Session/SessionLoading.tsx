import { Alert } from "@/components/ui/alert";
export function SessionLoading() {
  return (
    <div>
      <main>
        <Alert tone="loading" message="Checking your session…" />
      </main>
    </div>
  );
}
