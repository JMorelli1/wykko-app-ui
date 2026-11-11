import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import EventEntryManager from "@/components/EventEntries/EventEntryManager";
import { competitorApi } from "@/lib/competitors/client";
import { eventEntryApi } from "@/lib/event-entries/client";

vi.mock("@/lib/competitors/client", () => ({
  competitorApi: {
    list: vi.fn(),
  },
}));

vi.mock("@/lib/event-entries/client", () => ({
  eventEntryApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
  EventEntryApiError: class EventEntryApiError extends Error {
    constructor(
      public status: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

const mockedCompetitorApi = vi.mocked(competitorApi);
const mockedEventEntryApi = vi.mocked(eventEntryApi);

describe("EventEntryManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockedCompetitorApi.list.mockResolvedValue([
      {
        registrationId: 1,
        firstName: "Ava",
        lastName: "Jones",
        email: "ava@example.com",
      },
      {
        registrationId: 2,
        firstName: "Noah",
        lastName: "Smith",
        email: "noah@example.com",
      },
    ]);

    mockedEventEntryApi.list.mockResolvedValue([
      {
        eventEntryId: 100,
        eventId: 10,
        registrationId: 1,
        firstName: "Ava",
        lastName: "Jones",
      },
    ]);
  });

  test("shows selected event entries and prevents duplicate selection", async () => {
    render(
      <EventEntryManager
        tournamentId="5"
        eventId="10"
        canManage
      />,
    );

    expect(
      screen.getByText("Loading event entries…"),
    ).toBeInTheDocument();

    expect(await screen.findByText("Ava Jones")).toBeInTheDocument();

    const avaOption = screen.getByRole("option", {
      name: /Ava Jones — already entered/i,
    });

    expect(avaOption).toBeDisabled();

    expect(
      screen.getByRole("option", { name: "Noah Smith" }),
    ).toBeEnabled();
  });

  test("adds selected competitor and displays saved entry", async () => {
    mockedEventEntryApi.create.mockResolvedValue({
      eventEntryId: 101,
      eventId: 10,
      registrationId: 2,
      firstName: "Noah",
      lastName: "Smith",
    });

    render(
      <EventEntryManager
        tournamentId="5"
        eventId="10"
        canManage
      />,
    );

    const select = await screen.findByLabelText("Registered competitor");

    fireEvent.change(select, {
      target: { value: "2" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Add to event" }),
    );

    await waitFor(() => {
      expect(mockedEventEntryApi.create).toHaveBeenCalledWith(
        "5",
        "10",
        { registrationId: "2" },
      );
    });

    expect(await screen.findByText("Noah Smith")).toBeInTheDocument();

    expect(
      screen.getByText("Competitor added to event successfully."),
    ).toBeInTheDocument();
  });

  test("cancel clears the selection and sends no addition", async () => {
    render(
      <EventEntryManager
        tournamentId="5"
        eventId="10"
        canManage
      />,
    );

    const select = await screen.findByLabelText("Registered competitor");

    fireEvent.change(select, {
      target: { value: "2" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Cancel" }),
    );

    expect(select).toHaveValue("");
    expect(mockedEventEntryApi.create).not.toHaveBeenCalled();
  });

  test("disables addition controls when scoring has started", async () => {
    render(
      <EventEntryManager
        tournamentId="5"
        eventId="10"
        canManage
        eventHasScores
      />,
    );

    expect(
      await screen.findByText(
        "Competitors cannot be added after scoring has started.",
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Registered competitor"),
    ).toBeDisabled();
  });

  test("disables addition controls when event is posted", async () => {
    render(
      <EventEntryManager
        tournamentId="5"
        eventId="10"
        canManage
        eventPosted
      />,
    );

    expect(
      await screen.findByText(
        "Competitors cannot be added after event results are posted.",
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Registered competitor"),
    ).toBeDisabled();
  });

  test("unauthorized users cannot add competitors", async () => {
    render(
      <EventEntryManager
        tournamentId="5"
        eventId="10"
        canManage={false}
      />,
    );

    expect(
      await screen.findByText(
        "Administrator access is required to add competitors to events.",
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Registered competitor"),
    ).toBeDisabled();
  });
});