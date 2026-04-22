import { useEffect, useState } from "react";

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

export default function TeamView({ workspaceId }: { workspaceId: number | null }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<Invite[]>([]);
  const [sentInvites, setSentInvites] = useState<Invite[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [loadingInvites, setLoadingInvites] = useState(true);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;
  const userId = user?.user_id;

  // =========================
  // FETCH DATA
  // =========================
  const fetchData = async () => {
    if (!workspaceId || !userId) return;

    try {
      setLoadingMembers(true);
      setLoadingInvites(true);

      const [membersRes, incomingRes, sentRes] = await Promise.all([
        fetch(`http://localhost:5000/api/workspaces/${workspaceId}/members`),
        fetch(`http://localhost:5000/api/invites/incoming/${userId}`),
        fetch(`http://localhost:5000/api/invites/sent/${workspaceId}/${userId}`)
      ]);

      const membersData = await membersRes.json();
      const incomingData = await incomingRes.json();
      const sentData = await sentRes.json();

      console.log("🔥 Incoming:", incomingData);

      setMembers(membersData);
      setIncomingInvites(incomingData);
      setSentInvites(sentData);

    } catch (err) {
      console.error("❌ Fetch error:", err);
    } finally {
      setLoadingMembers(false);
      setLoadingInvites(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [workspaceId, userId]);

  // =========================
  // SEND INVITE 🔥
  // =========================
  const sendInvite = async () => {
    if (!inviteEmail) return;

    try {
      const res = await fetch("http://localhost:5000/api/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          workspace_id: workspaceId,
          email: inviteEmail,
          role: inviteRole,
          user_id: userId // 🔥 CRITICAL FIX
        })
      });

      if (!res.ok) throw new Error();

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
    if (!confirm("Remove this member?")) return;

    try {
      await fetch(
        `http://localhost:5000/api/workspaces/${workspaceId}/members/${uid}`,
        { method: "DELETE" }
      );

      setMembers((prev) => prev.filter((m) => m.user_id !== uid));
    } catch {
      alert("Failed to remove member");
    }
  };

  // =========================
  // ACCEPT / REJECT
  // =========================
  const acceptInvite = async (token: string) => {
    await fetch("http://localhost:5000/api/invite/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, user_id: userId })
    });
    fetchData();
  };

  const rejectInvite = async (token: string) => {
    await fetch("http://localhost:5000/api/invite/reject", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token })
    });
    fetchData();
  };

  if (!workspaceId) {
    return <p className="text-sm text-gray-400">No workspace selected</p>;
  }

  return (
    <div className="space-y-6">

      <h3 className="text-lg font-semibold">Team Collaboration</h3>

      {/* ========================= */}
      {/* INVITE FORM 🔥 */}
      {/* ========================= */}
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
          className="bg-black text-white px-4 py-2 rounded text-sm"
        >
          Invite
        </button>
      </div>

      {/* ========================= */}
      {/* INVITES */}
      {/* ========================= */}
      <div className="grid grid-cols-2 gap-6">

        {/* INCOMING */}
        <div className="border rounded-xl p-4 bg-white">
          <h4 className="text-sm font-semibold mb-3">Incoming Invites</h4>

          {loadingInvites ? (
            <p className="text-xs text-gray-400">Loading...</p>
          ) : incomingInvites.length === 0 ? (
            <p className="text-xs text-gray-400">No invites</p>
          ) : (
            incomingInvites.map((inv) => (
              <div key={inv.invite_id} className="flex justify-between border p-2 rounded mb-2">
                <div>
                  <p className="text-sm font-medium">{inv.inviter_username}</p>
                  <p className="text-xs text-gray-500">{inv.inviter_email}</p>
                  <p className="text-xs text-gray-400">
                    Invited you as <b>{inv.role}</b>
                  </p>
                </div>

                <div className="flex gap-2">
                  <button onClick={() => acceptInvite(inv.token)} className="bg-green-600 text-white px-2 py-1 text-xs rounded">Accept</button>
                  <button onClick={() => rejectInvite(inv.token)} className="bg-red-500 text-white px-2 py-1 text-xs rounded">Reject</button>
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
              <div key={inv.invite_id} className="flex justify-between border p-2 rounded mb-2">
                <div>
                  <p className="text-sm">{inv.email}</p>
                  <p className="text-xs text-gray-400">{inv.role}</p>
                </div>

                <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                  {inv.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ========================= */}
      {/* MEMBERS */}
      {/* ========================= */}
      <div className="border rounded-xl bg-white p-5">
        {loadingMembers ? (
          <p className="text-sm text-gray-400">Loading members...</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-gray-500">No members</p>
        ) : (
          members.map((member) => (
            <div key={member.id} className="flex justify-between border p-3 rounded mb-2">
              <div>
                <p className="text-sm font-medium">{member.username}</p>
                <p className="text-xs text-gray-400">{member.email}</p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                  {member.role}
                </span>

                {member.role !== "owner" && (
                  <button
                    onClick={() => removeMember(member.user_id)}
                    className="text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded"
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