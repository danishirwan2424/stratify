import { useEffect, useMemo, useState } from "react";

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

export default function WorkspacesPage({
  workspaces,
  refresh,
}: WorkspacesPageProps) {
  const [members, setMembers] = useState<MembersMap>({});
  const [expanded, setExpanded] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!workspaces?.length) {
      refresh();
    }
  }, [refresh, workspaces]);

  const filteredWorkspaces = useMemo(() => {
    return (
      workspaces?.filter((w) =>
        w.name.toLowerCase().includes(search.toLowerCase())
      ) || []
    );
  }, [workspaces, search]);

  const fetchMembers = async (workspaceId: number) => {
    try {
      const data = await apiFetch(
        `/api/workspaces/${workspaceId}/members`
      );

      setMembers((prev) => ({
        ...prev,
        [workspaceId]: data,
      }));
    } catch (err) {
      console.error("Failed to fetch members:", err);
    }
  };

  const toggleMembers = (workspaceId: number) => {
    if (expanded === workspaceId) {
      setExpanded(null);
    } else {
      setExpanded(workspaceId);

      if (!members[workspaceId]) {
        fetchMembers(workspaceId);
      }
    }
  };

  const deleteWorkspace = async (id: number) => {
    if (
      !confirm(
        "Delete this workspace? This action cannot be undone."
      )
    )
      return;

    try {
      setDeletingId(id);

      await apiFetch(`/admin/workspaces/${id}`, {
        method: "DELETE",
      });

      alert("Workspace deleted successfully.");
      refresh();
    } catch (err) {
      const error = err as Error;
      alert(error.message);
    } finally {
      setDeletingId(null);
    }
  };

  const transferOwnership = async (
    workspaceId: number,
    newOwnerId: number
  ) => {
    if (
      !confirm(
        "Transfer ownership to this member?"
      )
    )
      return;

    try {
      await apiFetch(
        `/admin/workspaces/${workspaceId}/transfer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            new_owner_id: newOwnerId,
          }),
        }
      );

      alert("Ownership transferred.");
      refresh();
    } catch (err) {
      const error = err as Error;
      alert(error.message);
    }
  };

  const removeMember = async (
    workspaceId: number,
    userId: number
  ) => {
    if (!confirm("Remove this member?")) return;

    try {
      await apiFetch(
        `/api/workspaces/${workspaceId}/members/${userId}`,
        {
          method: "DELETE",
        }
      );

      await fetchMembers(workspaceId);

      alert("Member removed.");
    } catch (err) {
      const error = err as Error;
      alert(error.message);
    }
  };

  const totalMembers = Object.values(members).flat().length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold">
          Workspace Management
        </h2>

        <p className="text-gray-500 text-sm mt-1">
          Manage workspaces, members and ownership.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">
            Total Workspaces
          </p>

          <h3 className="text-3xl font-bold mt-1">
            {workspaces?.length || 0}
          </h3>
        </div>

        <div className="bg-white border rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">
            Loaded Members
          </p>

          <h3 className="text-3xl font-bold mt-1">
            {totalMembers}
          </h3>
        </div>

        <div className="bg-white border rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">
            Expanded Workspace
          </p>

          <h3 className="text-3xl font-bold mt-1">
            {expanded ? 1 : 0}
          </h3>
        </div>
      </div>

      {/* Search */}
      <div>
        <input
          type="text"
          placeholder="Search workspace..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Empty State */}
      {filteredWorkspaces.length === 0 && (
        <div className="border border-dashed rounded-xl bg-gray-50 p-10 text-center">
          <h3 className="font-semibold text-lg">
            No Workspaces Found
          </h3>

          <p className="text-gray-500 text-sm mt-2">
            No workspace matches your search.
          </p>
        </div>
      )}

      {/* Workspace Cards */}
      <div className="space-y-4">
        {filteredWorkspaces.map((w) => (
          <div
            key={w.workspace_id}
            className="bg-white border rounded-xl shadow-sm hover:shadow-md transition"
          >
            <div className="p-5">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold text-lg">
                    {w.name}
                  </h3>

                  <div className="flex gap-2 mt-2 flex-wrap">
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                      Workspace
                    </span>

                    <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded-full">
                      Owner #{w.owner_user_id}
                    </span>

                    <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                      {members[w.workspace_id]?.length || 0} Members
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      toggleMembers(w.workspace_id)
                    }
                    className="text-sm bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-lg"
                  >
                    {expanded === w.workspace_id
                      ? "Hide Members"
                      : "View Members"}
                  </button>

                  <button
                    disabled={
                      deletingId === w.workspace_id
                    }
                    onClick={() =>
                      deleteWorkspace(w.workspace_id)
                    }
                    className={`text-sm px-3 py-2 rounded-lg text-white ${
                      deletingId === w.workspace_id
                        ? "bg-gray-400"
                        : "bg-red-500 hover:bg-red-600"
                    }`}
                  >
                    {deletingId === w.workspace_id
                      ? "Deleting..."
                      : "Delete"}
                  </button>
                </div>
              </div>

              {expanded === w.workspace_id && (
                <div className="mt-5 pt-4 border-t">
                  <h4 className="font-medium mb-3">
                    Workspace Members
                  </h4>

                  {!members[w.workspace_id] ? (
                    <p className="text-sm text-gray-500">
                      Loading members...
                    </p>
                  ) : members[w.workspace_id].length === 0 ? (
                    <p className="text-sm text-gray-500">
                      No members found.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {members[w.workspace_id].map(
                        (m) => (
                          <div
                            key={m.user_id}
                            className="flex justify-between items-center border rounded-lg p-3 bg-gray-50"
                          >
                            <div>
                              <p className="font-medium">
                                {m.username}
                              </p>

                              <p className="text-xs text-gray-500">
                                {m.email}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`text-xs px-2 py-1 rounded-full ${
                                  m.role === "owner"
                                    ? "bg-yellow-100 text-yellow-700"
                                    : m.role === "admin"
                                    ? "bg-purple-100 text-purple-700"
                                    : "bg-gray-100 text-gray-700"
                                }`}
                              >
                                {m.role}
                              </span>

                              <button
                                onClick={() =>
                                  transferOwnership(
                                    w.workspace_id,
                                    m.user_id
                                  )
                                }
                                className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                              >
                                Make Owner
                              </button>

                              <button
                                onClick={() =>
                                  removeMember(
                                    w.workspace_id,
                                    m.user_id
                                  )
                                }
                                className="text-xs bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}