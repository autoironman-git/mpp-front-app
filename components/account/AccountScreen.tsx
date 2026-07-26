"use client";

import posthog from "posthog-js";
import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import CardPicker from "@/components/auth/CardPicker";
import { cardsToPicker, syncCards } from "@/lib/cards";
import { useMyBookings, useMyCards, useMyProfile } from "@/lib/data";

// 1:1 port of the Account screen (MuseumPapa.dc.html L478-500).

const label = {
  fontSize: 12,
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: ".05em",
  color: "#9aa79f",
} as const;

const input = {
  width: "100%",
  boxSizing: "border-box",
  borderRadius: 10,
  border: "1px solid #ece2d6",
  background: "#fff",
  padding: "10px 14px",
  fontSize: 16,
  color: "#294d40",
  outline: "none",
} as const;

const rowBtn = {
  marginTop: 6,
  display: "flex",
  width: "100%",
  boxSizing: "border-box",
  alignItems: "center",
  justifyContent: "space-between",
  borderRadius: 12,
  border: "1px solid #ece2d6",
  background: "#fff",
  padding: "12px 14px",
  textAlign: "left",
} as const;

export default function AccountScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useMyProfile();
  const { data: cards } = useMyCards();
  const { data: bookings } = useMyBookings();

  const [name, setName] = useState("");
  const [zip, setZip] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (profile && !loaded) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time form hydration from the profile query
      setName(profile.firstName);
      setZip(profile.zip ?? "");
      setLoaded(true);
    }
  }, [profile, loaded]);

  const held = cards?.length ?? 0;
  const trips = bookings?.length ?? 0;

  async function saveName() {
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      data: { first_name: name.trim() },
    });
    if (error) Sentry.captureException(error);
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
  }

  async function saveZip() {
    if (!/^\d{5}$/.test(zip)) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase
      .schema("app")
      .from("customer")
      .update({ zip })
      .eq("id", user.id);
    if (error) Sentry.captureException(error);
    await supabase.auth.updateUser({ data: { zip } });
    queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    posthog.capture("zip_updated");
  }

  async function logout() {
    posthog.capture("logout");
    const supabase = createClient();
    await supabase.auth.signOut();
    queryClient.clear();
    posthog.reset();
    Sentry.setUser(null);
    router.replace("/login");
    router.refresh();
  }

  if (pickerOpen) {
    return (
      <CardPicker
        title="Your library cards"
        initial={cardsToPicker(cards ?? [])}
        onConfirm={async (picked) => {
          await syncCards(picked);
          queryClient.invalidateQueries({ queryKey: ["my-cards"] });
          setPickerOpen(false);
        }}
        onCancel={() => setPickerOpen(false)}
      />
    );
  }

  return (
    <div className="mp-screen-bg" style={{ margin: "0 auto", display: "flex", minHeight: "100svh", width: "100%", maxWidth: 440, flexDirection: "column" }}>
      <header className="mp-glass" style={{ position: "sticky", top: 0, zIndex: 20, display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #eadccb", padding: "12px 10px" }}>
        <button onClick={() => router.push("/")} aria-label="Back" style={{ display: "flex", height: 36, width: 36, alignItems: "center", justifyContent: "center", borderRadius: 9999, background: "#fff", color: "#294d40" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600 }}>Account</h1>
      </header>
      <main style={{ display: "flex", flex: 1, flexDirection: "column", padding: "0 10px 40px" }}>
        <div style={{ marginTop: 16 }}>
          <span style={label}>First name</span>
          <div style={{ marginTop: 6 }}>
            <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} autoComplete="off" placeholder="Your name" style={input} />
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <span style={label}>Resident ZIP code</span>
          <div style={{ marginTop: 6 }}>
            <input value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} onBlur={saveZip} inputMode="numeric" autoComplete="off" style={input} />
          </div>
        </div>
        <div style={{ marginTop: 20 }}>
          <span style={label}>Library cards</span>
          <button
            onClick={() => {
              setPickerOpen(true);
              posthog.capture("card_picker_opened", { context: "profile" });
            }}
            style={rowBtn}
          >
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#294d40" }}>Your library cards</span>
              <span style={{ display: "block", fontSize: 12, color: "#9aa79f" }}>
                {held
                  ? `${held} card${held > 1 ? "s" : ""} — tap to add or fill in numbers`
                  : "Add the cards you have"}
              </span>
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#0F6E56" }}>Manage →</span>
          </button>
        </div>
        <div style={{ marginTop: 20 }}>
          <span style={label}>Booking history</span>
          <button onClick={() => router.push("/account/history")} style={rowBtn}>
            <span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#294d40" }}>Your bookings</span>
              <span style={{ display: "block", fontSize: 12, color: "#9aa79f" }}>
                {trips ? `${trips} saved` : "Passes you've booked show up here"}
              </span>
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#0F6E56" }}>View →</span>
          </button>
        </div>
        <button onClick={logout} style={{ margin: "auto auto 8px", display: "block", padding: "12px 16px", fontSize: 14, fontWeight: 500, color: "#0F6E56" }}>
          Logout
        </button>
      </main>
    </div>
  );
}
