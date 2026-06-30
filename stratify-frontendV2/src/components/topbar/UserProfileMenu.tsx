import { ChevronDown } from "lucide-react";

export default function UserProfileMenu() {
  const user = JSON.parse(sessionStorage.getItem("user") || "{}");

  return (
    <button
      className="
        flex
        items-center
        gap-4
        px-2
        py-2
        rounded-xl
        hover:bg-gray-100
        transition
      "
    >

      <img
        src="https://i.pravatar.cc/150?img=12"
        alt="Profile"
        className="
          w-12
          h-12
          rounded-full
          object-cover
        "
      />

      <div className="text-left">

        <h3 className="font-semibold text-gray-900">
          {user.username || "User"}
        </h3>

        <p className="text-sm text-gray-500">
          {user.role || "Member"}
        </p>

      </div>

      <ChevronDown
        size={18}
        className="text-gray-500"
      />

    </button>
  );
}