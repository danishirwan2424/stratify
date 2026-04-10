import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function DataWorkspace() {
  const [datasets, setDatasets] = useState([
    { id: 1, name: "Sales Data" },
    { id: 2, name: "User Analytics" },
  ]);

  const [selectedDataset, setSelectedDataset] = useState(null);

  return (
    <div className="h-screen flex bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r p-4">
        <h1 className="text-xl font-bold mb-4">Workspace</h1>

        <Input placeholder="Search dataset..." className="mb-4" />

        <div className="space-y-2">
          {datasets.map((ds) => (
            <div
              key={ds.id}
              onClick={() => setSelectedDataset(ds)}
              className={`p-2 rounded cursor-pointer border ${
                selectedDataset?.id === ds.id ? "bg-blue-100" : "bg-white"
              }`}
            >
              {ds.name}
            </div>
          ))}
        </div>

        <Button className="w-full mt-4">+ Upload Dataset</Button>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 p-6">
        <h2 className="text-2xl font-semibold mb-4">
          {selectedDataset ? selectedDataset.name : "Select a Dataset"}
        </h2>

        {!selectedDataset ? (
          <div className="text-gray-500">
            Choose a dataset from the left to start visualizing
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {/* Chart placeholder */}
            <Card>
              <CardContent className="p-4">
                <h3 className="font-semibold mb-2">Visualization</h3>
                <div className="h-64 bg-gray-100 flex items-center justify-center">
                  Chart Area
                </div>
              </CardContent>
            </Card>

            {/* Info panel */}
            <Card>
              <CardContent className="p-4">
                <h3 className="font-semibold mb-2">Dataset Info</h3>
                <p>ID: {selectedDataset.id}</p>
                <p>Name: {selectedDataset.name}</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
