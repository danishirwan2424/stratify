import { HelpCircle, Settings, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import logo from "../../assets/STRATIFY_3.svg";

export default function TopBar() {
  return (
    <div className="h-16 w-full bg-white border-b flex items-center px-4">
      
      {/* Logo */}
      <div className="flex items-center w-1/4">
        <img src={logo} className="h-12 pl-5" />
      </div>

      {/* Search */}
      <div className="flex-1 flex justify-center">
        <Input placeholder="Search datasets..." className="max-w-md" />
      </div>

      {/* Actions */}
      <div className="w-1/4 flex justify-end gap-4">
        <button><HelpCircle size={20} /></button>
        <button><Settings size={20} /></button>
        <button><User size={20} /></button>
      </div>

    </div>
  );
}