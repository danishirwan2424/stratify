import { useState, useEffect } from "react";

type Settings = {
  darkMode: boolean;
  autoSave: boolean;
  aiSuggestions: boolean;
};

type Props = {
  onClose: () => void;
};

export default function SettingsView({ onClose }: Props) {
  const [settings, setSettings] = useState<Settings>(() => {
    return JSON.parse(
      localStorage.getItem("settings") ||
        JSON.stringify({
          darkMode: false,
          autoSave: true,
          aiSuggestions: true,
        })
    );
  });

  // Persist settings
  useEffect(() => {
    localStorage.setItem("settings", JSON.stringify(settings));
  }, [settings]);

  // Apply dark mode
  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.darkMode);
  }, [settings.darkMode]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose} // 🔥 click outside closes
    >
      {/* MODAL */}
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 space-y-6 relative"
        onClick={(e) => e.stopPropagation()} // 🔥 prevent closing when clicking inside
      >
        {/* HEADER */}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Settings</h2>

          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 text-lg"
          >
            ✕
          </button>
        </div>

        {/* SETTINGS */}
        <div className="space-y-4">

          {/* Dark Mode */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Dark Mode</p>
              <p className="text-xs text-gray-500">
                Enable dark theme for the dashboard
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.darkMode}
              onChange={(e) =>
                setSettings({ ...settings, darkMode: e.target.checked })
              }
            />
          </div>

          {/* Auto Save */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Auto Save</p>
              <p className="text-xs text-gray-500">
                Automatically save dashboard changes
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoSave}
              onChange={(e) =>
                setSettings({ ...settings, autoSave: e.target.checked })
              }
            />
          </div>

          {/* AI Suggestions */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">AI Suggestions</p>
              <p className="text-xs text-gray-500">
                Enable automatic insights and chart recommendations
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.aiSuggestions}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  aiSuggestions: e.target.checked,
                })
              }
            />
          </div>

        </div>
      </div>
    </div>
  );
}