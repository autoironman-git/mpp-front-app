"use client";

import { useState } from "react";
import { fromISO, todayISO, toISO } from "@/lib/logic";

// 1:1 port of the home calendar bottom sheet (MuseumPapa.dc.html L641-668)
// backed by the shared calVM logic (no status dots on the home calendar).

const MONN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOWS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function CalendarSheet({
  selected,
  maxISO,
  onSelect,
  onClose,
}: {
  selected: string | null;
  maxISO: string;
  onSelect: (iso: string) => void;
  onClose: () => void;
}) {
  const today = fromISO(todayISO());
  const max = fromISO(maxISO);
  const start = fromISO(selected ?? todayISO());
  const [ym, setYm] = useState({ y: start.getFullYear(), m: start.getMonth() });

  const dayKey = (d: Date) => d.getFullYear() * 1e4 + d.getMonth() * 100 + d.getDate();
  const som = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
  const canPrev = new Date(ym.y, ym.m, 1) > som(today);
  const canNext = new Date(ym.y, ym.m, 1) < som(max);
  const lead = new Date(ym.y, ym.m, 1).getDay();
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  const value = selected ? fromISO(selected) : null;

  const navStyle = (can: boolean) =>
    ({ display: "grid", height: 32, width: 32, placeItems: "center", borderRadius: 9999, color: "#294d40", opacity: can ? 1 : 0.25, cursor: can ? "pointer" : "default" }) as const;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 90, display: "flex", alignItems: "flex-end", justifyContent: "center", animation: "mpFade .2s ease" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(16,32,24,.55)" }} />
      <div style={{ position: "relative", width: "100%", maxWidth: 440, borderTopLeftRadius: 20, borderTopRightRadius: 20, background: "#fff", padding: "2px 20px 22px", animation: "mpSlideUp .32s cubic-bezier(.22,1,.36,1)" }}>
        <div style={{ margin: "10px auto", height: 4, width: 40, borderRadius: 9999, background: "#e5decf" }} />
        <p style={{ margin: "0 0 4px", padding: "0 4px", textAlign: "center", fontSize: 12, fontWeight: 500, color: "#4c6357" }}>
          Pick a day to see availability
        </p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 4px" }}>
          <button onClick={() => canPrev && setYm(({ y, m }) => ({ y: new Date(y, m - 1, 1).getFullYear(), m: new Date(y, m - 1, 1).getMonth() }))} style={navStyle(canPrev)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <span style={{ fontSize: 15, fontWeight: 600, color: "#294d40" }}>
            {MONN[ym.m]} {ym.y}
          </span>
          <button onClick={() => canNext && setYm(({ y, m }) => ({ y: new Date(y, m + 1, 1).getFullYear(), m: new Date(y, m + 1, 1).getMonth() }))} style={navStyle(canNext)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m9 18 6-6-6-6" /></svg>
          </button>
        </div>
        <div style={{ marginTop: 2, display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, textAlign: "center", fontSize: 11, fontWeight: 600, color: "#9aa79f" }}>
          {DOWS.map((dw) => (
            <span key={dw} style={{ padding: "2px 0" }}>{dw}</span>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2 }}>
          {Array.from({ length: lead }, (_, i) => (
            <span key={`e${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const d = new Date(ym.y, ym.m, i + 1);
            const iso = toISO(d);
            const within = dayKey(d) >= dayKey(today) && dayKey(d) <= dayKey(max);
            const sel = value != null && dayKey(value) === dayKey(d);
            return (
              <button
                key={iso}
                onClick={() => {
                  if (!within) return;
                  onSelect(iso);
                  onClose();
                }}
                style={{
                  display: "flex", height: 48, flexDirection: "column", alignItems: "center", justifyContent: "center",
                  borderRadius: 10, fontSize: 15, transition: "background .15s", padding: 0,
                  cursor: within ? "pointer" : "default",
                  background: sel ? "#0F6E56" : "transparent",
                  color: sel ? "#fff" : !within ? "rgba(126,148,136,.3)" : "#294d40",
                }}
              >
                <span style={{ fontWeight: 700, lineHeight: 1 }}>{i + 1}</span>
                <span style={{ marginTop: 2, height: 4, width: 4, borderRadius: 9999, background: "transparent" }} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
