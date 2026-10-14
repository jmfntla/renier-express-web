"use client";
import { localPushCleanup, pushLock } from "@/lib/push/browser";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, safeReturnTo } from "@/lib/api/contracts";
import { api, announceSessionChange } from "@/lib/api/client";
import { sessionLock } from "@/lib/session/browser";
import { Field, PasswordField, FormMessage } from "@/components/ui/form-controls";
export function LoginForm({ returnTo }: { returnTo: string }) {
  const [error, setError] = useState("");
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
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
      setError((e as Error).message);
    }
  }
  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate className="form-stack">
      {error && <FormMessage>{error}</FormMessage>}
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
      <Link className="text-link forgot-link" href="/forgot-password">
        Forgot password?
      </Link>
      <button type="submit" className="button full-width" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Signing in..." : "Sign in"}
      </button>
      <p className="form-footer">
        No account yet?{" "}
        <Link className="text-link" href="/register">
          Create an account
        </Link>
      </p>
    </form>
  );
}
