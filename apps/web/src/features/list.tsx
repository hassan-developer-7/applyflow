"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowRight, ChevronRight, BriefcaseBusiness } from "lucide-react";
import { useState } from "react";
import {
  request,
  Job,
  Page,
  Stats,
  statuses,
  dateOnly,
  label,
} from "@/lib/api";
import { Feedback, Title, Add, Options, Loading } from "@/components/ui";

function useJobs(status: string, page: number, size: number) {
  return useQuery({
    queryKey: ["applications", status, page, size],
    queryFn: ({ signal }) =>
      request<Page>(
        "applications?page=" +
          page +
          "&pageSize=" +
          size +
          (status ? "&status=" + status : ""),
        "GET",
        undefined,
        signal,
      ),
  });
}
function Rows({ items }: { items: Job[] }) {
  return (
    <ul className="jobs">
      {items.map((job) => (
        <li key={job.id}>
          <Link href={"/applications/" + job.id}>
            <span className="monogram">{job.company[0]}</span>
            <div>
              <strong>{job.jobTitle}</strong>
              <p>{job.company}</p>
            </div>
            <span className={"badge " + job.status}>{label(job.status)}</span>
            <span className="date">
              {job.appliedOn ? dateOnly(job.appliedOn) : "No date"}
            </span>
            <ChevronRight size={17} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
function Empty() {
  return (
    <div className="empty">
      <BriefcaseBusiness />
      <h3>No applications yet</h3>
      <p>Save a role to start tracking your progress.</p>
      <Link href="/applications/new">Add your first application →</Link>
    </div>
  );
}
export function Dashboard() {
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: ({ signal }) =>
      request<Stats>("dashboard/stats", "GET", undefined, signal),
  });
  const jobs = useJobs("", 1, 5);
  return (
    <>
      <Title action={<Add />}>Dashboard</Title>
      <section className="card">
        <h2>Application overview</h2>
        {stats.isPending ? (
          <Loading />
        ) : stats.error ? (
          <Feedback error={stats.error} retry={stats.refetch} />
        ) : (
          <div className="counts">
            <div>
              <span>Total applications</span>
              <b>{stats.data.total}</b>
            </div>
            {statuses.map((s) => (
              <div key={s}>
                <span>
                  <i className={s} />
                  {label(s)}
                </span>
                <b>{stats.data.byStatus[s]}</b>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <div className="spread">
          <h2>Recent applications</h2>
          <Link className="row" href="/applications">
            View all <ArrowRight size={16} />
          </Link>
        </div>
        {jobs.isPending ? (
          <Loading />
        ) : jobs.error ? (
          <Feedback error={jobs.error} retry={jobs.refetch} />
        ) : jobs.data.items.length ? (
          <Rows items={jobs.data.items} />
        ) : (
          <Empty />
        )}
      </section>
    </>
  );
}
export function List() {
  const [filter, set] = useState(""),
    [page, go] = useState(1);
  const { data, error, refetch, isPending } = useJobs(filter, page, 10);
  return (
    <>
      <Title action={<Add />}>Applications</Title>
      <section className="card">
        <div className="spread">
          <h2>
            {data?.total ?? "…"} {data?.total === 1 ? "role" : "roles"}
          </h2>
          <select
            aria-label="Filter by status"
            value={filter}
            onChange={(e) => {
              set(e.target.value);
              go(1);
            }}
          >
            <option value="">All statuses</option>
            <Options />
          </select>
        </div>
        {isPending ? (
          <Loading />
        ) : error ? (
          <Feedback error={error} retry={refetch} />
        ) : data.items.length ? (
          <Rows items={data.items} />
        ) : filter ? (
          <div className="empty">
            No applications match this status.{" "}
            <button className="text" onClick={() => set("")}>
              Clear filter
            </button>
          </div>
        ) : (
          <Empty />
        )}
        {data && (page > 1 || data.total > 10) && (
          <div className="spread pager">
            <button
              className="outline"
              disabled={page === 1}
              onClick={() => go(page - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, Math.ceil(data.total / 10))}
            </span>
            <button
              className="outline"
              disabled={page * 10 >= data.total}
              onClick={() => go(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}
