"use client";
import { useEffect, useState, ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  MutationCache,
  QueryCache,
  useQuery,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BriefcaseBusiness,
  Shapes,
  LogOut,
} from "lucide-react";
import { ApiError, request, User } from "@/lib/api";
import { Brand, Feedback, Loading } from "@/components/ui";

export default function Shell({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const expired = (e: Error) => {
      if (e instanceof ApiError && e.code === "UNAUTHENTICATED") {
        cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
        cache.getMutationCache().clear();
        cache.setQueryData(["session"], null);
      }
    };
    const cache = new QueryClient({
      queryCache: new QueryCache({ onError: expired }),
      mutationCache: new MutationCache({ onError: expired }),
      defaultOptions: {
        queries: { retry: false, staleTime: 15000 },
        mutations: { retry: false },
      },
    });
    return cache;
  });
  return (
    <QueryClientProvider client={client}>
      <Gate>{children}</Gate>
    </QueryClientProvider>
  );
}
async function session({ signal }: { signal: AbortSignal }) {
  try {
    return await request<User>("auth/me", "GET", undefined, signal);
  } catch (e) {
    if (e instanceof ApiError && e.code === "UNAUTHENTICATED") return null;
    throw e;
  }
}
function Gate({ children }: { children: ReactNode }) {
  const path = usePathname(),
    router = useRouter(),
    cache = useQueryClient();
  const auth = path === "/login" || path === "/register";
  const {
    data: user,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ["session"],
    queryFn: session,
    refetchInterval: auth ? false : 60000,
  });
  const logout = useMutation({
    mutationFn: () => request<void>("auth/logout", "POST"),
    onSuccess() {
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
      cache.getMutationCache().clear();
      cache.setQueryData(["session"], null);
      router.replace("/login");
    },
  });
  useEffect(() => {
    if (isPending || error) return;
    if (user && (auth || path === "/")) router.replace("/dashboard");
    else if (!user && !auth) {
      if (path !== "/" && !logout.isSuccess) {
        cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
        void request("auth/logout", "POST").catch(() => undefined);
      }
      router.replace("/login");
    }
  }, [user, path, auth, router, isPending, error, cache, logout.isSuccess]);
  useEffect(() => {
    document.querySelector("h1")?.focus();
  }, [path]);
  if (error)
    return (
      <main>
        <Feedback error={error} retry={refetch} />
      </main>
    );
  if (isPending || path === "/" || Boolean(user) === auth)
    return (
      <main>
        <Loading />
      </main>
    );
  if (!user) return <main className="auth">{children}</main>;
  return (
    <>
      <header>
        <div className="bar">
          <Link href="/dashboard">
            <Brand />
          </Link>
          <nav>
            {(
              [
                ["Dashboard", "/dashboard", LayoutDashboard],
                ["Applications", "/applications", BriefcaseBusiness],
                ["Skills", "/skills", Shapes],
              ] as const
            ).map(([text, url, Icon]) => (
              <Link
                aria-current={path.startsWith(url) ? "page" : undefined}
                href={url}
                key={url}
              >
                <Icon size={17} />
                {text}
              </Link>
            ))}
          </nav>
          <div className="row">
            <span className="avatar" title={user.email}>
              {user.email[0].toUpperCase()}
            </span>
            <button
              className="text"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              aria-label="Sign out"
            >
              <LogOut size={18} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main>
        <Feedback error={logout.error} />
        {children}
      </main>
    </>
  );
}
