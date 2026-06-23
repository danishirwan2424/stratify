import {
  Users,
  Building2,
  LayoutDashboard,
  BarChart3,
} from "lucide-react";

type Tab =
  | "users"
  | "workspaces"
  | "dashboards"
  | "analytics";

type Props = {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
};

function SidebarButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all
        ${
          active
            ? "bg-indigo-100 text-indigo-700"
            : "text-gray-600 hover:bg-indigo-50 hover:text-indigo-700"
        }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default function AdminSidebar({
  activeTab,
  setActiveTab,
}: Props) {

const currentUser = JSON.parse(
  sessionStorage.getItem("user") || "{}"
);

const role = (
  currentUser.role || ""
).toLowerCase();

const isSuperAdmin =
  role === "superadmin";

  return (
    <aside className="w-60 bg-white border-r p-4 flex flex-col">
      {/* TITLE */}
      <h2 className="text-lg font-bold mb-6 text-gray-800">
        {isSuperAdmin
          ? "Superadmin Panel"
          : "Admin Panel"}
      </h2>

      {/* MENU */}
      <div className="space-y-1">

        <SidebarButton
          icon={<Users size={16} />}
          label="Users"
          active={activeTab === "users"}
          onClick={() => setActiveTab("users")}
        />

        <SidebarButton
          icon={<Building2 size={16} />}
          label="Workspaces"
          active={activeTab === "workspaces"}
          onClick={() => setActiveTab("workspaces")}
        />

        {/* SUPERADMIN ONLY */}
        {isSuperAdmin && (
          <SidebarButton
            icon={<LayoutDashboard size={16} />}
            label="Dashboards"
            active={activeTab === "dashboards"}
            onClick={() =>
              setActiveTab("dashboards")
            }
          />
        )}

        <SidebarButton
          icon={<BarChart3 size={16} />}
          label="Analytics"
          active={activeTab === "analytics"}
          onClick={() => setActiveTab("analytics")}
        />
      </div>
    </aside>
  );
}