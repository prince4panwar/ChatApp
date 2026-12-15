"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import Brand from "@/components/Brand";
import ThemeToggle from "@/components/ThemeToggle";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api";

interface AuthFormProps {
  mode: "login" | "register";
}

const inputClass =
  "w-full rounded-xl border border-line bg-surface-muted px-3.5 py-2.5 text-[14px] text-ink outline-none transition placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15";

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (isRegister && name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }

    if (!email.trim() || password.length < 6) {
      setError("Enter your email and a password of at least 6 characters.");
      return;
    }

    try {
      setLoading(true);

      if (isRegister) {
        await api.register(name.trim(), email.trim(), password);
      } else {
        await api.login(email.trim(), password);
      }

      router.replace("/");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to continue. Please try again."
      );
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="relative hidden w-[45%] max-w-[620px] shrink-0 flex-col justify-between overflow-hidden border-r border-line bg-surface p-11 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage:
              "radial-gradient(color-mix(in oklab, var(--text) 9%, transparent) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
          aria-hidden="true"
        />

        <div className="relative">
          <Brand />
        </div>

        <div className="relative max-w-sm">
          <h1 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            Conversations that feel effortless.
          </h1>

          <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
            Real-time messaging, groups, reactions and shared media — wrapped in
            a calm, focused interface.
          </p>

          <ul className="mt-8 space-y-3.5">
            {[
              { icon: "send" as const, label: "Instant delivery with read receipts" },
              { icon: "users" as const, label: "Group chats with admin controls" },
              { icon: "image" as const, label: "Photos, files and shared media" },
            ].map((item) => (
              <li key={item.label} className="flex items-center gap-3">
                <span className="grid h-7 w-7 place-items-center rounded-lg border border-line bg-surface-muted text-ink-soft">
                  <Icon name={item.icon} size={14} />
                </span>
                <span className="text-[13px] text-ink-soft">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12px] text-ink-muted">
          Built for people who value a clean inbox.
        </p>
      </aside>

      <section className="flex flex-1 flex-col">
        <div className="flex items-center justify-between p-5 sm:px-8">
          <div className="lg:hidden">
            <Brand />
          </div>

          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
          <div className="w-full max-w-[360px]">
            <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-ink">
              {isRegister ? "Create your account" : "Welcome back"}
            </h2>

            <p className="mt-1.5 text-[13.5px] text-ink-muted">
              {isRegister
                ? "A few details and you're in."
                : "Sign in to pick up where you left off."}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-3.5" noValidate>
              {isRegister ? (
                <div>
                  <label
                    htmlFor="name"
                    className="mb-1.5 block text-[12.5px] font-medium text-ink-soft"
                  >
                    Name
                  </label>

                  <input
                    id="name"
                    name="name"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Ada Lovelace"
                    className={inputClass}
                    required
                  />
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink-soft"
                >
                  Email
                </label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-[12.5px] font-medium text-ink-soft"
                >
                  Password
                </label>

                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                  required
                  minLength={6}
                />
              </div>

              {error ? (
                <p
                  className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[12.5px] text-danger"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
              >
                {loading ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
                {!loading ? <Icon name="arrow-left" size={15} className="rotate-180" /> : null}
              </button>
            </form>

            <p className="mt-5 text-center text-[13px] text-ink-muted">
              {isRegister ? "Already have an account?" : "New to Relay?"}{" "}
              <Link
                href={isRegister ? "/login" : "/register"}
                className="font-medium text-accent hover:underline"
              >
                {isRegister ? "Sign in" : "Create one"}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
