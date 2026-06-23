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
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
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

// ── Status pill ──────────────────────────────────────────────────────────────

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending:  "bg-amber-100 text-amber-700 border border-amber-200",
    accepted: "bg-green-100 text-green-700 border border-green-200",
    rejected: "bg-red-100  text-red-700  border border-red-200",
  };
  const label: Record<string, string> = {
    pending:  "Pending",
    accepted: "Accepted",
    rejected: "Declined",
  };
  return (
    <span
      className={`text-xs px-2.5 py-1 rounded-full font-medium capitalize ${
        map[status] ?? "bg-gray-100 text-gray-600 border border-gray-200"
      }`}
    >
      {label[status] ?? status}
    </span>
  );
}

// ── Role badge ───────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, string> = {
    admin:  "bg-purple-50 text-purple-700 border border-purple-200",
    member: "bg-blue-50   text-blue-700   border border-blue-200",
    viewer: "bg-gray-50   text-gray-600   border border-gray-200",
  };
  return (
    <span
      className={`inline-block text-xs px-2 py-0.5 rounded-full mt-1 capitalize ${
        map[role] ?? "bg-gray-50 text-gray-600 border border-gray-200"
      }`}
    >
      {role}
    </span>
  );
}

// ── Skeleton loader ──────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg bg-white animate-pulse">
      <div className="w-9 h-9 rounded-full bg-gray-200 shrink-0" />
      <div className="flex-1 space-y-1.5">
        <div className="h-3 bg-gray-200 rounded w-1/3" />
        <div className="h-2.5 bg-gray-100 rounded w-1/2" />
        <div className="h-2.5 bg-gray-100 rounded w-2/5" />
      </div>
      <div className="flex gap-2 shrink-0">
        <div className="h-7 w-16 bg-gray-200 rounded-md" />
        <div className="h-7 w-16 bg-gray-100 rounded-md" />
      </div>
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ icon, message }: { icon: string; message: string }) {
  return (
    <div className="text-center py-12 text-gray-400 text-sm">
      <p className="text-3xl mb-2">{icon}</p>
      <p className="font-medium text-gray-500">{message}</p>
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

export default function TeamView({
  workspaceId,
}: {
  workspaceId: number | null;
}) {
  const [activeTab, setActiveTab] = useState<"incoming" | "sent">("incoming");
  const [sentFilter, setSentFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");

  const [incomingInvites, setIncomingInvites] = useState<IncomingInvite[]>([]);
  const [sentInvites, setSentInvites] = useState<SentInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(true);
  const [acceptingToken, setAcceptingToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  // ── Flash banner for just-acted invites ────────────────────────────────────
  const [flashMessage, setFlashMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const user = getCurrentUser();
    if (user) setCurrentUserId(user.user_id);
  }, []);

  const showFlash = (type: "success" | "error", text: string) => {
    setFlashMessage({ type, text });
    setTimeout(() => setFlashMessage(null), 3500);
  };

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    if (!workspaceId || !currentUserId) return;

    try {
      setLoadingInvites(true);

      const token = sessionStorage.getItem("token");
      const headers = { Authorization: `Bearer ${token}` };

      const [sentRes, incomingRes] = await Promise.all([
        fetch(`http://127.0.0.1:8000/api/invites/sent/${workspaceId}`, {
          headers,
        }),
        fetch(
          `http://127.0.0.1:8000/api/invites/incoming/${currentUserId}`,
          { headers }
        ),
      ]);

      const [sentData, incomingData] = await Promise.all([
        sentRes.json(),
        incomingRes.json(),
      ]);

      setSentInvites(Array.isArray(sentData) ? sentData : []);
      setIncomingInvites(Array.isArray(incomingData) ? incomingData : []);
    } finally {
      setLoadingInvites(false);
    }
  }, [workspaceId, currentUserId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const acceptInvite = async (inviteToken: string) => {
    if (!currentUserId) return;
    setAcceptingToken(inviteToken);
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://127.0.0.1:8000/api/invite/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: inviteToken, user_id: currentUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || `Server error ${res.status}`);
      if (data.status === "already_accepted") {
        showFlash("error", "This invitation was already accepted.");
        return;
      }
      await fetchData();
      sessionStorage.setItem("pendingDashboardRefresh", "1");
      window.dispatchEvent(new CustomEvent("invite-accepted"));
      showFlash("success", "You've joined the workspace successfully!");
    } catch (err: any) {
      showFlash("error", `Failed to accept: ${err?.message || "Unknown error"}`);
    } finally {
      setAcceptingToken(null);
    }
  };

  const rejectInvite = async (inviteToken: string) => {
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("http://127.0.0.1:8000/api/invite/reject", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ token: inviteToken }),
      });
      if (!res.ok) throw new Error();
      await fetchData();
      showFlash("success", "Invitation declined.");
    } catch {
      showFlash("error", "Failed to decline invite.");
    }
  };

  // ── Derived ────────────────────────────────────────────────────────────────

  const filteredSent =
    sentFilter === "all"
      ? sentInvites
      : sentInvites.filter((inv) => inv.status === sentFilter);

  const pendingIncomingCount = incomingInvites.filter(
    (inv) => inv.status === "pending"
  ).length;

  const pendingSentCount = sentInvites.filter(
    (inv) => inv.status === "pending"
  ).length;

  // ── Guard ──────────────────────────────────────────────────────────────────

  if (!workspaceId) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-gray-400">
        <p>No workspace selected</p>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-900">
          Team Invitations
        </h3>
        {pendingIncomingCount > 0 && (
          <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
            {pendingIncomingCount} awaiting your response
          </span>
        )}
      </div>

      {/* Flash banner */}
      {flashMessage && (
        <div
          className={`text-sm px-4 py-2.5 rounded-lg font-medium transition-all ${
            flashMessage.type === "success"
              ? "bg-green-50 text-green-700 border border-green-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {flashMessage.type === "success" ? "✅" : "❌"} {flashMessage.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border border-gray-200 rounded-lg overflow-hidden w-fit text-sm">
        <button
          onClick={() => setActiveTab("incoming")}
          className={`px-5 py-2 font-medium transition flex items-center gap-2 ${
            activeTab === "incoming"
              ? "bg-gray-100 text-gray-900"
              : "text-gray-500 hover:bg-gray-50"
          }`}
        >
          Incoming
          {pendingIncomingCount > 0 && (
            <span className="bg-blue-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
              {pendingIncomingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("sent")}
          className={`px-5 py-2 font-medium transition flex items-center gap-2 ${
            activeTab === "sent"
              ? "bg-gray-100 text-gray-900"
              : "text-gray-500 hover:bg-gray-50"
          }`}
        >
          Sent
          {pendingSentCount > 0 && (
            <span className="bg-amber-400 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
              {pendingSentCount}
            </span>
          )}
        </button>
      </div>

      {/* ── INCOMING TAB ────────────────────────────────────────────────────── */}
      {activeTab === "incoming" && (
        <div className="space-y-2">
          <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
            Pending invitations for you
          </p>

          {loadingInvites ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : incomingInvites.length === 0 ? (
            <EmptyState icon="📭" message="No pending invitations" />
          ) : (
            incomingInvites.map((inv) => {
              const color = avatarColor(inv.inviter_username);
              const isActing = acceptingToken === inv.token;

              return (
                <div
                  key={inv.invite_id}
                  className="flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-white hover:border-blue-200 hover:shadow-sm transition-all"
                >
                  {/* Avatar */}
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${color.bg} ${color.text}`}
                  >
                    {getInitials(inv.inviter_username)}
                  </div>

                  {/* Info */}
                  <div className="flex-1 mx-3 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {inv.inviter_username}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {inv.inviter_email}
                    </p>
                    <p className="text-xs text-gray-400 truncate mt-0.5">
                      Workspace:{" "}
                      <span className="font-semibold text-gray-600">
                        {inv.workspace_name}
                      </span>
                    </p>
                    <RoleBadge role={inv.role} />
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => acceptInvite(inv.token)}
                      disabled={isActing}
                      className="px-3 py-1.5 text-xs font-semibold bg-green-50 text-green-700 border border-green-200 rounded-md hover:bg-green-100 disabled:opacity-50 transition-colors"
                    >
                      {isActing ? "Joining…" : "Accept"}
                    </button>
                    <button
                      onClick={() => rejectInvite(inv.token)}
                      disabled={isActing}
                      className="px-3 py-1.5 text-xs font-medium text-gray-500 border border-gray-200 rounded-md hover:bg-gray-50 disabled:opacity-50 transition-colors"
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

      {/* ── SENT TAB ────────────────────────────────────────────────────────── */}
      {activeTab === "sent" && (
        <div className="space-y-3">
          {/* Filter pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-gray-400 uppercase tracking-wide font-medium mr-1">
              Filter:
            </span>
            {(
              [
                { value: "all",      label: "All" },
                { value: "pending",  label: "Pending" },
                { value: "accepted", label: "Accepted" },
                { value: "rejected", label: "Declined" },
              ] as const
            ).map(({ value, label }) => {
              const count =
                value === "all"
                  ? sentInvites.length
                  : sentInvites.filter((i) => i.status === value).length;

              return (
                <button
                  key={value}
                  onClick={() => setSentFilter(value)}
                  className={`text-xs px-3 py-1 rounded-full border font-medium transition-all ${
                    sentFilter === value
                      ? "bg-gray-900 text-white border-gray-900"
                      : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                  }`}
                >
                  {label}
                  {count > 0 && (
                    <span
                      className={`ml-1.5 text-[10px] font-bold ${
                        sentFilter === value ? "text-white/70" : "text-gray-400"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Cards */}
          {loadingInvites ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : filteredSent.length === 0 ? (
            <EmptyState
              icon="📤"
              message={
                sentFilter === "all"
                  ? "No sent invitations"
                  : `No ${sentFilter} invitations`
              }
            />
          ) : (
            filteredSent.map((inv) => (
              <div
                key={inv.invite_id}
                className="flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-white hover:shadow-sm transition-all"
              >
                {/* Icon */}
                <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-base">
                  ✉️
                </div>

                {/* Info */}
                <div className="flex-1 mx-3 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {inv.email}
                  </p>
                  <p className="text-xs text-gray-400 truncate mt-0.5">
                    Workspace:{" "}
                    <span className="font-semibold text-gray-600">
                      {inv.workspace_name}
                    </span>
                  </p>
                  <RoleBadge role={inv.role} />
                </div>

                {/* Status */}
                <StatusPill status={inv.status} />
              </div>
            ))
          )}

          {/* Summary footer */}
          {!loadingInvites && sentInvites.length > 0 && (
            <div className="flex gap-4 pt-2 border-t border-gray-100 text-xs text-gray-400">
              <span>
                Total:{" "}
                <span className="font-semibold text-gray-600">
                  {sentInvites.length}
                </span>
              </span>
              <span>
                Pending:{" "}
                <span className="font-semibold text-amber-600">
                  {sentInvites.filter((i) => i.status === "pending").length}
                </span>
              </span>
              <span>
                Accepted:{" "}
                <span className="font-semibold text-green-600">
                  {sentInvites.filter((i) => i.status === "accepted").length}
                </span>
              </span>
              <span>
                Declined:{" "}
                <span className="font-semibold text-red-500">
                  {sentInvites.filter((i) => i.status === "rejected").length}
                </span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
