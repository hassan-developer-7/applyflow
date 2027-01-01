"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { ApiError, request, Skill } from "@/lib/api";
import { Feedback, Field, Title, attrs, Loading } from "@/components/ui";
export default function Skills() {
  const cache = useQueryClient();
  const [editing, set] = useState<Skill | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const skills = useQuery({
    queryKey: ["skills"],
    queryFn: ({ signal }) =>
      request<{ items: Skill[] }>("skills", "GET", undefined, signal),
  });
  const save = useMutation({
    mutationFn: async ({ name, remove }: { name?: string; remove?: Skill }) => {
      if (remove) {
        await request("skills/" + remove.id, "DELETE");
        return "Skill removed.";
      }
      await request(
        editing ? "skills/" + editing.id : "skills",
        editing ? "PATCH" : "POST",
        { name },
      );
      return editing ? "Skill renamed." : "Skill added.";
    },
    onSuccess() {
      set(null);
      if (input.current) {
        input.current.value = "";
        input.current.focus();
      }
      void cache.invalidateQueries({ queryKey: ["skills"] });
      void cache.invalidateQueries({ queryKey: ["analysis"] });
    },
  });
  function edit(skill: Skill | null) {
    save.reset();
    set(skill);
    if (input.current) {
      input.current.value = skill?.name ?? "";
      input.current.focus();
    }
  }
  const issue =
    save.error instanceof ApiError && save.error.code === "SKILL_ALREADY_EXISTS"
      ? new ApiError(save.error.code, save.error.message, {
          name: ["This skill is already in your profile."],
        })
      : save.error;
  return (
    <>
      <Title>Skills</Title>
      <section className="card">
        <h2>Your skill profile</h2>
        <p>
          Keep this list up to date. Matches refresh automatically in your saved
          analyses.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ name: input.current?.value });
          }}
        >
          <Field
            name="name"
            title={editing ? "Rename skill" : "Skill name"}
            error={issue}
          >
            <div className="row">
              <input
                {...attrs("name")}
                ref={input}
                required
                placeholder="e.g. TypeScript"
              />
              <button disabled={save.isPending}>
                {editing ? (
                  "Save"
                ) : (
                  <>
                    <Plus size={16} />
                    Add skill
                  </>
                )}
              </button>
              {editing && (
                <button
                  className="text"
                  type="button"
                  onClick={() => edit(null)}
                >
                  Cancel
                </button>
              )}
            </div>
          </Field>
          <Feedback error={save.error} />
          {save.data && <span role="status">{save.data}</span>}
        </form>
        {skills.isPending ? (
          <Loading />
        ) : skills.error ? (
          <Feedback error={skills.error} retry={skills.refetch} />
        ) : !skills.data.items.length ? (
          <p>No skills yet. Add your first skill above.</p>
        ) : (
          <ul>
            {skills.data.items.map((s) => (
              <li className="spread skill" key={s.id}>
                <strong>{s.name}</strong>
                <div className="row">
                  <button
                    disabled={save.isPending}
                    className="text"
                    aria-label={"Rename " + s.name}
                    onClick={() => edit(s)}
                  >
                    <Pencil size={17} />
                  </button>
                  <button
                    disabled={save.isPending}
                    className="text danger"
                    aria-label={"Remove " + s.name}
                    onClick={() => {
                      if (confirm("Remove " + s.name + " from your skills?"))
                        save.mutate({ remove: s });
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
