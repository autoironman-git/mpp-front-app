"use client";

import posthog from "posthog-js";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { createClient } from "@/lib/supabase/client";
import { savePendingProfile, type PendingCard } from "@/lib/pending-profile";
import CardPicker from "./CardPicker";

// 1:1 port of the Auth screen (MuseumPapa.dc.html L29-98). One addition the
// prototype didn't have: a real password field on signup (Supabase needs it).

type Mode = "login" | "signup" | "verify";

const EMAIL_RE = /\S+@\S+\.\S+/;

const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  borderRadius: 10,
  border: "1px solid rgba(15,110,86,.12)",
  background: "#fff",
  padding: "10px 14px",
  fontSize: 16,
  color: "#294d40",
  outline: "none",
};

const authBtn = (enabled: boolean): CSSProperties => ({
  marginTop: 16,
  width: "100%",
  borderRadius: 10,
  background: "#0F6E56",
  padding: "12px 0",
  fontSize: 16,
  fontWeight: 700,
  color: "#fff",
  transition: "opacity .15s",
  opacity: enabled ? 1 : 0.4,
  cursor: enabled ? "pointer" : "default",
});

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.47.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

export default function AuthScreen({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [zip, setZip] = useState("");
  const [cards, setCards] = useState<PendingCard[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "error" | "unverified">("idle");
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);

  const supabase = createClient();

  const emailOk = EMAIL_RE.test(email);
  const canLogin = emailOk && pw.length >= 1 && !busy;
  const canCreate =
    emailOk &&
    /^\d{5}$/.test(zip) &&
    name.trim().length > 0 &&
    pw.length >= 6 &&
    cards.length >= 1 &&
    !busy;

  // After the user confirms via the email link (other tab sets the auth
  // cookies), sign this tab in automatically — as the prototype promises.
  useEffect(() => {
    if (mode !== "verify") return;
    const t = setInterval(async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        clearInterval(t);
        router.replace("/");
        router.refresh();
      }
    }, 3000);
    return () => clearInterval(t);
  }, [mode, router, supabase]);

  async function doLogin() {
    if (!canLogin) return;
    setStatus("idle");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) {
      posthog.capture("login_failed", { reason: error.message });
      setStatus(
        error.message.toLowerCase().includes("not confirmed") ? "unverified" : "error",
      );
      return;
    }
    posthog.capture("login_succeeded", { method: "password" });
    router.replace("/");
    router.refresh();
  }

  async function doCreate() {
    if (!canCreate) return;
    setBusy(true);
    posthog.capture("signup_started");
    savePendingProfile({ firstName: name.trim(), zip, cards });
    const { error } = await supabase.auth.signUp({
      email,
      password: pw,
      options: {
        data: { first_name: name.trim(), zip },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBusy(false);
    if (error) {
      posthog.capture("signup_failed", { reason: error.message });
      setStatus("error");
      return;
    }
    posthog.capture("signup_completed");
    setResent(false);
    setMode("verify");
  }

  async function resend() {
    await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResent(true);
    posthog.capture("verify_email_resent");
  }

  async function googleLogin() {
    posthog.capture("google_login_clicked");
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  if (pickerOpen) {
    return (
      <CardPicker
        title="Choose your library cards"
        initial={cards}
        onConfirm={(c) => {
          setCards(c);
          setPickerOpen(false);
        }}
        onCancel={() => setPickerOpen(false)}
      />
    );
  }

  return (
    <div className="mp-screen-bg" style={{ minHeight: "100dvh", display: "flex", width: "100%", flexDirection: "column", justifyContent: "center", padding: "40px 20px", boxSizing: "border-box" }}>
      <div style={{ margin: "0 auto", width: "100%", maxWidth: 400, transform: "translateY(-5vh)" }}>
        <div style={{ marginBottom: 24, textAlign: "center" }}>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 30, fontWeight: 600 }}>
            Museum<span style={{ color: "#0F6E56" }}>Papa</span>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 14, color: "#4c6357" }}>
            Free &amp; half-price museums with your library card.
          </p>
        </div>
        <div className="mp-glass" style={{ borderRadius: 16, border: "1px solid rgba(255,255,255,.5)", padding: 20, boxShadow: "0 10px 26px -18px rgba(120,80,40,.28)" }}>
          {mode === "verify" && (
            <div style={{ textAlign: "center" }}>
              <div style={{ margin: "0 auto 12px", display: "grid", height: 56, width: 56, placeItems: "center", borderRadius: 9999, background: "rgba(15,110,86,.1)", fontSize: 28 }}>
                ✉️
              </div>
              <p style={{ margin: "0 auto", maxWidth: 300, fontSize: 14, lineHeight: 1.625, color: "#294d40" }}>
                We sent a verification link to <b>{email}</b>. Open it to
                activate your account — we&apos;ll sign you in automatically.
              </p>
              <div style={{ marginTop: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 12, color: "#7e9488" }}>
                <span style={{ height: 14, width: 14, borderRadius: 9999, border: "2px solid #c4ddcf", borderTopColor: "#0F6E56", animation: "mpSpin .8s linear infinite" }} />
                Waiting for you to confirm…
              </div>
              <div style={{ marginTop: 16, fontSize: 12, color: "#7e9488" }}>
                Didn&apos;t get it?{" "}
                <button onClick={resend} style={{ fontWeight: 600, color: "#0F6E56" }}>
                  {resent ? "Sent ✓" : "Resend"}
                </button>
                <span>&nbsp;·&nbsp;</span>
                <button onClick={() => setMode("signup")} style={{ fontWeight: 600, color: "#0F6E56" }}>
                  Wrong email?
                </button>
              </div>
            </div>
          )}

          {mode === "login" && (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <input type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setStatus("idle"); }} placeholder="Email" style={inputStyle} />
                <input type="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setStatus("idle"); }} onKeyDown={(e) => { if (e.key === "Enter") doLogin(); }} placeholder="Password" style={inputStyle} />
              </div>
              {status === "error" && (
                <p style={{ margin: "10px 0 0", fontSize: 12, fontWeight: 500, color: "#b3261e" }}>
                  That email and password don&apos;t match. Check them and try again.
                </p>
              )}
              {status === "unverified" && (
                <div style={{ marginTop: 12, borderRadius: 10, border: "1px solid #f0d9b0", background: "#fdf3e3", padding: 12 }}>
                  <p style={{ margin: 0, fontSize: 12, lineHeight: 1.625, color: "#8a5a12" }}>
                    Check your inbox — we sent a verification link to <b>{email}</b>. Click it to finish signing in.
                  </p>
                  <button onClick={resend} style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: "#0F6E56" }}>
                    {resent ? "Email sent ✓" : "Resend email"}
                  </button>
                </div>
              )}
              <button onClick={doLogin} style={authBtn(canLogin)}>
                Log in
              </button>
              <div style={{ margin: "16px 0 12px", display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ height: 1, flex: 1, background: "rgba(15,110,86,.12)" }} />
                <span style={{ fontSize: 11, fontWeight: 500, color: "#9aa79f" }}>or</span>
                <span style={{ height: 1, flex: 1, background: "rgba(15,110,86,.12)" }} />
              </div>
              <button onClick={googleLogin} style={{ display: "flex", width: "100%", boxSizing: "border-box", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 10, border: "1px solid rgba(15,110,86,.18)", background: "#fff", padding: "11px 0", fontSize: 15, fontWeight: 600, color: "#294d40", boxShadow: "0 1px 2px rgba(60,50,30,.05)" }}>
                <GoogleIcon />
                Continue with Google
              </button>
              <p style={{ margin: "12px 0 0", textAlign: "center", fontSize: 12, color: "#7e9488" }}>
                New here?{" "}
                <button onClick={() => setMode("signup")} style={{ fontWeight: 600, color: "#0F6E56" }}>
                  Sign up
                </button>
              </p>
            </>
          )}

          {mode === "signup" && (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <input autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="First name" style={inputStyle} />
                <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" style={inputStyle} />
                <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password (6+ characters)" style={inputStyle} />
              </div>
              <div style={{ marginTop: 16, borderTop: "1px solid rgba(15,110,86,.12)", paddingTop: 16 }}>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.625, color: "#4c6357" }}>
                  To find passes you can actually use, we need your home ZIP and
                  the library cards you hold.
                </p>
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
                  <input autoComplete="off" value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" placeholder="Resident ZIP code" style={inputStyle} />
                  <button
                    onClick={() => {
                      setPickerOpen(true);
                      posthog.capture("card_picker_opened", { context: "signup" });
                    }}
                    style={{ display: "flex", width: "100%", boxSizing: "border-box", alignItems: "center", justifyContent: "space-between", borderRadius: 10, border: "1px solid rgba(15,110,86,.12)", background: "#fff", padding: "10px 14px", fontSize: 14, color: "#294d40" }}
                  >
                    <span>
                      Your library cards{cards.length ? ` · ${cards.length}` : ""}
                    </span>
                    <span style={{ fontWeight: 700, color: "#0F6E56" }}>Choose →</span>
                  </button>
                </div>
              </div>
              {status === "error" && (
                <p style={{ margin: "10px 0 0", fontSize: 12, fontWeight: 500, color: "#b3261e" }}>
                  Something went wrong creating your account. Please try again.
                </p>
              )}
              <button onClick={doCreate} style={authBtn(canCreate)}>
                Create account
              </button>
              <p style={{ margin: "12px 0 0", textAlign: "center", fontSize: 12, color: "#7e9488" }}>
                Have an account?{" "}
                <button onClick={() => setMode("login")} style={{ fontWeight: 600, color: "#0F6E56" }}>
                  Log in
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
