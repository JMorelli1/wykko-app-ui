import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SessionFeedbackProps } from "../Session.types";

const SessionFeedback = ({ notice, onRetry }: SessionFeedbackProps) => {
  return (
    <>
      <Alert {...notice} />
      <Button onClick={onRetry}>Try again</Button>
    </>
  );
}

export default SessionFeedback;