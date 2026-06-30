import { Bell } from "lucide-react";

export default function NotificationBell() {
  const notificationCount = 3;

  return (
    <button
      className="
        relative
        p-2
        rounded-xl
        hover:bg-gray-100
        transition
      "
    >
      <Bell
        size={23}
        className="text-gray-600"
      />

      {notificationCount > 0 && (
        <span
          className="
            absolute
            -top-1
            -right-1
            w-5
            h-5
            rounded-full
            bg-red-500
            text-white
            text-[10px]
            font-semibold
            flex
            items-center
            justify-center
          "
        >
          {notificationCount}
        </span>
      )}
    </button>
  );
}