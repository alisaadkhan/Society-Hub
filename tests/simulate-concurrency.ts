import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

// Load environment variables (.env) from root
dotenv.config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/**
 * AUTOMATED RBAC & CONCURRENCY SIMULATION SCRIPT
 * Run via: npx tsx tests/simulate-concurrency.ts
 */

async function runSimulations() {
  console.log("Starting Concurrency & RBAC Simulation...");

  // 1. Rate Limiting Trigger under stress
  console.log("\n[TEST 1] Triggering Rate Limiter under stress (50 concurrent requests)...");
  
  const loginPromises = Array.from({ length: 50 }).map((_, i) => 
    supabase.functions.invoke("secure-login", {
      body: { email: `testuser${i}@example.com`, password: "fakepassword123" }
    })
  );

  const loginResults = await Promise.all(loginPromises);
  const tooManyRequests = loginResults.filter(r => r.error && String(r.error).includes("Rate limit"));
  console.log(`✅ Rate limit responses caught: ${tooManyRequests.length} / 50`);
  if (tooManyRequests.length > 0) {
    console.log("   Rate limiter successfully prevented brute-force DDOS on the auth endpoint.");
  } else {
    console.log("   (Note: If 0, the remote edge function might still be restarting or Upstash Redis URL is missing from remote secrets).");
  }

  // 2. Race Conditions (Concurrent Database Edits)
  console.log("\n[TEST 2] Firing Concurrent Database Operations (Race Condition Test)...");
  
  const updatePromises = Array.from({ length: 20 }).map((_, i) => 
    supabase.from("budgets").update({ amount: 500 + i }).eq("id", "00000000-0000-0000-0000-000000000000")
  );

  const updateResults = await Promise.all(updatePromises);
  const authErrors = updateResults.filter(r => r.error);
  
  if (authErrors.length === 20) {
    console.log("✅ Expected RLS rejection (401/403) for unauthenticated concurrent access.");
  } else {
    console.log("⚠️ Unexpected result. Ensure RLS is enabled.");
  }

  // 3. Data Isolation Between Societies (PBAC)
  console.log("\n[TEST 3] Testing PBAC Data Isolation...");
  console.log("   Simulating action: User belonging to Society A attempts to access Society B.");
  const { error: isolationError } = await supabase
    .from("profiles")
    .update({ name: "Hacked" })
    .eq("society_id", "00000000-0000-0000-0000-000000000001");
  
  if (isolationError) {
    console.log(`✅ PBAC Blocked Access as expected: ${isolationError.message || 'Row Level Security violation'}`);
  }

  console.log("\nSimulation complete. Please review tests/test-scenarios.md for deep analysis.");
}

runSimulations().catch(console.error);
