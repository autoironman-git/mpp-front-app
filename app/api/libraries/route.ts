import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

// Public list for the signup card picker — anon has no RLS access to
// mpp.library, and at signup the user has no session yet. Only exposes
// id/name/town, which is non-sensitive directory data.
export const revalidate = 3600;

export async function GET() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { db: { schema: "mpp" } },
  );
  const { data, error } = await supabase
    .from("library")
    .select("id, name, town")
    .order("town");
  if (error) {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json(data);
}
