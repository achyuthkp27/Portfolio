import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TerminalOverlay from "../TerminalOverlay";
import { PROFILE } from "@/data/profile";

vi.mock("@/lib/github", () => ({ fetchLatestRepositories: () => Promise.resolve([]) }));

/** Opens the terminal and waits out the typed boot sequence */
const boot = async () => {
  render(
    <MemoryRouter>
      <TerminalOverlay forceOpen />
    </MemoryRouter>,
  );
  return screen.findByLabelText("Terminal command input", {}, { timeout: 4000 });
};

const run = (input: HTMLElement, command: string) => {
  fireEvent.change(input, { target: { value: command } });
  fireEvent.submit(input.closest("form")!);
};

const dialog = () => screen.getByRole("dialog", { name: "Interactive terminal" });

describe("TerminalOverlay", () => {
  beforeEach(() => localStorage.clear());

  it("lists every documented command in help, each one clickable", async () => {
    const input = await boot();
    run(input, "help");
    for (const command of ["about", "skills", "projects", "theme", "diagnostics", "exit"]) {
      expect(within(dialog()).getByRole("button", { name: command })).toBeInTheDocument();
    }
    expect(within(dialog()).queryByRole("button", { name: "sudo" })).toBeNull();
  });

  it("reads who and where from the profile", async () => {
    const input = await boot();
    run(input, "about");
    expect(dialog()).toHaveTextContent(`IDENTITY: ${PROFILE.name.toUpperCase()}`);
    expect(dialog()).toHaveTextContent(`EMAIL: ${PROFILE.email}`);
  });

  it("links the profiles with their handles", async () => {
    const input = await boot();
    run(input, "socials");
    expect(within(dialog()).getByRole("link", { name: /^github\s*──▶\s*achyuthkp27/ })).toHaveAttribute(
      "href",
      PROFILE.links.github,
    );
    expect(within(dialog()).getByRole("link", { name: /^linkedin\s*──▶\s*kpachyuth\b/ })).toHaveAttribute(
      "href",
      PROFILE.links.linkedin,
    );
  });

  it("switches theme, remembers it, and explains unknown names", async () => {
    const input = await boot();
    run(input, "theme amber");
    expect(dialog()).toHaveTextContent("COLOR_MATRIX: AMBER_CRT_ACTIVATED");
    expect(localStorage.getItem("terminal_theme")).toBe("amber");
    run(input, "theme neon");
    expect(dialog()).toHaveTextContent("Available themes: emerald, amber, zinc");
  });

  it("completes a unique prefix with Tab and lists several", async () => {
    const input = await boot();
    fireEvent.change(input, { target: { value: "neo" } });
    fireEvent.keyDown(input, { key: "Tab" });
    expect(input).toHaveValue("neofetch");
    fireEvent.change(input, { target: { value: "s" } });
    fireEvent.keyDown(input, { key: "Tab" });
    expect(dialog()).toHaveTextContent(/skills\s+socials\s+sudo/);
  });

  it("walks back through earlier commands with the arrow keys", async () => {
    const input = await boot();
    run(input, "about");
    run(input, "skills");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input).toHaveValue("skills");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input).toHaveValue("about");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveValue("skills");
  });

  it("reports unknown commands and closes on exit", async () => {
    const input = await boot();
    run(input, "dance");
    expect(dialog()).toHaveTextContent("Command not found: dance");
    run(input, "exit");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
