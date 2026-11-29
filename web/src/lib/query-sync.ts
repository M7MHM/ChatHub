import type { QueryClient, QueryKey } from "@tanstack/react-query";

export function resync(queryClient: QueryClient, queryKey: QueryKey, olderThan = 0): void {
  for (const query of queryClient.getQueryCache().findAll({ queryKey })) {
    const fetching = query.state.fetchStatus === "fetching";
    if (!fetching && query.state.dataUpdatedAt >= olderThan) continue;

    const filters = { queryKey: query.queryKey, exact: true };
    if (fetching && query.state.data === undefined) {
      void queryClient
        .cancelQueries(filters)
        .then(() => queryClient.refetchQueries({ ...filters, type: "active" }));
    } else {
      void queryClient.invalidateQueries(filters);
    }
  }
}
