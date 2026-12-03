// Next.js requires the Argos middleware at the project root (or in src/).
// In a real project, the file MUST be named exactly `middleware.ts`.
import { ArgosClient, createNextMiddleware } from '@argossecops/argos-sdk';

const apiKey = process.env.ARGOS_API_KEY ?? 'argus_env_local_test';
const client = new ArgosClient({
  apiKey,
  ...(process.env.ARGOS_BASE_URL ? { baseURL: process.env.ARGOS_BASE_URL } : {}),
});

export default createNextMiddleware({ client, mode: 'sync' });

// Optional: which paths the middleware runs on.
export const config = {
  matcher: ['/api/:path*'],
};
