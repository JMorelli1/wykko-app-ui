import { Alert } from "@/components/ui/alert";
const SessionLoading = () => {
  return (
    <div>
      <main>
        <Alert tone="loading" message="Checking your session…" />
      </main>
    </div>
  );
};

export default SessionLoading;
