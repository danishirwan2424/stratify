import { useEffect, useState } from "react";

const API_BASE = "http://127.0.0.1:8000";

type Workspace = {
  workspace_id: number;
  name: string;
  owner_user_id: number;
};

type Member = {
  user_id: number;
  username: string;
  email: string;
  role: string;
};

type MembersMap = Record<number, Member[]>;

type WorkspacesPageProps = {
  workspaces?: Workspace[];
  refresh: () => void;
};

async function apiFetch(url: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${url}`, options);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API Error: ${res.status} - ${text}`);
  }
  return res.json();
}

export default function WorkspacesPage({ workspaces, refresh }: WorkspacesPageProps) {
  const [members, setMembers] = useState<MembersMap>({});
  const [expanded, setExpanded] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    if (!workspaces?.length) refresh();
  }, [refresh, workspaces]);

  const fetchMembers = async (workspaceId: number) => {
    try {
      const data = await apiFetch(`/admin/workspaces/${workspaceId}/members`);
      setMembers((prev) => ({ ...prev, [workspaceId]: data }));
    } catch (err) {
      console.error("Failed to fetch members:", err);
    }
  };

  const toggleMembers = (workspaceId: number) => {
    if (expanded === workspaceId) {
      setExpanded(null);
    } else {
      setExpanded(workspaceId);
      if (!members[workspaceId]) fetchMembers(workspaceId);
    }
  };

  const deleteWorkspace = async (id: number) => {
    if (!confirm("Delete this workspace? This cannot be undone.")) return;
    try {
      setDeletingId(id);
      await apiFetch(`/admin/workspaces/${id}`, { method: "DELETE" });
      alert("Workspace deleted");
      refresh();
    } catch (err) {
      const error = err as Error;
      alert(error.message);
    } finally {
      setDeletingId(null);
    }
  };

  const transferOwnership = async (workspaceId: number, newOwnerId: number) => {
    try {
      await apiFetch(`/admin/workspaces/${workspaceId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_owner_id: newOwnerId }),
      });
      alert("Ownership transferred");
      refresh();
    } catch (err) {
      const error = err as Error;
      alert(error.message);
    }
  };

  return (
    <div>
      <h3 className="text-xl font-semibold mb-4">Workspace Management</h3>

      <div className="space-y-4">
        {workspaces?.length === 0 && (
          <p className="text-gray-400 text-sm">No workspaces found</p>
        )}

        {workspaces?.map((w: Workspace) => (
          <div
            key={w.workspace_id}
            className="border rounded-xl p-4 bg-white shadow-sm hover:shadow-md transition"
          >
            <div className="flex justify-between items-center">
              <div>
                <p className="font-semibold">{w.name}</p>
                <p className="text-xs text-gray-400">Owner ID: {w.owner_user_id}</p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => toggleMembers(w.workspace_id)}
                  className="text-xs bg-gray-100 px-2 py-1 rounded hover:bg-gray-200"
                >
                  {expanded === w.workspace_id ? "Hide Members" : "View Members"}
                </button>

                <button
                  onClick={() => deleteWorkspace(w.workspace_id)}
                  disabled={deletingId === w.workspace_id}
                  className={`text-xs px-2 py-1 rounded text-white ${
                    deletingId === w.workspace_id
                      ? "bg-gray-400"
                      : "bg-red-500 hover:bg-red-600"
                  }`}
                >
                  {deletingId === w.workspace_id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>

            <div
              className={`transition-all duration-300 ease-in-out overflow-hidden ${
                expanded === w.workspace_id
                  ? "max-h-125 opacity-100 mt-4 border-t pt-3"
                  : "max-h-0 opacity-0"
              }`}
            >
              <h4 className="text-sm font-medium mb-2">Members</h4>

              {!members[w.workspace_id] ? (
                <p className="text-xs text-gray-400">Loading members...</p>
              ) : members[w.workspace_id].length === 0 ? (
                <p className="text-xs text-gray-400">No members found</p>
              ) : (
                members[w.workspace_id].map((m) => (
                  <div
                    key={m.user_id}
                    className="flex justify-between items-center text-sm border p-2 rounded mb-2"
                  >
                    <div>
                      <p>{m.username}</p>
                      <p className="text-xs text-gray-400">{m.email}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                        {m.role}
                      </span>
                      <button
                        onClick={() => transferOwnership(w.workspace_id, m.user_id)}
                        className="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700"
                      >
                        Make Owner
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
