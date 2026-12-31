import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let clientInstance: SupabaseClient | null = null;
let pendingSignIn: Promise<void> | null = null;

function readPublicEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  return { url, key };
}

export function getSupabase(): SupabaseClient {
  if (!clientInstance) {
    const { url, key } = readPublicEnv();
    clientInstance = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }

  return clientInstance;
}

/**
 * Invariant 9: Sign in anonymously on the first write, reusing any existing session.
 * Shares one in-flight promise so double taps cannot create two users.
 */
export async function ensureAnonymousSession(): Promise<void> {
  if (pendingSignIn) {
    await pendingSignIn;
    return;
  }

  const supabase = getSupabase();
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  if (session) {
    return;
  }

  if (!pendingSignIn) {
    pendingSignIn = (async () => {
      try {
        const { error } = await supabase.auth.signInAnonymously();
        if (error) {
          throw error;
        }
      } finally {
        pendingSignIn = null;
      }
    })();
  }

  await pendingSignIn;
}
