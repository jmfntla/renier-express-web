"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { localPushCleanup, pushLock } from "@/lib/push/browser";
import { loginSchema, safeReturnTo } from "@/lib/api/contracts";
import { api, announceSessionChange, ClientError } from "@/lib/api/client";
import { sessionLock } from "@/lib/session/browser";
import { Button } from "@/components/ui/button";
import { Field, PasswordField } from "@/components/ui/form-controls";
import { AuthPin } from "./auth-pin";
import { carriedEmail, carryEmail } from "./email-handoff";

/** Sign in (Figma 01). A suspended account goes to its own page. */
export function LoginForm({ returnTo }: { returnTo: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const alert = useRef<HTMLDivElement>(null);
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: carriedEmail(), password: "" },
  });
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  async function submit(values: { email: string; password: string }) {
    setError("");
    try {
      const result = await sessionLock(() =>
        pushLock(async () => {
          await localPushCleanup();
          return api<{ destination: string }>("/api/auth/login", { method: "POST", body: values });
        }),
      );
      announceSessionChange();
      window.location.assign(
        result.destination === "/member" ? safeReturnTo(returnTo) : result.destination,
      );
    } catch (e) {
      if (e instanceof ClientError && e.code === "SUSPENDED") {
        router.push("/account-status/suspended");
        return;
      }
      setError((e as Error).message);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="form auth-form">
      <div className="auth-head">
        <AuthPin />
        <h1>Sign in</h1>
        <p className="muted">Use the email and password from your Renier Express account.</p>
      </div>
      {error && (
        <div ref={alert} tabIndex={-1} className="notice notice-danger" role="alert">
          {error}
        </div>
      )}
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="username"
        error={form.formState.errors.email?.message}
        {...form.register("email")}
      />
      <PasswordField
        id="password"
        autoComplete="current-password"
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <Link
        className="text-link auth-forgot"
        href="/forgot-password"
        onClick={() => carryEmail(form.getValues("email"))}
      >
        Forgot password?
      </Link>
      <Button type="submit" block busy={form.formState.isSubmitting} busyLabel="Signing in…">
        Sign in
      </Button>
      <p className="auth-foot">
        <span className="muted">New to Renier Express?</span>{" "}
        <Link className="text-link" href="/register">
          Create an account
        </Link>
      </p>
    </form>
  );
}
