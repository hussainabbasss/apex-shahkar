// npm run add-user -- <email or name>
import { createClient } from "@supabase/supabase-js";
import { setupLink } from "../lib/login.mjs";

const id = process.argv[2];
if (!id) {
  console.error("Usage: npm run add-user -- <email or name>");
  process.exit(1);
}
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
try {
  const link = await setupLink(db, id, process.env.APP_URL || "http://localhost:3200");
  console.log(`\nOpen this link to set the password for ${id} (works once, expires in about an hour):\n\n${link}\n`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
