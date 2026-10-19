import { QueryClient, isServer } from "@tanstack/react-query";

const makeQueryClient = () => new QueryClient();

let browserClient: QueryClient | undefined;

// New client per server request (no cross-user leaks), one per browser tab
export function getQueryClient() {
  if (isServer) return makeQueryClient();
  return (browserClient ??= makeQueryClient());
}
