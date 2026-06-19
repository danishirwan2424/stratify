import { useEffect, useState, useCallback } from "react";

type Member = {
  id: number;
  user_id: number;
  username: string;
  email: string;
  role: string;
};

type Invite = {
  invite_id: number;
  email: string;
  role: string;
  status: string;
  token: string;
  inviter_username: string;
  inviter_email: string;
};

function getCurrentUser(): { user_id: number } | null {
  try {
    const raw = sessionStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user_id || typeof parsed.user_id !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function TeamView({ workspaceId }: { workspaceId: number | null }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<Invite[]>([]);
  const [sentInvites, setSentInvites] = useState<Invite[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [loadingInvites, setLoadingInvites] = useState(true);
  const [acceptingToken, setAcceptingToken] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  useEffect(() => {
    const user = getCurrentUser();
    if (user) setCurrentUserId(user.user_id);
  }, []);

  // =========================
  // FETCH DATA
  // =========================
  const fetchData = useCallback(async () => {
    if (!workspaceId || !currentUserId) return;

    try {
      setLoadingMembers(true);
      setLoadingInvites(true);

      const token = sessionStorage.getItem("token");
      const headers = { Authorization: `Bearer ${token}` };

      const [membersRes, incomingRes, sentRes] = await Promise.all([
        fetch(`http://localhost:5000/api/workspaces/${workspaceId}/members`, { headers }),
        fetch(`http://localhost:5000/api/invites/incoming/${currentUserId}`, { headers }),
        fetch(`http://localhost:5000/api/invites/sent/${workspaceId}/${currentUserId}`, { headers }),
      ]);

      const [membersData, incomingData, sentData] = await Promise.all([
        membersRes.json(),
        incomingRes.json(),
        sentRes.json(),
      ]);

      setMembers(Array.isArray(membersData) ? membersData : []);
      setIncomingInvites(Array.isArray(incomingData) ? incomingData : []);
      setSentInvites(Array.isArray(sentData) ? sentData : []);
    } catch (err) {
      console.error("❌ Fetch error:", err);
    } finally {
      setLoadingMembers(false);
      setLoadingInvites(false);
    }
  }, [workspaceId, currentUserId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // =========================
  // SEND INVITE
  // =========================
  const sendInvite = async () => {
    if (!inviteEmail || !currentUserId) return;

    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://localhost:5000/api/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          workspace_id: workspaceId,
          email: inviteEmail,
          role: inviteRole,
          user_id: currentUserId,
        }),
      });

      if (!res.ok) throw new Error("Invite failed");
      setInviteEmail("");
      fetchData();
    } catch (err) {
      console.error("❌ Invite error:", err);
      alert("Failed to send invite");
    }
  };

  // =========================
  // REMOVE MEMBER
  // =========================
  const removeMember = async (uid: number) => {
    if (!confirm("Remove this member?") || !workspaceId) return;

    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch(
        `http://localhost:5000/api/workspaces/${workspaceId}/members/${uid}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!res.ok) throw new Error();
      setMembers((prev) => prev.filter((m) => m.user_id !== uid));
    } catch {
      alert("Failed to remove member");
    }
  };

  // =========================
  // ACCEPT INVITE
  // ✅ FIX 1: Calls port 8000 (FastAPI) correctly — this was already right.
  // ✅ FIX 2: Now checks res.ok before proceeding — previously it called
  //           fetchData() even on a failed accept, hiding errors silently.
  // ✅ FIX 3: Dispatches a native browser CustomEvent "invite-accepted" after
  //           success. RecentView listens for this event and re-fetches its
  //           dashboard list immediately — no prop drilling, no shared state
  //           needed. This is the missing link that caused shared dashboards
  //           to not appear until a manual page refresh.
  // =========================
  const acceptInvite = async (inviteToken: string) => {
    if (!currentUserId) return;
    setAcceptingToken(inviteToken);

    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://localhost:8000/api/invite/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: inviteToken, user_id: currentUserId }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.detail || `Server error ${res.status}`);
      }

      const data = await res.json();

      if (data.status === "already_accepted") {
        alert("This invitation was already accepted.");
        return;
      }

      // ✅ Refresh TeamView's own data (members + invites list)
      await fetchData();

      // ✅ KEY FIX: Tell RecentView to re-fetch dashboards.
      // RecentView is a sibling component — it has no way to know an invite
      // was just accepted unless we signal it. A native CustomEvent is the
      // cleanest approach: zero dependencies, works across any component tree.
      window.dispatchEvent(new CustomEvent("invite-accepted"));

    } catch (err: any) {
      console.error("❌ Accept error:", err);
      alert(`Failed to accept invite: ${err?.message || "Unknown error"}`);
    } finally {
      setAcceptingToken(null);
    }
  };

  // =========================
  // REJECT INVITE
  // =========================
  const rejectInvite = async (inviteToken: string) => {
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://localhost:5000/api/invite/reject", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: inviteToken }),
      });

      if (!res.ok) throw new Error();
      fetchData();
    } catch (err) {
      console.error("❌ Reject error:", err);
      alert("Failed to reject invite");
    }
  };

  if (!workspaceId) {
    return <p className="text-sm text-gray-400 p-4">No workspace selected</p>;
  }

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold">Team Collaboration</h3>

      {/* INVITE FORM */}
      <div className="bg-white p-4 rounded-xl border flex gap-2">
        <input
          type="email"
          placeholder="Enter email..."
          value={inviteEmail}
          onChange={(e) => setInviteEmail(e.target.value)}
          className="flex-1 px-3 py-2 border rounded text-sm"
        />
        <select
          value={inviteRole}
          onChange={(e) => setInviteRole(e.target.value)}
          className="px-2 border rounded text-sm"
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
        <button
          onClick={sendInvite}
          className="bg-black text-white px-4 py-2 rounded text-sm hover:bg-gray-800 transition"
        >
          Invite
        </button>
      </div>

      {/* INVITES SECTION */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* INCOMING */}
        <div className="border rounded-xl p-4 bg-white">
          <h4 className="text-sm font-semibold mb-3">Incoming Invites</h4>

          {loadingInvites ? (
            <p className="text-xs text-gray-400">Loading...</p>
          ) : incomingInvites.length === 0 ? (
            <p className="text-xs text-gray-400">No invites</p>
          ) : (
            incomingInvites.map((inv) => (
              <div
                key={inv.invite_id}
                className="flex justify-between items-center border p-2 rounded mb-2 bg-gray-50"
              >
                <div>
                  <p className="text-sm font-medium">{inv.inviter_username}</p>
                  <p className="text-xs text-gray-500">{inv.inviter_email}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Invited you as <span className="font-semibold">{inv.role}</span>
                  </p>
                </div>

                <div className="flex gap-1">
                  <button
                    onClick={() => acceptInvite(inv.token)}
                    disabled={acceptingToken === inv.token}
                    className="bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-2 py-1 text-xs rounded transition"
                  >
                    {acceptingToken === inv.token ? "Joining..." : "Accept"}
                  </button>
                  <button
                    onClick={() => rejectInvite(inv.token)}
                    disabled={acceptingToken === inv.token}
                    className="bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white px-2 py-1 text-xs rounded transition"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* SENT */}
        <div className="border rounded-xl p-4 bg-white">
          <h4 className="text-sm font-semibold mb-3">Sent Invites</h4>

          {loadingInvites ? (
            <p className="text-xs text-gray-400">Loading...</p>
          ) : sentInvites.length === 0 ? (
            <p className="text-xs text-gray-400">No sent invites</p>
          ) : (
            sentInvites.map((inv) => (
              <div
                key={inv.invite_id}
                className="flex justify-between items-center border p-2 rounded mb-2 bg-gray-50"
              >
                <div>
                  <p className="text-sm font-medium text-gray-800">{inv.email}</p>
                  <p className="text-xs text-gray-400 capitalize">{inv.role}</p>
                </div>
                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded border border-gray-200 capitalize">
                  {inv.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* MEMBERS LIST */}
      <div className="border rounded-xl bg-white p-5">
        <h4 className="text-sm font-semibold mb-3">Workspace Members</h4>
        {loadingMembers ? (
          <p className="text-sm text-gray-400">Loading members...</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-gray-500">No members</p>
        ) : (
          members.map((member) => (
            <div
              key={member.id}
              className="flex justify-between items-center border p-3 rounded mb-2 hover:bg-gray-50 transition"
            >
              <div>
                <p className="text-sm font-medium text-gray-800">{member.username}</p>
                <p className="text-xs text-gray-400">{member.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded border capitalize">
                  {member.role}
                </span>
                {member.role !== "owner" && (
                  <button
                    onClick={() => removeMember(member.user_id)}
                    className="text-xs text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 px-2 py-1 rounded transition"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}