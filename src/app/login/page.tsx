"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { SetupNotice } from "@/components/SetupNotice";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) return;
    setLoading(true);
    setMessage(null);

    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/");
        router.refresh();
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
          },
        });
        if (error) throw error;
        setMessage({
          type: "success",
          text: "Account created! Please check your email to confirm (or sign in if email confirmation is disabled).",
        });
        setMode("login");
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Authentication failed. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f8f6] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <img
            src="/glister-logo.png"
            alt="GLISTER FOOD"
            className="mx-auto h-20 w-auto object-contain"
          />
          <p className="text-sm font-medium text-[#4b6170]">Production Management System</p>
        </div>

        {!configured ? (
          <SetupNotice />
        ) : (
          <div className="card p-6 md:p-7 space-y-5">
            <div className="flex rounded-lg bg-[#f1f5f2] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setMessage(null);
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === "login"
                    ? "bg-white text-[#15803d] shadow-xs"
                    : "text-[#526358]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setMessage(null);
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === "signup"
                    ? "bg-white text-[#15803d] shadow-xs"
                    : "text-[#526358]"
                }`}
              >
                Create Account
              </button>
            </div>

            {message && (
              <StatusBanner
                type={message.type}
                message={message.text}
                onClose={() => setMessage(null)}
              />
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div>
                  <label className="form-label" htmlFor="fullName">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    className="form-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your name"
                    required
                  />
                </div>
              )}

              <div>
                <label className="form-label" htmlFor="email">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    className="form-input pl-10"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@glisterfood.com"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="form-label" htmlFor="password">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="password"
                    type="password"
                    className="form-input pl-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    minLength={6}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn-primary w-full" disabled={loading}>
                {loading
                  ? "Please wait..."
                  : mode === "login"
                  ? "Sign In to Dashboard"
                  : "Create Account"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
