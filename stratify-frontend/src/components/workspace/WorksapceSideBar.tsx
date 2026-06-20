import { useState } from "react";
import { Folder, Plus, Users, Trash2, Clock, ChevronLeft, ChevronRight, LayoutDashboard } from "lucide-react";

// 🆕 Step 1: Add "account" directly to the view state Union definition type
type WorkspaceView = "create" | "recent" | "team" | "personal" | "trash" | "account";

interface Props {
  activeView: WorkspaceView;
  setActiveView: (view: WorkspaceView) => void;
}

export default function WorkspaceSideBar({ activeView, setActiveView }: Props) {
  const [collapsed, setCollapsed] = useState(false);

  // We leave this exactly as you had it so no new item appears in the UI menu list!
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
    <div
      className={`
        h-full bg-white border-r border-gray-100 flex flex-col
        transition-all duration-300 ease-in-out overflow-hidden flex-shrink-0
        ${collapsed ? "w-[68px]" : "w-[230px]"}
      `}
    >
      {/* Header */}
      <div className={`
        border-b border-gray-100 flex items-center min-h-[62px]
        transition-all duration-300
        ${collapsed ? "justify-center px-0 py-[18px]" : "justify-between px-4 py-[18px]"}
      `}>
        {/* Logo + title */}
        <div className={`flex items-center gap-2 overflow-hidden ${collapsed ? "justify-center" : ""}`}>
          <div className="
            w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0
            bg-gradient-to-r from-violet-500 to-indigo-500
            shadow-sm shadow-indigo-200
          ">
            <LayoutDashboard size={14} className="text-white" />
          </div>
          {!collapsed && (
            <span className="text-[13px] font-semibold text-gray-800 whitespace-nowrap tracking-tight">
              Workspace
            </span>
          )}
        </div>

        {/* Collapse toggle — only shown when expanded */}
        {!collapsed && (
          <button
            onClick={() => setCollapsed(true)}
            title="Collapse sidebar"
            className="
              w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0
              border border-gray-200 text-gray-400
              hover:bg-gradient-to-r hover:from-violet-500 hover:to-indigo-500
              hover:text-white hover:border-transparent
              hover:shadow-sm hover:shadow-indigo-300
              transition-all duration-200
            "
          >
            <ChevronLeft size={13} />
          </button>
        )}
      </div>

      {/* Expand toggle — only shown when collapsed */}
      {collapsed && (
        <div className="flex justify-center pt-3 px-2">
          <button
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            className="
              w-9 h-9 rounded-lg flex items-center justify-center
              border border-gray-200 text-gray-400
              hover:bg-gradient-to-r hover:from-violet-500 hover:to-indigo-500
              hover:text-white hover:border-transparent
              hover:shadow-sm hover:shadow-indigo-300
              transition-all duration-200
            "
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}

      {/* Menu */}
      <div className={`flex-1 flex flex-col gap-5 overflow-y-auto overflow-x-hidden ${collapsed ? "px-[10px] py-3" : "px-[10px] py-4"}`}>
        {menuSections.map((section) => (
          <div key={section.title} className="flex flex-col gap-1">
            {/* Section label */}
            {!collapsed ? (
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-2 mb-1 whitespace-nowrap">
                {section.title}
              </p>
            ) : (
              <div className="h-px bg-gray-100 mx-1 mb-2" />
            )}

            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id as WorkspaceView)}
                  title={collapsed ? item.label : undefined}
                  className={`
                    w-full flex items-center rounded-lg border-none outline-none cursor-pointer
                    transition-all duration-200 text-sm relative overflow-hidden
                    ${collapsed ? "justify-center px-0 py-[9px]" : "justify-start gap-[10px] px-[10px] py-[9px]"}
                    ${isActive
                      ? "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-sm shadow-indigo-200"
                      : "bg-transparent text-gray-500 hover:bg-gradient-to-r hover:from-violet-500 hover:to-indigo-500 hover:text-white hover:shadow-sm hover:shadow-indigo-300"
                    }
                  `}
                >
                  {/* Icon */}
                  <span className="flex items-center justify-center flex-shrink-0">
                    <Icon size={16} strokeWidth={isActive ? 2.2 : 1.8} />
                  </span>

                  {/* Label */}
                  {!collapsed && (
                    <span className={`whitespace-nowrap tracking-[0.01em] ${isActive ? "font-medium" : "font-normal"}`}>
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className={`
        border-t border-gray-100 flex items-center gap-2 min-h-[48px]
        ${collapsed ? "justify-center px-0 py-3" : "px-4 py-3"}
      `}>
        <div className="w-[6px] h-[6px] rounded-full bg-emerald-400 flex-shrink-0" />
        {!collapsed && (
          <span className="text-[11px] text-gray-400 tracking-wide whitespace-nowrap">
            Stratify v1.0
          </span>
        )}
      </div>
    </div>
  );
}