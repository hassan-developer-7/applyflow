"use client";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, Mail, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { request, User, ApiError } from "@/lib/api";
import { Brand, Field, Feedback, attrs } from "@/components/ui";
import Art from "./illustration";
export default function Auth({ register = false }: { register?: boolean }) {
  const cache = useQueryClient();
  const [show, toggle] = useState(false);
  const save = useMutation({
    mutationFn: (data: FormData) =>
      request<User>(
        register ? "auth/register" : "auth/login",
        "POST",
        Object.fromEntries(data),
      ),
    onSuccess(user) {
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
      cache.getMutationCache().clear();
      cache.setQueryData(["session"], user);
    },
  });
  const error = save.error;
  const emailError =
    error instanceof ApiError && error.code === "EMAIL_IN_USE"
      ? new ApiError(error.code, error.message, { email: [error.message] })
      : error;
  return (
    <>
      <section className="entry">
        <Brand />
        <div className="credentials">
          <h1>{register ? "Create your account" : "Welcome back"}</h1>
          <p>
            {register
              ? "Start tracking your job search in one place."
              : "Sign in to your ApplyFlow workspace."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            <Field name="email" title="Email address" error={emailError}>
              <div className="iconInput">
                <Mail />
                <input
                  {...attrs("email")}
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </div>
            </Field>
            <Field name="password" title="Password" error={error}>
              <div className="iconInput">
                <LockKeyhole />
                <input
                  {...attrs("password")}
                  type={show ? "text" : "password"}
                  placeholder={
                    register ? "At least 12 characters" : "Enter your password"
                  }
                  required
                  minLength={register ? 12 : 1}
                  maxLength={128}
                  autoComplete={register ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  className="text"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </Field>
            <Feedback error={error} />
            <button disabled={save.isPending}>
              {save.isPending
                ? "Please wait…"
                : register
                  ? "Create account"
                  : "Sign in"}
              <ArrowRight size={18} />
            </button>
          </form>
          <p className="switch">
            {register ? "Already have an account?" : "New to ApplyFlow?"}{" "}
            <Link href={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
      <Art />
    </>
  );
}
