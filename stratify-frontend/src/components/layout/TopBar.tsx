import { useState, useEffect } from "react";
import { HelpCircle, Settings, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import logo from "../../assets/STRATIFY_3.svg";
import Swal from "sweetalert2";

export default function TopBar() {
  const [openMenu, setOpenMenu] = useState(false);

  // 🔥 CLOSE MENU WHEN CLICK OUTSIDE
  useEffect(() => {
    const close = () => setOpenMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  // 🔥 SIGN OUT FUNCTION
  const handleSignOut = async () => {
    const confirm = await Swal.fire({
      title: "Sign out?",
      text: "You will be logged out of your account.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, sign out",
    });

    if (!confirm.isConfirmed) return;

    try {
      // ❗ If you have backend logout API → call it here
      // await fetch("http://127.0.0.1:8000/logout", { method: "POST" });

      // 🔥 CLEAR LOCAL STORAGE / TOKEN
      localStorage.removeItem("token");

      // ✅ SUCCESS ALERT
      await Swal.fire({
        icon: "success",
        title: "Signed out",
        timer: 1200,
        showConfirmButton: false,
      });

      // 🔥 REDIRECT TO LOGIN
      window.location.href = "/login";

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
        <button><Settings size={20} /></button>

        {/* 👤 USER ICON */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenu(!openMenu);
          }}
          className="relative"
        >
          <User size={20} />
        </button>

        {/* 🔥 DROPDOWN MENU */}
        {openMenu && (
          <div
            className="absolute right-0 top-10 w-44 bg-white border rounded-lg shadow-lg z-20"
            onClick={(e) => e.stopPropagation()}
          >
            {/* MANAGE ACCOUNT */}
            <button
              onClick={() => {
                window.location.href = "/account";
              }}
              className="w-full text-left px-4 py-2 hover:bg-gray-100 text-sm"
            >
              Manage Account
            </button>

            {/* SIGN OUT */}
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