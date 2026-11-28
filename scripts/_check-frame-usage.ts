import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

// load .env.local
const env = readFileSync(".env.local", "utf8");
for (const line of env.split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2];
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const supabase = createClient(url, key);
  const { data: frames } = await supabase.from("frames").select("id, name, used").order("id");
  const { data: testimonials } = await supabase.from("testimonials").select("frame_id");
  const { data: transactions } = await supabase.from("transactions").select("frame_id, status");
  const testCount = new Map<number, number>();
  for (const t of testimonials ?? []) if (t.frame_id != null) testCount.set(t.frame_id, (testCount.get(t.frame_id) ?? 0) + 1);
  const trxCount = new Map<number, number>();
  const trxApproved = new Map<number, number>();
  for (const t of transactions ?? []) if (t.frame_id != null) { trxCount.set(t.frame_id, (trxCount.get(t.frame_id) ?? 0) + 1); if (t.status === "approved") trxApproved.set(t.frame_id, (trxApproved.get(t.frame_id) ?? 0) + 1); }
  console.log("id\tname\tused\ttestimonials\ttransactions\tapproved");
  for (const f of frames ?? []) {
    console.log(`${f.id}\t${f.name}\t${f.used}\t${testCount.get(f.id) ?? 0}\t${trxCount.get(f.id) ?? 0}\t${trxApproved.get(f.id) ?? 0}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });