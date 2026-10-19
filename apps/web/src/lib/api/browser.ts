import { createApiClient } from "@repo/api-client";
import { publicEnv } from "@/lib/public-env";

// Photos go straight from the browser to apps/api; nothing passes through a Next server
export const browserApi = createApiClient(publicEnv.NEXT_PUBLIC_API_URL);
