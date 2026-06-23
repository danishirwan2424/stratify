import { useEffect, useState, useCallback } from "react";

type IncomingInvite = {
  invite_id: number;
  email: string;
  role: string;
  status: string;
  token: string;
  inviter_username: string;
  inviter_email: string;
  workspace_name: string;
};

type SentInvite = {
  invite_id: number;
  email: string;
  role: string;
  status: string;
  token: string;
  workspace_name: string;
};

function getCurrentUser(): { user_id: number } | null {
  try {
    const raw = sessionStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const actualId = parsed?.user_id || parsed?.id;
    if (!actualId || typeof actualId !== "number") return null;
    return { user_id: actualId };
  } catch {
    return null;
  }
}

function getInitials(name: string) {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
}

const AVATAR_COLORS = [
  { bg: "bg-blue-100", text: "text-blue-700" },
  { bg: "bg-amber-100", text: "text-amber-700" },
  { bg: "bg-purple-100", text: "text-purple-700" },
  { bg: "bg-teal-100", text: "text-teal-700" },
];

function avatarColor(name: string) {
  const i = name.charCodeAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[i];
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending:  "bg-amber-100 text-amber-700",
    accepted: "bg-green-100 text-green-700",
    rejected: "bg-red-100 text-red-700",
  };
  const label: Record<string, string> = {
    pending:  "Pending",
    accepted: "Accepted",
    rejected: "Declined",
  };
  return (
    <span className={`text-xs px-2.5 py-1 rounded-full font-medium capitalize ${map[status] ?? "bg-gray-100 text-gray-600"}`}>
      {label[status] ?? status}
    </span>
  );
}

export default function TeamView({ workspaceId }: { workspaceId: number | null }) {
  const [activeTab, setActiveTab]         = useState<"incoming" | "sent">("incoming");
  const [incomingInvites, setIncomingInvites] = useState<IncomingInvite[]>([]);
  const [sentInvites, setSentInvites]     = useState<SentInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(true);
  const [acceptingToken, setAcceptingToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  useEffect(() => {
    const user = getCurrentUser();
    if (user) setCurrentUserId(user.user_id);
  }, []);

const fetchData = useCallback(async () => {
  console.log("workspaceId:", workspaceId);
  console.log("currentUserId:", currentUserId);

  if (!workspaceId || !currentUserId) return;

  try {
    setLoadingInvites(true);

    const token = sessionStorage.getItem("token");
    const headers = { Authorization: `Bearer ${token}` };

    console.log(
      `Fetching sent invites for user ${currentUserId}`
    );

const [sentRes, incomingRes] = await Promise.all([
  fetch(
    `http://127.0.0.1:8000/api/invites/sent/user/${workspaceId}`,
    { headers }
  ),
  fetch(
    `http://127.0.0.1:8000/api/invites/incoming/${currentUserId}`,
    { headers }
  ),
]);

    const [sentData, incomingData] = await Promise.all([
      sentRes.json(),
      incomingRes.json(),
    ]);

    console.log("Sent Invites:", sentData);

    setSentInvites(Array.isArray(sentData) ? sentData : []);
    setIncomingInvites(Array.isArray(incomingData) ? incomingData : []);
  } finally {
    setLoadingInvites(false);
  }
}, [workspaceId, currentUserId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const acceptInvite = async (inviteToken: string) => {
    if (!currentUserId) return;
    setAcceptingToken(inviteToken);
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://127.0.0.1:8000/api/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ token: inviteToken, user_id: currentUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || `Server error ${res.status}`);
      if (data.status === "already_accepted") { alert("Already accepted."); return; }
      await fetchData();
      sessionStorage.setItem("pendingDashboardRefresh", "1");
      window.dispatchEvent(new CustomEvent("invite-accepted"));
    } catch (err: any) {
      alert(`Failed to accept: ${err?.message || "Unknown error"}`);
    } finally {
      setAcceptingToken(null);
    }
  };

  const rejectInvite = async (inviteToken: string) => {
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://127.0.0.1:8000/api/invite/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ token: inviteToken }),
      });
      if (!res.ok) throw new Error();
      fetchData();
    } catch {
      alert("Failed to decline invite");
    }
  };

  if (!workspaceId) {
    return <p className="text-sm text-gray-400 p-4">No workspace selected</p>;
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold">Team Invitations</h3>

      {/* TABS */}
      <div className="flex border border-gray-200 rounded-lg overflow-hidden w-fit text-sm">
        <button
          onClick={() => setActiveTab("incoming")}
          className={`px-5 py-2 font-medium transition flex items-center gap-2 ${
            activeTab === "incoming" ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"
          }`}
        >
          Incoming
          {incomingInvites.length > 0 && (
            <span className="bg-blue-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
              {incomingInvites.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("sent")}
          className={`px-5 py-2 font-medium transition ${
            activeTab === "sent" ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"
          }`}
        >
          Sent
        </button>
      </div>

      {/* INCOMING */}
      {activeTab === "incoming" && (
        <div className="space-y-2">
          <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
            Pending invitations for you
          </p>
          {loadingInvites ? (
            <p className="text-xs text-gray-400 py-6 text-center">Loading...</p>
          ) : incomingInvites.length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-sm">
              <p className="text-2xl mb-2">📭</p>
              No pending invitations
            </div>
          ) : (
            incomingInvites.map((inv) => {
              const color = avatarColor(inv.inviter_username);
              return (
                <div key={inv.invite_id} className="flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-white">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium flex-shrink-0 ${color.bg} ${color.text}`}>
                    {getInitials(inv.inviter_username)}
                  </div>
                  <div className="flex-1 mx-3 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{inv.inviter_username}</p>
                    <p className="text-xs text-gray-500 truncate">{inv.inviter_email}</p>
                    <p className="text-xs text-gray-400 truncate">
                      Workspace: <span className="font-medium text-gray-600">{inv.workspace_name}</span>
                    </p>
                    <span className="inline-block text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full mt-1 capitalize">
                      {inv.role}
                    </span>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => acceptInvite(inv.token)}
                      disabled={acceptingToken === inv.token}
                      className="px-3 py-1.5 text-xs font-medium bg-green-50 text-green-700 border border-green-200 rounded-md hover:bg-green-100 disabled:opacity-50 transition"
                    >
                      {acceptingToken === inv.token ? "Joining..." : "Accept"}
                    </button>
                    <button
                      onClick={() => rejectInvite(inv.token)}
                      disabled={acceptingToken === inv.token}
                      className="px-3 py-1.5 text-xs font-medium text-gray-500 border border-gray-200 rounded-md hover:bg-gray-50 disabled:opacity-50 transition"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SENT */}
      {activeTab === "sent" && (
        <div className="space-y-2">
          <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
            Invitations you sent
          </p>
          {loadingInvites ? (
            <p className="text-xs text-gray-400 py-6 text-center">Loading...</p>
          ) : sentInvites.length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-sm">
              <p className="text-2xl mb-2">📤</p>
              No sent invitations
            </div>
          ) : (
            sentInvites.map((inv) => (
              <div key={inv.invite_id} className="flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-white">
                <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-gray-400 text-sm">
                  ✉️
                </div>
                <div className="flex-1 mx-3 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{inv.email}</p>
                  <p className="text-xs text-gray-400 truncate">
                    Workspace: <span className="font-medium text-gray-600">{inv.workspace_name}</span>
                  </p>
                  <span className="inline-block text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full mt-1 capitalize">
                    {inv.role}
                  </span>
                </div>
                <StatusPill status={inv.status} />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}