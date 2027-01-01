import { createBrowserClient } from "@supabase/ssr";
import { isSupabaseConfigured } from "./config";
import { createLocalTestClient } from "./local-adapter";

/**
 * Returns the real Supabase browser client when env vars are configured.
 * While testing before connecting Supabase, returns the local test adapter
 * so every form, chart, lot link, and export can be tested immediately.
 */
export function createClient(): ReturnType<typeof createBrowserClient> {
  if (!isSupabaseConfigured()) {
    return createLocalTestClient() as unknown as ReturnType<typeof createBrowserClient>;
  }
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
