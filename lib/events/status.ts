export const eventStatusBadges = {
  SETUP: { label: "Setup", variant: "inactive" },
  IN_PROGRESS: { label: "In progress", variant: "info" },
  FINISHED: { label: "Finished", variant: "success" },
} as const;

export const readyToStartBadge = {
  label: "Ready to start",
  variant: "success",
} as const;
