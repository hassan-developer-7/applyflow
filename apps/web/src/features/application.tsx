"use client";
import {
  useMutation,
  useQuery,
  useQueryClient,
  QueryClient,
} from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Pencil, Trash2, Sparkles } from "lucide-react";
import {
  request,
  Job,
  Draft,
  Analysis,
  ApiError,
  label,
  dateOnly,
} from "@/lib/api";
import {
  Feedback,
  Title,
  Field,
  attrs,
  Options,
  Loading,
} from "@/components/ui";

function refresh(cache: QueryClient, id: string) {
  for (const queryKey of [
    ["applications"],
    ["stats"],
    ["job", id],
    ["analysis", id],
  ])
    void cache.invalidateQueries({ queryKey });
}
function Back() {
  return (
    <Link className="back" href="/applications">
      <ArrowLeft size={16} />
      Applications
    </Link>
  );
}
export function Create() {
  return (
    <>
      <Back />
      <Title>New application</Title>
      <Editor />
    </>
  );
}
function Editor({
  job,
  close,
}: {
  job?: Job;
  close?: (saved: boolean) => void;
}) {
  const router = useRouter(),
    cache = useQueryClient();
  const save = useMutation({
    mutationFn: (form: FormData) => {
      const value = (key: string) => String(form.get(key) ?? "").trim();
      const draft: Draft = {
        company: value("company"),
        jobTitle: value("jobTitle"),
        status: value("status") as Draft["status"],
        appliedOn: value("appliedOn") || null,
        jobDescription: value("jobDescription") || null,
      };
      if (!job) return request<Job>("applications", "POST", draft);
      const changes = Object.fromEntries(
        Object.entries(draft).filter(([k, v]) => job[k as keyof Draft] !== v),
      );
      return Object.keys(changes).length
        ? request<Job>("applications/" + job.id, "PATCH", changes)
        : Promise.resolve(job);
    },
    onSuccess(result) {
      cache.setQueryData(["job", result.id], result);
      refresh(cache, result.id);
      if (close) close(true);
      else router.replace("/applications/" + result.id);
    },
  });
  return (
    <form
      className="card editor"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(new FormData(e.currentTarget));
      }}
    >
      <div className="grid">
        <Field name="company" title="Company" error={save.error}>
          <input
            {...attrs("company")}
            required
            autoFocus={!!job}
            maxLength={120}
            defaultValue={job?.company}
            placeholder="Company name"
          />
        </Field>
        <Field name="jobTitle" title="Job title" error={save.error}>
          <input
            {...attrs("jobTitle")}
            required
            maxLength={120}
            defaultValue={job?.jobTitle}
            placeholder="Role title"
          />
        </Field>
        <Field name="status" title="Status" error={save.error}>
          <select {...attrs("status")} defaultValue={job?.status ?? "SAVED"}>
            <Options />
          </select>
        </Field>
        <Field
          name="appliedOn"
          title="Date applied (optional)"
          error={save.error}
        >
          <input
            {...attrs("appliedOn")}
            type="date"
            defaultValue={job?.appliedOn ?? ""}
          />
        </Field>
      </div>
      <Field
        name="jobDescription"
        title="Job description (optional)"
        error={save.error}
      >
        <textarea
          {...attrs("jobDescription")}
          maxLength={20000}
          rows={9}
          defaultValue={job?.jobDescription ?? ""}
          placeholder="Paste the description to compare the role’s requirements with your skills."
        />
      </Field>
      <Feedback error={save.error} />
      <div className="row">
        <button disabled={save.isPending}>
          {save.isPending
            ? "Saving…"
            : job
              ? "Save changes"
              : "Save application"}
        </button>
        <button
          type="button"
          className="text"
          disabled={save.isPending}
          onClick={() => (close ? close(false) : router.push("/applications"))}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Detail() {
  const { id } = useParams<{ id: string }>(),
    cache = useQueryClient(),
    router = useRouter();
  const [editing, edit] = useState(false),
    [saved, setSaved] = useState(false);
  const {
    data: job,
    error,
    isPending,
    refetch,
  } = useQuery({
    queryKey: ["job", id],
    queryFn: ({ signal }) =>
      request<Job>(
        "applications/" + encodeURIComponent(id),
        "GET",
        undefined,
        signal,
      ),
  });
  const remove = useMutation({
    mutationFn: () => request<void>("applications/" + id, "DELETE"),
    onSuccess() {
      cache.removeQueries({ queryKey: ["analysis", id] });
      cache.removeQueries({ queryKey: ["job", id] });
      void cache.invalidateQueries({ queryKey: ["applications"] });
      void cache.invalidateQueries({ queryKey: ["stats"] });
      router.replace("/applications");
    },
  });
  if (isPending || remove.isSuccess) return <Loading />;
  if (error)
    return (
      <>
        <Back />
        <Feedback error={error} retry={refetch} />
      </>
    );
  return (
    <>
      <Back />
      <Title>{editing ? "Edit application" : job.jobTitle}</Title>
      {editing ? (
        <Editor
          job={job}
          close={(ok) => {
            edit(false);
            setSaved(ok);
            requestAnimationFrame(() => document.querySelector("h1")?.focus());
          }}
        />
      ) : (
        <>
          {saved && <p role="status">Changes saved.</p>}
          <div className="columns">
            <section className="card">
              <div className="spread">
                <h2>{job.company}</h2>
                <span className={"badge " + job.status}>
                  {label(job.status)}
                </span>
              </div>
              <p>
                {job.appliedOn
                  ? "Applied " + dateOnly(job.appliedOn)
                  : "No application date"}
              </p>
              <h3>Job description</h3>
              <div className="description">
                {job.jobDescription || "No description saved."}
              </div>
              <Feedback error={remove.error} />
              <div className="row pager">
                <button className="outline" onClick={() => edit(true)}>
                  <Pencil size={15} />
                  Edit
                </button>
                <button
                  className="text danger"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this application and its analysis permanently?",
                      )
                    )
                      remove.mutate();
                  }}
                >
                  <Trash2 size={16} />
                  Delete
                </button>
              </div>
            </section>
            <Results job={job} />
          </div>
        </>
      )}
    </>
  );
}
function Results({ job }: { job: Job }) {
  const cache = useQueryClient(),
    id = job.id,
    path = "applications/" + id + "/analysis",
    queryKey = ["analysis", id];
  const { data, error, refetch, isPending } = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await request<Analysis>(path, "GET", undefined, signal);
      } catch (e) {
        if (e instanceof ApiError && e.code === "ANALYSIS_NOT_FOUND")
          return null;
        throw e;
      }
    },
  });
  const run = useMutation({
    mutationKey: queryKey,
    mutationFn: () => request<Analysis>(path, "POST"),
    onSuccess(result) {
      cache.setQueryData(queryKey, result);
      void cache.invalidateQueries({ queryKey });
    },
    onError(e) {
      if (
        e instanceof ApiError &&
        ["APPLICATION_CHANGED", "NOT_FOUND"].includes(e.code)
      )
        refresh(cache, id);
    },
  });
  return (
    <section className="card results">
      <h2 className="row">
        <Sparkles size={21} />
        Skill analysis
      </h2>
      {isPending ? (
        <Loading />
      ) : data ? (
        <>
          <p>{data.summary}</p>
          {data.isStale && (
            <p className="warning" role="status">
              The description changed. Re-analyze to update these results.
            </p>
          )}
          {(
            [
              ["Required", data.requiredSkills],
              ["Matched", data.matchedSkills],
              ["Missing", data.missingSkills],
            ] as const
          ).map(([title, names]) => (
            <div key={title}>
              <h3>{title} skills</h3>
              <div className="tags">
                {names.length
                  ? names.map((name) => (
                      <span className={title} key={name}>
                        {name}
                      </span>
                    ))
                  : "None"}
              </div>
            </div>
          ))}
          <Link href="/skills">Manage skills →</Link>
        </>
      ) : (
        !error && (
          <p>
            {job.jobDescription
              ? "Analyze this role to compare its requirements with your skills."
              : "Edit the application and save a description to enable analysis."}
          </p>
        )
      )}
      <Feedback error={error} retry={refetch} />
      <Feedback error={run.error} />
      {run.error instanceof ApiError &&
        run.error.code === "ANALYSIS_IN_PROGRESS" && (
          <button
            className="text"
            onClick={() => {
              run.reset();
              void refetch();
            }}
          >
            Refresh results
          </button>
        )}
      {run.isSuccess && <span role="status">Analysis updated.</span>}
      <button
        disabled={!job.jobDescription || run.isPending || isPending}
        onClick={() => run.mutate()}
      >
        {run.isPending ? "Analyzing…" : data ? "Re-analyze" : "Analyze"}
      </button>
    </section>
  );
}
