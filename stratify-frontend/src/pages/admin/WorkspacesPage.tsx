import { useEffect, useState } from "react";

export default function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState([]);

  useEffect(() => {
    fetch("http://localhost:5000/api/admin/workspaces")
      .then((res) => res.json())
      .then(setWorkspaces);
  }, []);

  return (
    <div>
      <h3 className="text-xl font-semibold mb-4">Workspace Management</h3>

      {workspaces.map((w: any) => (
        <div key={w.workspace_id} className="border p-3 mb-2 bg-white rounded">
          {w.name}
        </div>
      ))}
    </div>
  );
}