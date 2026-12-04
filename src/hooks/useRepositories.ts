import { useEffect, useState } from "react";
import { fetchLatestRepositories, type GitHubRepo } from "@/lib/github";

/**
 * The public repositories, in the site's order, fetched on mount and dropped if the component
 * unmounts first. loading turns false once they arrive; a failed fetch arrives as the build-time
 * snapshot or an empty list, never as an error.
 */
export const useRepositories = (limit: number) => {
  const [state, setState] = useState<{ repos: GitHubRepo[]; loading: boolean }>({ repos: [], loading: true });
  useEffect(() => {
    const controller = new AbortController();
    fetchLatestRepositories(limit, controller.signal).then((repos) => {
      if (!controller.signal.aborted) setState({ repos, loading: false });
    });
    return () => controller.abort();
  }, [limit]);
  return state;
};
