import { useEffect, useState } from "react";
import { Search, MoreHorizontal } from "lucide-react";
import { Users, Shield, UserCheck, Clock } from "lucide-react";
import StatsCard from "./StatsCard";

import { API_URL } from "../../config/api";

type User = {
  user_id: number;
  username: string;
  email: string;
  role: string;
  is_verified?: boolean;
  is_banned?: boolean;
};

type Props = {
  currentUser: any;
};

export default function UsersPage({ currentUser }: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [openMenu, setOpenMenu] = useState<number | null>(null);

  // =========================
  // FETCH USERS
  // =========================
  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await fetch(
        `${API_URL}/api/admin/users?search=${search}`
      );
      const data = await res.json();
      setUsers(data.users || data);
    } catch (err) {
      console.error("❌ Fetch users error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [search]);

  // =========================
  // ACTIONS
  // =========================
  const promote = async (userId: number) => {
    await fetch(`${API_URL}/api/admin/promote`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user_id: userId,
        admin_user_id: currentUser.user_id,
      }),
    });

    fetchUsers();
  };

  const toggleBan = async (userId: number, status: boolean) => {
    await fetch(`${API_URL}/api/admin/ban`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, is_banned: status }),
    });
    fetchUsers();
  };

  const toggleVerify = async (userId: number, status: boolean) => {
    await fetch(`${API_URL}/api/admin/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, is_verified: status }),
    });
    fetchUsers();
  };

  // =========================
  // STATS
  // =========================
  const total = users.length;
  const admins = users.filter((u) => u.role === "admin").length;
  const superadmins = users.filter((u) => u.role === "superadmin").length;
  const banned = users.filter((u) => u.is_banned).length;
  const verified = users.filter((u) => u.is_verified).length;

  // =========================
  // UI
  // =========================
  return (
    <div className="space-y-6">

      {/* HEADER */}
      <div>
        <h2 className="text-2xl font-semibold text-gray-900">
          User Management
        </h2>
        <p className="text-sm text-gray-500">
          Manage users, roles, and access
        </p>
      </div>

      {/* TOP BAR */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative w-80">
          <Search
            size={16}
            className="absolute left-3 top-2.5 text-gray-400"
          />
          <input
            type="text"
            placeholder="Search users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <button className="bg-black text-white px-4 py-2 rounded-lg text-sm">
          + Invite User
        </button>
      </div>

      {/* STATS */}
      <div className="grid grid-cols-4 gap-4">
        <StatsCard
          title="Total Users"
          value={total}
          change="+12%"
          positive
          icon={<Users />}
        />

        <StatsCard
          title="Admins"
          value={admins}
          icon={<UserCheck />}
        />

        <StatsCard
          title="Super Admins"
          value={superadmins}
          icon={<Shield />}
        />

        <StatsCard
          title="Banned Users"
          value={banned}
          positive={false}
          icon={<Clock />}
        />
      </div>

      {/* USER TABLE */}
      <div className="bg-white border rounded-xl overflow-hidden">

        {/* HEADER */}
        <div className="grid grid-cols-4 px-4 py-3 text-xs text-gray-500 border-b">
          <p>User</p>
          <p>Role</p>
          <p>Status</p>
          <p className="text-right">Actions</p>
        </div>

        {loading ? (
          <p className="p-4 text-sm text-gray-400">Loading...</p>
        ) : users.length === 0 ? (
          <p className="p-4 text-sm text-gray-400">No users found</p>
        ) : (
          users.map((u) => (
            <div
              key={u.user_id}
              className="grid grid-cols-4 px-4 py-3 items-center border-b hover:bg-gray-50 transition"
            >
              {/* USER */}
              <div>
                <p className="text-sm font-medium text-gray-800">
                  {u.username}
                </p>
                <p className="text-xs text-gray-400">{u.email}</p>
              </div>

              {/* ROLE */}
              <div>
                <RoleBadge role={u.role} />
              </div>

              {/* STATUS */}
              <div className="flex gap-2">
                {u.is_banned ? (
                  <Badge color="red" label="Banned" />
                ) : u.is_verified ? (
                  <Badge color="green" label="Verified" />
                ) : (
                  <Badge color="gray" label="Pending" />
                )}
              </div>

              {/* ACTIONS */}
              <div className="flex justify-end relative">
                <button
                  onClick={() =>
                    setOpenMenu(
                      openMenu === u.user_id ? null : u.user_id
                    )
                  }
                >
                  <MoreHorizontal size={18} />
                </button>

                {openMenu === u.user_id && (
                  <div className="absolute right-0 mt-2 w-40 bg-white border rounded-lg shadow z-10">
                    <button className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-100">
                      View
                    </button>

                    {currentUser.role === "superadmin" &&
                      u.role === "member" && (
                        <button
                          onClick={() => promote(u.user_id)}
                          className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                        >
                          Make Admin
                        </button>
                      )}

                    <button
                      onClick={() =>
                        toggleVerify(u.user_id, !u.is_verified)
                      }
                      className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-100"
                    >
                      {u.is_verified ? "Unverify" : "Verify"}
                    </button>

                    <button
                      onClick={() =>
                        toggleBan(u.user_id, !u.is_banned)
                      }
                      className="block w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      {u.is_banned ? "Unban" : "Ban"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// =========================
// COMPONENTS
// =========================

function Badge({ label, color }: any) {
  const colors: any = {
    green: "bg-green-100 text-green-700",
    red: "bg-red-100 text-red-600",
    gray: "bg-gray-100 text-gray-500",
  };

  return (
    <span className={`text-xs px-2 py-1 rounded ${colors[color]}`}>
      {label}
    </span>
  );
}

function RoleBadge({ role }: { role: string }) {
  const styles: any = {
    superadmin: "bg-purple-100 text-purple-700 border border-purple-200",
    admin: "bg-blue-100 text-blue-700 border border-blue-200",
    member: "bg-gray-100 text-gray-600 border border-gray-200",
  };

  return (
    <span
      className={`inline-block text-xs px-2 py-1 rounded-full font-medium capitalize ${styles[role]}`}
    >
      {role}
    </span>
  );
}