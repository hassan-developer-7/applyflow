import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { ApiError, label, statuses } from "@/lib/api";
import { ReactNode, useEffect } from "react";
export function Brand() {
  return (
    <span className="brand">
      <i>
        <Layers size={23} />
      </i>
      ApplyFlow
    </span>
  );
}
export function Title({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="title">
      <h1 tabIndex={-1}>{children}</h1>
      {action}
    </div>
  );
}
export function Add() {
  return (
    <Link className="btn" href="/applications/new">
      <Plus size={18} />
      New application
    </Link>
  );
}
export function Options() {
  return statuses.map((s) => (
    <option key={s} value={s}>
      {label(s)}
    </option>
  ));
}
export function Feedback({
  error,
  retry,
}: {
  error: Error | null;
  retry?: () => void;
}) {
  if (!error) return null;
  return (
    <div role="alert">
      {error instanceof ApiError
        ? error.message
        : "Connection failed. Please try again."}{" "}
      {retry && (
        <button className="text" onClick={() => retry()}>
          Retry
        </button>
      )}
    </div>
  );
}
export function Field({
  name,
  title,
  error,
  children,
}: {
  name: string;
  title: string;
  error: Error | null;
  children: ReactNode;
}) {
  const issue = error instanceof ApiError ? error.fields?.[name]?.[0] : null;
  useEffect(() => {
    if (
      issue &&
      error instanceof ApiError &&
      Object.keys(error.fields ?? {})[0] === name
    )
      document.getElementById(name)?.focus();
  }, [issue, error, name]);
  return (
    <div className="field">
      <label htmlFor={name}>{title}</label>
      {children}
      <small id={name + "-error"}>{issue}</small>
    </div>
  );
}
export function attrs(name: string) {
  return { name, id: name, "aria-describedby": name + "-error" };
}
export function Loading() {
  return <p role="status">Loading…</p>;
}
