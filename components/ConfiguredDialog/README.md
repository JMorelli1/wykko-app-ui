# Configured dialog

Create one named component per mode and give it one `DialogConfig`. Keep the route's selection and mutations in the page, and keep the mode's query, form validation, and feedback with that mode. See the [competitor mode selector][selector], [register and edit modes][forms], and [details and delete modes][details].

- Set `title` and `onClose`. Mount the dialog when the mode is active and unmount it on close.
- Use `description` for a short accessible description, `summary` for key facts, `body` for custom React content, and `feedback` for alerts. All four slots accept React nodes.
- Add footer actions with `kind: "button"` and an `onClick` handler, or `kind: "submit"` and a `formId` matching the form in the body. Use `useId()` for the form ID. Handle submit on the form so both the footer button and Enter follow the same validation path. Use `FormLayout`, `FormGroup`, and `FormField` for consistent spacing and field errors.
- Set `busy` during a mutation to lock dismissal and footer actions. Set `pending` and `pendingLabel` on the action that started it, and disable the form fields while submitting. Keep retryable query errors in the dialog and disable actions that require data until it loads.
- Close, Cancel, Escape, and backdrop clicks can dismiss an idle dialog. Base UI manages focus. Supply `finalFocus` when replacing modes or deleting the trigger requires choosing a different focus target.

[selector]: ../../app/(protected)/(admin)/competitors/_components/CompetitorDialog.tsx
[forms]: ../../app/(protected)/(admin)/competitors/_components/CompetitorDialogVariants.tsx
[details]: ../../app/(protected)/(admin)/competitors/_components/CompetitorDialogVariants.tsx
