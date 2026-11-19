"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/business-admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" && payload !== null && "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Kirish amalga oshmadi.";
        setError(message);
        return;
      }
      router.replace("/business-admin");
      router.refresh();
    } catch {
      setError("Kirish xizmati hozircha ishlamayapti.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="business-admin-login-form" onSubmit={submit}>
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required maxLength={254} />
      </label>
      <label>
        Parol
        <input name="password" type="password" autoComplete="current-password" required maxLength={1024} />
      </label>
      {error && <p className="business-admin-error" role="alert">{error}</p>}
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Tekshirilmoqda…" : "Kirish"}
      </button>
    </form>
  );
}
