import { A as ArgosClient } from './argos-client-BYwYEa8_.cjs';

/**
 * Argos SDK - Supabase Edge Functions middleware
 *
 * Supabase Edge Functions run on Deno and use the Web standard Request/Response.
 * This middleware wraps a `Deno.serve` handler with Argos security inspection.
 *
 * Usage:
 *   import { ArgosClient, createSupabaseMiddleware } from "@argossecops/argos-sdk";
 *
 *   const argos = new ArgosClient({ apiKey: Deno.env.get("ARGOS_API_KEY")! });
 *
 *   Deno.serve(createSupabaseMiddleware(argos)(async (req) => {
 *     return new Response(JSON.stringify({ hello: "world" }), {
 *       headers: { "content-type": "application/json" },
 *     });
 *   }));
 */

interface SupabaseMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
type Handler = (req: Request) => Promise<Response> | Response;
declare function createSupabaseMiddleware(client: ArgosClient, options?: SupabaseMiddlewareOptions): (handler: Handler) => Handler;

export { type SupabaseMiddlewareOptions, createSupabaseMiddleware };
