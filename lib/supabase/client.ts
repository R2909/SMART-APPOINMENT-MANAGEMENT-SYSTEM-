import { createBrowserClient } from "@supabase/ssr";

import { supabasePublicKey, supabaseUrl } from "@/lib/supabase/public-env";

export function createClient() {
  return createBrowserClient(supabaseUrl, supabasePublicKey);
}
