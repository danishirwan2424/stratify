import { useState, useEffect } from "react";
import { HelpCircle, Settings, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import logo from "../../assets/STRATIFY_3.svg";
import Swal from "sweetalert2";
import { useNavigate } from "react-router-dom";

type MenuType = "user" | "settings" | null;

// 🆕 Step 1: Add 'onNavigateAccount' to your component's TypeScript props structure
interface TopBarProps {
  onOpenSettings: () => void;
  onNavigateAccount: () => void;
}

export default function TopBar({ onOpenSettings, onNavigateAccount }: TopBarProps) {
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState<MenuType>(null);

  // 🔥 SETTINGS STATE
  const [settings, setSettings] = useState(() => {
    return JSON.parse(
      localStorage.getItem("settings") ||
        JSON.stringify({
          darkMode: false,
          autoSave: true,
          aiSuggestions: true,
        })
    );
  });

  // 🔥 SAVE SETTINGS
  useEffect(() => {
    localStorage.setItem("settings", JSON.stringify(settings));
  }, [settings]);

  // 🔥 APPLY DARK MODE
  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      settings.darkMode
    );
  }, [settings.darkMode]);

  // 🔥 CLOSE MENU WHEN CLICK OUTSIDE
  useEffect(() => {
    const close = () => setOpenMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  // 🔥 SIGN OUT FUNCTION
const handleSignOut = async () => {
  // 1. Ask for confirmation FIRST
  const confirm = await Swal.fire({
    title: "Sign out?",
    text: "You will be logged out of your account.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Yes, sign out",
  });

  // 2. If they click cancel, stop here and do nothing
  if (!confirm.isConfirmed) return;

  try {
    // 3. Clear session completely
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    sessionStorage.clear();

    // 4. Show success alert
    await Swal.fire({
      icon: "success",
      title: "Signed out",
      timer: 1200,
      showConfirmButton: false,
    });

    // 5. Hard replace — wipes history so back/forward can't return to workspace
    window.location.replace("/login");

  } catch (err) {
    Swal.fire({
      icon: "error",
      title: "Error signing out",
    });
  }
};

  return (
    <div className="h-16 w-full bg-white border-b flex items-center px-4 relative">

      {/* Logo */}
      <div className="flex items-center w-1/4">
        <img src={logo} className="h-12 pl-5" />
      </div>

      {/* Search */}
      <div className="flex-1 flex justify-center">
        <Input placeholder="Search datasets..." className="max-w-md" />
      </div>

      {/* Actions */}
      <div className="w-1/4 flex justify-end gap-4 relative">

        <button><HelpCircle size={20} /></button>

        {/* ⚙️ SETTINGS (POPUP) */}
        <button onClick={onOpenSettings}>
          <Settings size={20} />
        </button>

        {/* 👤 USER */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenu(prev => (prev === "user" ? null : "user"));
          }}
        >
          <User size={20} />
        </button>

        {/* 👤 USER MENU */}
        {openMenu === "user" && (
          <div
            className="absolute right-0 top-10 w-44 bg-white border rounded-lg shadow-lg z-20"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 🆕 Step 2: Swap the window.location redirect for the layout state updater */}
            <button
              onClick={() => {
                setOpenMenu(null); // Close the dropdown context
                if (onNavigateAccount) onNavigateAccount(); // Fire the dashboard switcher view
              }}
              className="w-full text-left px-4 py-2 hover:bg-gray-100 text-sm"
            >
              Manage Account
            </button>

            <button
              onClick={handleSignOut}
              className="w-full text-left px-4 py-2 hover:bg-red-50 text-red-600 text-sm"
            >
              Sign Out
            </button>
          </div>
        )}

      </div>
    </div>
  );
}