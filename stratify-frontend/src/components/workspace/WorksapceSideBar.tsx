import { Folder, Plus, Users, Trash2, Clock } from "lucide-react";

type WorkspaceView =
  | "create"
  | "recent"
  | "team"
  | "personal"
  | "trash";

interface Props {
  activeView: WorkspaceView;
  setActiveView: (view: WorkspaceView) => void;
}

export default function WorkspaceSideBar({
  activeView,
  setActiveView,
}: Props) {
  const menuSections = [
    {
      title: "Create",
      items: [{ id: "create", label: "New Project", icon: Plus }],
    },
    {
      title: "Workspace",
      items: [
        { id: "recent", label: "Recent", icon: Clock },
        { id: "team", label: "Team Collaboration", icon: Users },
        { id: "personal", label: "Personal Project", icon: Folder },
        { id: "trash", label: "Trash", icon: Trash2 },
      ],
    },
  ];

  return (
    <div className="h-full w-full bg-white border-r border-gray-200 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-100">
        <p className="text-xs text-gray-500">Workspace</p>
      </div>

      {/* Menu */}
      <div className="flex-1 px-3 py-4 space-y-6">
        {menuSections.map((section) => (
          <div key={section.title} className="space-y-2">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              {section.title}
            </p>

            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id as WorkspaceView)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                    isActive
                      ? "bg-gray-100 text-black font-medium"
                      : "text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  <Icon size={18} />
                  {item.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-gray-100 text-xs text-gray-400">
        Stratify v1.0
      </div>
    </div>
  );
}