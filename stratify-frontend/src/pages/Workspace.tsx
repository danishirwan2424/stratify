import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { HelpCircle, Settings, User } from "lucide-react";
import logo from "../assets/STRATIFY_3.svg";

export default function DataWorkspace() {
  const [selectedDataset, setSelectedDataset] = useState<any>(null);

  return (
    <div className="h-screen flex flex-col bg-gray-50">

      {/* TOP BAR (64px) */}
      <div className="h-16 w-full bg-white border-b flex items-center px-4">

        {/* LEFT: LOGO */}
        <div className="flex items-center w-1/4">
          <img src={logo} alt="Stratify" className="h-15 pl-5" />
        </div>

        {/* CENTER: SEARCH BAR */}
        <div className="flex-1 flex justify-center">
          <div className="w-full max-w-md">
            <Input placeholder="Search datasets..." />
          </div>
        </div>

        {/* RIGHT: ICONS */}
        <div className="w-1/4 flex justify-end items-center gap-4">

          <button className="p-2 hover:bg-gray-100 rounded">
            <HelpCircle size={20} />
          </button>

          <button className="p-2 hover:bg-gray-100 rounded">
            <Settings size={20} />
          </button>

          <button className="p-2 hover:bg-gray-100 rounded">
            <User size={20} />
          </button>

        </div>
      </div>

      {/* MAIN AREA */}
      <div className="flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <div className="w-1/4 min-w-[220px] max-w-[320px] bg-white border-r p-4">
          {/* Sidebar component will be added here later */}
        </div>

        {/* Workspace */}
        <div className="flex-1 p-6 overflow-auto">
          <h2 className="text-2xl font-semibold mb-4">
            {selectedDataset ? selectedDataset.name : "Select a Dataset"}
          </h2>

          {!selectedDataset ? (
            <div className="text-gray-500">
              Choose a dataset from the sidebar to start visualizing
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              {/* Visualization */}
              <Card>
                <CardContent className="p-4">
                  <h3 className="font-semibold mb-2">Visualization</h3>
                  <div className="h-64 bg-gray-100 flex items-center justify-center">
                    Chart Area
                  </div>
                </CardContent>
              </Card>

              {/* Dataset Info */}
              <Card>
                <CardContent className="p-4">
                  <h3 className="font-semibold mb-2">Dataset Info</h3>
                  {selectedDataset && (
                    <>
                      <p>ID: {selectedDataset.id}</p>
                      <p>Name: {selectedDataset.name}</p>
                    </>
                  )}
                </CardContent>
              </Card>

            </div>
          )}
        </div>
      </div>
    </div>
  );
}