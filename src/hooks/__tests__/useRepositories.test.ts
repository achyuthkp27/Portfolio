import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GitHubRepo } from "@/lib/github";
import { useRepositories } from "../useRepositories";

const fetchLatestRepositories = vi.fn();
vi.mock("@/lib/github", () => ({
  fetchLatestRepositories: (...args: unknown[]) => fetchLatestRepositories(...args),
}));

const repo = (name: string) => ({ id: name.length, name }) as unknown as GitHubRepo;

describe("useRepositories", () => {
  beforeEach(() => fetchLatestRepositories.mockReset());

  it("is loading with no repos, then holds what arrived", async () => {
    fetchLatestRepositories.mockResolvedValue([repo("one"), repo("two")]);
    const { result } = renderHook(() => useRepositories(5));
    expect(result.current).toEqual({ repos: [], loading: true });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.repos.map((r) => r.name)).toEqual(["one", "two"]);
    expect(fetchLatestRepositories).toHaveBeenCalledWith(5, expect.any(AbortSignal));
  });

  it("aborts the request and ignores its answer after unmount", async () => {
    let resolve!: (repos: GitHubRepo[]) => void;
    fetchLatestRepositories.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result, unmount } = renderHook(() => useRepositories(5));
    const signal = fetchLatestRepositories.mock.calls[0][1] as AbortSignal;
    unmount();
    expect(signal.aborted).toBe(true);
    resolve([repo("late")]);
    await Promise.resolve();
    expect(result.current).toEqual({ repos: [], loading: true });
  });
});
