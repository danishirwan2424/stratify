import SearchBar from "../topbar/SearchBar";
import NotificationBell from "../topbar/NotificationBell";
import UserProfileMenu from "../topbar/UserProfileMenu";

export default function TopBar() {
  return (
    <header
      className="
        min-h-[62px]
        bg-white
        border-b
        border-gray-200
        px-8
        flex
        items-center
        justify-between
      "
    >
      <SearchBar />

      <div className="flex items-center gap-6">
        <NotificationBell />
        <UserProfileMenu />
      </div>
    </header>
  );
}