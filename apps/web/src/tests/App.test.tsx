import { render, screen } from "@testing-library/react";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "@/app/router";
import { AppProviders } from "@/app/providers";

describe("app shell", () => {
  it("renders the navigation", () => {
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    );

    expect(screen.getByText("Trenching Web")).toBeInTheDocument();
  });
});

