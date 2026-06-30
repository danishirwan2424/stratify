import { Search } from "lucide-react";

export default function SearchBar() {
  return (
    <div className="relative w-[520px]">

      <Search
        size={20}
        className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400"
      />

      <input
        type="text"
        placeholder="Search anything..."
        className="
          w-full
          h-12
          pl-14
          pr-24
          rounded-2xl
          border
          border-gray-200
          bg-gray-50
          outline-none
          focus:border-violet-500
          focus:ring-2
          focus:ring-violet-100
          transition
        "
      />

      <div
        className="
          absolute
          right-4
          top-1/2
          -translate-y-1/2
          px-3
          py-1
          rounded-lg
          bg-gray-100
          text-sm
          text-gray-500
          font-medium
        "
      >
        Ctrl K
      </div>

    </div>
  );
}