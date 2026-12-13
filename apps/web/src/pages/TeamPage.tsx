import type { FormEvent } from "react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";

interface TeamUser {
  userId: string;
  email: string;
  name: string;
  role: string;
}

export function TeamPage() {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const users = useQuery({
    queryKey: ["org-users"],
    queryFn: async (): Promise<TeamUser[]> => {
      const token = await client?.getAccessToken();
      const res = await fetch("/api/org/users", {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Could not load team");
      const body = (await res.json()) as { users: TeamUser[] };
      return body.users;
    },
  });

  const invite = useMutation({
    mutationFn: async (input: { email: string; name: string; role: string }) => {
      const token = await client?.getAccessToken();
      const res = await fetch("/api/org/users", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: { message?: string } };
        throw new Error(body.error?.message ?? "Invite failed");
      }
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["org-users"] });
    },
    onError: (err: Error) => setError(err.message),
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    invite.mutate({
      email: String(form.get("email") ?? ""),
      name: String(form.get("name") ?? ""),
      role: String(form.get("role") ?? "contributor"),
    });
    event.currentTarget.reset();
  }

  return (
    <section className="space-y-8">
      <div>
        <h1 className="text-3xl">Team</h1>
        <p className="mt-2 opacity-80">
          Invite owners of the security program — never student records.
        </p>
      </div>

      <form className="grid max-w-xl gap-3" onSubmit={onSubmit}>
        <h2 className="text-lg font-semibold">Invite someone</h2>
        <input
          name="name"
          required
          placeholder="Name"
          className="rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
        />
        <input
          name="email"
          type="email"
          required
          placeholder="Email"
          className="rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
        />
        <select
          name="role"
          className="rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
          defaultValue="contributor"
        >
          <option value="admin">Admin</option>
          <option value="contributor">Contributor</option>
          <option value="auditor">Auditor</option>
        </select>
        <button
          type="submit"
          className="justify-self-start rounded-xl bg-[var(--accent)] px-4 py-2 text-sm text-white"
        >
          Send invite
        </button>
        {error && (
          <p className="text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
      </form>

      <div>
        <h2 className="mb-3 text-lg font-semibold">People</h2>
        {users.data && (
          <ul className="space-y-2">
            {users.data.map((user) => (
              <li key={user.userId} className="flex flex-wrap gap-3 text-sm">
                <span>{user.name}</span>
                <span className="mono opacity-70">{user.email}</span>
                <span className="opacity-60">{user.role}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
