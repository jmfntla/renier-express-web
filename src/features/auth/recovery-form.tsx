"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { recoverySchema } from "@/lib/api/contracts";
import { api } from "@/lib/api/client";
import { Field, FormMessage } from "@/components/ui/form-controls";
export function RecoveryForm() {
  const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const form = useForm({ resolver: zodResolver(recoverySchema), defaultValues: { email: "" } });
  return <form noValidate className="form-stack" onSubmit={form.handleSubmit(async values => {
    setError(""); try { const result = await api<{ message: string }>("/api/auth/forgot-password", { method: "POST", body: values }); setMessage(result.message); } catch (e) { setError((e as Error).message); }
  })}>
    {message ? <FormMessage success>{message}</FormMessage> : <><p className="muted">Enter your account email. Our team will contact you to help reset your password.</p>{error && <FormMessage>{error}</FormMessage>}<Field id="email" label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register("email")} /><button className="button full-width" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Sending request..." : "Request password reset"}</button></>}
    <Link href="/login" className="text-link">Back to sign in</Link>
  </form>;
}
