import { useEffect, useState, useCallback } from "react";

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
    const actualId = parsed?.user_id || parsed?.id;
    
    if (!actualId || typeof actualId !== "number") return null;
    
    return { user_id: actualId };
  } catch {
    return null;
  }
}

export default function TeamView({ workspaceId }: { workspaceId: number | null }) {
  const [incomingInvites, setIncomingInvites] = useState<Invite[]>([]);
  const [sentInvites, setSentInvites] = useState<Invite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(true);
  const [acceptingToken, setAcceptingToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  useEffect(() => {
    const user = getCurrentUser();
    if (user) setCurrentUserId(user.user_id);
  }, []);

  // =========================
  // FETCH DATA
  // =========================
const fetchData = useCallback(async () => {
    // Blocks requests if parameters aren't parsed integers yet
    if (!workspaceId || !currentUserId) return;

    try {
      setLoadingInvites(true);

      const token = sessionStorage.getItem("token");
      const headers = { Authorization: `Bearer ${token}` };
      const numericWorkspaceId = Number(workspaceId);
 
      // 🟢 FIXED: Target the updated /api/invites/sent/{workspace_id} path
      const [sentRes, incomingRes] = await Promise.all([
        fetch(`http://localhost:5000/api/invites/sent/${numericWorkspaceId}`, { headers }),
        fetch(`http://localhost:5000/api/invites/incoming/${currentUserId}`, { headers }),
      ]);

      const [sentData, incomingData] = await Promise.all([
        sentRes.json(),
        incomingRes.json(),
      ]);

      setIncomingInvites(Array.isArray(incomingData) ? incomingData : []);
      setSentInvites(Array.isArray(sentData) ? sentData : []);
    } catch (err) {
      console.error("❌ Fetch error:", err);
    } finally {
      setLoadingInvites(false);
    }
  }, [workspaceId, currentUserId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // =========================
  // ACCEPT INVITE
  // =========================
  const acceptInvite = async (inviteToken: string) => {
    if (!currentUserId) return;
    setAcceptingToken(inviteToken);

    const payload = { token: inviteToken, user_id: currentUserId };

    console.log(
      "%c📤 SENDING ACCEPT REQUEST", 
      "background: #22c55e; color: #fff; padding: 4px 8px; border-radius: 4px; font-weight: bold;", 
      payload
    );

    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://localhost:8000/api/invite/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      console.log(
        "%c📥 SERVER RESPONSE RECEIVED", 
        "background: #3b82f6; color: #fff; padding: 4px 8px; border-radius: 4px; font-weight: bold;", 
        { status_code: res.status, data: data }
      );

      if (!res.ok) {
        throw new Error(data?.detail || `Server error ${res.status}`);
      }

      if (data.status === "already_accepted") {
        alert("This invitation was already accepted.");
        return;
      }

      await fetchData();

      sessionStorage.setItem("pendingDashboardRefresh", "1");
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
      const res = await fetch("http://localhost:8000/api/invite/reject", {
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
      <h3 className="text-lg font-semibold">Team Invitations</h3>

      {/* INVITES PANEL SECTION */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* INCOMING PANEL */}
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

        {/* SENT PANEL */}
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
    </div>
  );
}