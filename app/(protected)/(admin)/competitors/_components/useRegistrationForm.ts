import { ApiError } from "@/lib/api/errors";
import {
  validateCompetitor,
  type CompetitorInput,
} from "@/lib/competitors/types";
import { useForm } from "@/lib/forms/useForm";
import type { SaveRegistration } from "./CompetitorDialog.types";

const emptyValues: CompetitorInput = { firstName: "", lastName: "" };

export function useRegistrationForm(
  onSave: SaveRegistration,
  initial: CompetitorInput = emptyValues,
) {
  return useForm({
    initialValues: initial,
    validate: validateCompetitor,
    onSave: ({ firstName, lastName }) =>
      onSave({ firstName: firstName.trim(), lastName: lastName.trim() }),
    onSaveError: (failure) => ({
      errors:
        failure instanceof ApiError
          ? Object.fromEntries(
              failure.fields.map(({ field, message }) => [field, message]),
            )
          : undefined,
      error: failure instanceof Error ? failure.message : "Please try again.",
    }),
  });
}
