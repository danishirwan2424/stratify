import {
  FolderOpen,
  TrendingUp,
  Megaphone,
  DollarSign,
  Users as UsersIcon,
  Settings,
  FlaskConical,
  ShoppingCart,
  Check,
  type LucideIcon,
} from "lucide-react";

export interface ProjectMember {
  user_id: string;
  username: string;
  avatar_url?: string | null;
}

interface ProjectCardProps {
  id: string;
  name: string;
  status: string;
  datasets: number;
  projectType?: string | null;
  members?: ProjectMember[];
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onOpen?: (id: string) => void;
}

// Keyword-matched rather than an exact enum lookup, since project_type is a
// free-text varchar in the schema, not a fixed set of values.
const TYPE_ICON_MAP: Record<string, LucideIcon> = {
  sales: TrendingUp,
  marketing: Megaphone,
  finance: DollarSign,
  accounting: DollarSign,
  operations: Settings,
  research: FlaskConical,
  retail: ShoppingCart,
  ecommerce: ShoppingCart,
  hr: UsersIcon,
  people: UsersIcon,
};

function getProjectIcon(projectType?: string | null): LucideIcon {
  if (!projectType) return FolderOpen;
  const key = projectType.toLowerCase();
  const matchedToken = Object.keys(TYPE_ICON_MAP).find((token) => key.includes(token));
  return matchedToken ? TYPE_ICON_MAP[matchedToken] : FolderOpen;
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  draft: "bg-gray-100 text-gray-600 ring-gray-500/20",
  completed: "bg-blue-50 text-blue-700 ring-blue-600/20",
  archived: "bg-slate-100 text-slate-500 ring-slate-500/20",
  paused: "bg-amber-50 text-amber-700 ring-amber-600/20",
};

function getStatusStyle(status: string): string {
  return STATUS_STYLES[status.toLowerCase()] ?? "bg-gray-100 text-gray-600 ring-gray-500/20";
}

// Deterministic color per user so the same person's initials-avatar always
// renders the same color across renders/sessions, without storing a color.
const AVATAR_COLORS = [
  "bg-violet-500",
  "bg-blue-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-pink-500",
  "bg-cyan-500",
];

function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initials(name: string): string {
  return name.trim().slice(0, 2).toUpperCase();
}

const MAX_VISIBLE_AVATARS = 3;

export default function ProjectCard({
  id,
  name,
  status,
  datasets,
  projectType,
  members = [],
  selectable = false,
  selected = false,
  onToggleSelect,
  onOpen,
}: ProjectCardProps) {
  const Icon = getProjectIcon(projectType);
  const visibleMembers = members.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = members.length - visibleMembers.length;

  return (
    <div
      data-project-id={id}
      role={onOpen ? "button" : undefined}
      onClick={() => onOpen?.(id)}
      className={`group relative flex items-center gap-4 px-3 py-3 border-b border-gray-100 last:border-b-0 transition-colors ${
        selected ? "bg-violet-50" : "bg-white hover:bg-gray-50"
      } ${onOpen ? "cursor-pointer" : ""}`}
    >
      {/* Icon / checkbox swap zone — Gmail-style: icon by default,
          checkbox on hover or once anything is selected. Fixed footprint
          so nothing shifts when the swap happens. */}
      <div className="shrink-0 relative w-9 h-9">
        <div
          className={`absolute inset-0 rounded-lg bg-violet-100 flex items-center justify-center transition-opacity ${
            selectable ? "group-hover:opacity-0" : ""
          } ${selected ? "opacity-0" : "opacity-100"}`}
        >
          <Icon className="w-4.5 h-4.5 text-violet-600" />
        </div>

        {selectable && (
          <label
            onClick={(e) => e.stopPropagation()}
            className={`absolute inset-0 flex items-center justify-center cursor-pointer transition-opacity ${
              selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect?.(id)}
              aria-label={`Select project ${name}`}
              className="peer sr-only"
            />
            <span
              className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                selected
                  ? "bg-violet-600 border-violet-600"
                  : "bg-white border-gray-300 hover:border-violet-400"
              }`}
            >
              {selected && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
            </span>
          </label>
        )}
      </div>

      {/* Name + dataset count */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">{name}</p>
        <p className="text-xs text-gray-400 mt-0.5">
          {datasets} {datasets === 1 ? "dataset" : "datasets"}
        </p>
      </div>

      {/* Status */}
      <span
        className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ring-1 ring-inset ${getStatusStyle(status)}`}
      >
        {status}
      </span>

      {/* Member avatars */}
      <div className="shrink-0 flex items-center -space-x-2 w-[92px] justify-end">
        {visibleMembers.length > 0 ? (
          visibleMembers.map((member) =>
            member.avatar_url ? (
              <img
                key={member.user_id}
                src={member.avatar_url}
                alt={member.username}
                title={member.username}
                className="w-7 h-7 rounded-full border-2 border-white object-cover"
              />
            ) : (
              <div
                key={member.user_id}
                title={member.username}
                className={`w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-semibold text-white ${avatarColor(
                  member.username
                )}`}
              >
                {initials(member.username)}
              </div>
            )
          )
        ) : (
          <span className="text-xs text-gray-300">—</span>
        )}
        {overflowCount > 0 && (
          <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[10px] font-semibold text-gray-500">
            +{overflowCount}
          </div>
        )}
      </div>
    </div>
  );
}
