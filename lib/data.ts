"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { resolveAvailabilityEndDate } from "@/lib/availability";
import type {
  Attraction,
  AvailMap,
  AvailStatus,
  Branch,
  Library,
  Pass,
} from "@/lib/logic";

// One initial load per session: attractions + libraries + branches + passes
// (all small: 93 / 59 / 97 / ~1.2k rows). Availability is fetched per date.

export type AppData = {
  attractions: Attraction[];
  attrById: Map<string, Attraction>;
  attrBySlug: Map<string, Attraction>;
  libraries: Library[];
  libById: Map<string, Library>;
  passes: Pass[];
};

export function useAppData() {
  return useQuery({
    queryKey: ["app-data"],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<AppData> => {
      const supabase = createClient();
      const mpp = supabase.schema("mpp");
      const [attrRes, libRes, brRes, passRes] = await Promise.all([
        mpp
          .from("attraction")
          .select(
            "id, slug, name, description, website, phone, address, lat, lon, hero_image, hero_image_local, prices, reservation, hours, hours_note",
          )
          .eq("enabled", true),
        mpp.from("library").select("id, slug, name, town"),
        mpp
          .from("library_branch")
          .select(
            "id, library_id, name, is_primary, lat, lon, address, phone, website",
          ),
        mpp
          .from("pass")
          .select(
            "id, library_branch_id, attraction_id, pass_form, source_url, coupon",
          )
          .eq("enabled", true),
      ]);
      const firstErr =
        attrRes.error ?? libRes.error ?? brRes.error ?? passRes.error;
      if (firstErr) throw firstErr;

      const attractions = (attrRes.data ?? []) as Attraction[];
      const libraries = (libRes.data ?? []) as Library[];
      const branches = (brRes.data ?? []) as Branch[];
      const libById = new Map(libraries.map((l) => [l.id, l]));
      const branchById = new Map(branches.map((b) => [b.id, b]));

      const passes: Pass[] = (passRes.data ?? []).flatMap((p) => {
        const br = branchById.get(p.library_branch_id as string);
        if (!br) return [];
        const lib = libById.get(br.library_id);
        return [
          {
            ...(p as Omit<Pass, "library_id" | "branch_name" | "branch_geo" | "lib_name" | "lib_town">),
            library_id: br.library_id,
            branch_name: br.name,
            branch_geo:
              br.lat != null && br.lon != null
                ? { lat: Number(br.lat), lon: Number(br.lon) }
                : null,
            lib_name: lib?.name ?? "",
            lib_town: lib?.town ?? "",
          },
        ];
      });

      return {
        attractions,
        attrById: new Map(attractions.map((a) => [a.id, a])),
        attrBySlug: new Map(attractions.map((a) => [a.slug, a])),
        libraries,
        libById,
        passes,
      };
    },
  });
}

export type MyCard = {
  id: string;
  library_id: string;
  card_number: string | null;
  relation: string;
};

export function useMyCards() {
  return useQuery({
    queryKey: ["my-cards"],
    queryFn: async (): Promise<MyCard[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .schema("app")
        .from("customer_card")
        .select("id, library_id, card_number, relation");
      if (error) throw error;
      return data as MyCard[];
    },
  });
}

export function useMyProfile() {
  return useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .schema("app")
        .from("customer")
        .select("id, email, zip")
        .eq("id", user.id)
        .maybeSingle();
      return {
        id: user.id,
        email: user.email ?? "",
        firstName: (user.user_metadata?.first_name as string) ?? "",
        zip: data?.zip ?? ((user.user_metadata?.zip as string) || null),
      };
    },
  });
}

export type MyBooking = {
  id: string;
  attraction_name: string;
  offer_summary: string | null;
  pass_form: "digital_email" | "physical_coupon" | "physical_circ";
  library_name: string | null;
  branch_name: string | null;
  visit_date: string;
  booked_at: string;
};

export function useMyBookings() {
  return useQuery({
    queryKey: ["my-bookings"],
    queryFn: async (): Promise<MyBooking[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .schema("app")
        .from("customer_booking")
        .select(
          "id, attraction_name, offer_summary, pass_form, library_name, branch_name, visit_date, booked_at",
        )
        .order("booked_at", { ascending: false });
      if (error) throw error;
      return data as MyBooking[];
    },
  });
}

export function useMyFavorites() {
  return useQuery({
    queryKey: ["my-favorites"],
    queryFn: async (): Promise<Set<string>> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .schema("app")
        .from("customer_favorite")
        .select("attraction_id");
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.attraction_id as string));
    },
  });
}

export function useAvailabilityEndDate(today: string) {
  return useQuery({
    queryKey: ["availability-end-date", today],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .schema("mpp")
        .from("pass_availability")
        .select("date")
        .gte("date", today)
        .order("date", { ascending: false })
        .limit(1);
      if (error) throw error;
      return resolveAvailabilityEndDate(data?.[0]?.date as string | undefined, today);
    },
  });
}

// Month of statuses for a set of passes (detail calendar). Returns
// Map<dateISO, Map<pass_id, status>>.
export function useAvailabilityMonth(
  passIds: string[],
  startISO: string | null,
  endISO: string | null,
) {
  return useQuery({
    queryKey: ["availability-month", startISO, endISO, passIds],
    enabled: passIds.length > 0 && !!startISO && !!endISO,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Map<string, AvailMap>> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .schema("mpp")
        .from("pass_availability")
        .select("pass_id, date, status")
        .in("pass_id", passIds)
        .gte("date", startISO)
        .lte("date", endISO);
      if (error) throw error;
      const byDate = new Map<string, AvailMap>();
      for (const r of data ?? []) {
        const d = r.date as string;
        if (!byDate.has(d)) byDate.set(d, new Map());
        byDate.get(d)!.set(r.pass_id as string, r.status as AvailStatus);
      }
      return byDate;
    },
  });
}

// All pass statuses for one date (~1.2k tiny rows, cached per date).
export function useAvailability(dateISO: string | null) {
  return useQuery({
    queryKey: ["availability", dateISO],
    enabled: !!dateISO,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<AvailMap> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .schema("mpp")
        .from("pass_availability")
        .select("pass_id, status")
        .eq("date", dateISO);
      if (error) throw error;
      return new Map(
        (data ?? []).map((r) => [r.pass_id as string, r.status as AvailStatus]),
      );
    },
  });
}
