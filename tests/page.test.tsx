import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "@/app/page";

test("renders the home page with its heading and button", () => {
  render(<Home />);

  expect(
    screen.getByRole("heading", {
      level: 1,
      name: "To get started, edit the page.tsx file.",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Hello" })).toBeEnabled();
  expect(screen.getByRole("img", { name: "Next.js logo" })).toBeInTheDocument();
});

test("links to the Next.js documentation", () => {
  render(<Home />);

  const documentation = screen.getByRole("link", { name: "Documentation" });
  expect(documentation).toHaveAttribute(
    "href",
    expect.stringContaining("https://nextjs.org/docs"),
  );
  expect(documentation).toHaveAttribute("rel", "noopener noreferrer");
});
