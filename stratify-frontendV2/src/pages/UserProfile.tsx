import { useState, useEffect } from "react";
import { User, Mail, Shield, Save, Key, Clock, LogIn, Camera, Eye, EyeOff } from "lucide-react";
import Swal from "sweetalert2";

type SubTab = "account" | "security";

export default function UserProfile() {
  const [activeSubTab, setActiveSubTab] = useState<SubTab>("account");

  // --- Profile / Account State Variables ---
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [lastActive, setLastActive] = useState("");
  const [lastLogin, setLastLogin] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // --- Helper Date Formatting Utility ---
  const formatDate = (dateString: string) => {
    if (!dateString) return "Never";
    try {
      return new Date(dateString).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return dateString;
    }
  };

  // --- Fetch Initial User Data ---
  useEffect(() => {
    const rawUser = sessionStorage.getItem("user");
    if (rawUser) {
      const user = JSON.parse(rawUser);
      setUsername(user.username || "");
      setEmail(user.email || "");
      setRole(user.role || "member");
      setAvatarUrl(user.avatar_url || "");
      setLastActive(user.last_active || "");
      setLastLogin(user.last_login || "");
    }
  }, []);

  // --- Save Profile Changes (Account Tab Form) ---
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUser = sessionStorage.getItem("user");
    if (!rawUser) return;
    const user = JSON.parse(rawUser);

    setSaving(true);
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch(`http://localhost:8000/api/users/${user.user_id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username, email, password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to update profile settings.");

      const updatedUserContext = { ...user, ...data.user };
      sessionStorage.setItem("user", JSON.stringify(updatedUserContext));
      
      setPassword("");
      if (data.user.last_active) setLastActive(data.user.last_active);
      if (data.user.last_login) setLastLogin(data.user.last_login);

      Swal.fire({
        icon: "success",
        title: "Changes Saved",
        text: "Your profile details have been updated successfully.",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Error", err.message || "Failed to sync updates.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-full py-4 px-0">
      {/* Header Info Banner */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-gray-900 tracking-tight">Settings</h2>
        <p className="text-sm text-gray-500">Manage your profile details, password options, and login activities</p>
      </div>

      {/* Modern Split Panel Workspace Grid */}
      <div className="flex flex-col md:flex-row gap-6 items-start">
        
        {/* Left-Hand Side Navigation Menu Tab Column */}
        <div className="w-full md:w-56 flex-shrink-0 flex flex-row md:flex-col gap-1 border-b md:border-b-0 md:border-r border-gray-100 pb-3 md:pb-0 md:pr-4">
          <button
            type="button"
            onClick={() => setActiveSubTab("account")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-all text-left ${
              activeSubTab === "account"
                ? "bg-violet-50 text-violet-600"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <User size={16} />
            My Account
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("security")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-all text-left ${
              activeSubTab === "security"
                ? "bg-violet-50 text-violet-600"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Key size={16} />
            Security & Activity
          </button>
        </div>

        {/* Right Canvas Dynamic Data Display Area */}
        <div className="flex-1 w-full space-y-6">
          
          {/* ================= ACCOUNT DETAILS TAB ================= */}
          {activeSubTab === "account" && (
            <form onSubmit={handleSaveProfile} className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
              {/* Profile Image Avatar Sub-Header Frame */}
              <div className="p-6 border-b border-gray-50 bg-gray-50/40 flex items-center gap-5">
                <div className="relative group cursor-pointer">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Profile" className="h-20 w-20 rounded-full object-cover border border-gray-200 shadow-inner" />
                  ) : (
                    <div className="h-20 w-20 bg-gradient-to-tr from-violet-500 to-indigo-500 text-white rounded-full flex items-center justify-center text-2xl font-bold shadow-md">
                      {username.slice(0, 2).toUpperCase() || "US"}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition duration-200">
                    <Camera size={18} />
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-gray-900">{username || "User Profile"}</h3>
                  <div className="flex items-center gap-1.5 text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 text-violet-700 capitalize border border-violet-100 shadow-sm">
                      <Shield size={11} />
                      {role}
                    </span>
                  </div>
                </div>
              </div>

              {/* Form Input Control Wrapper Fields */}
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Username Field */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1.5">
                      <User size={13} className="text-gray-400" /> Username
                    </label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-all"
                    />
                  </div>

                  {/* Email Field */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1.5">
                      <Mail size={13} className="text-gray-400" /> Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-all"
                    />
                  </div>
                </div>

                {/* Secure Password Interactive Field Card Row */}
                <div className="space-y-1.5 pt-2">
                  <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Key size={13} className="text-gray-400" /> Change Security Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Leave completely blank to keep password unchanged"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-all pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Account Form Footer Container Button Row */}
              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:opacity-95 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50 transition shadow-sm"
                >
                  <Save size={15} />
                  {saving ? "Saving changes..." : "Save Configuration"}
                </button>
              </div>
            </form>
          )}

          {/* ================= SECURITY & TIMESTAMPS TAB ================= */}
          {activeSubTab === "security" && (
            <div className="bg-white border border-gray-100 rounded-xl shadow-sm p-6 space-y-5">
              <div>
                <h4 className="text-sm font-semibold text-gray-900 mb-1">Session & History Metrics</h4>
                <p className="text-xs text-gray-400">Review system activity timestamps tracked across operations</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Last Login Metric Card */}
                <div className="flex items-center gap-3 p-4 bg-gray-50/50 border border-gray-100 rounded-xl">
                  <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                    <LogIn size={16} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Last Successful Login</p>
                    <p className="text-sm font-semibold text-gray-700 mt-0.5">{formatDate(lastLogin)}</p>
                  </div>
                </div>

                {/* Last Active Timestamp Card */}
                <div className="flex items-center gap-3 p-4 bg-gray-50/50 border border-gray-100 rounded-xl">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                    <Clock size={16} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Last Active API Ping</p>
                    <p className="text-sm font-semibold text-gray-700 mt-0.5">{formatDate(lastActive)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}