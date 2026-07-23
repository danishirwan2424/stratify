import { useState } from "react";

import ProjectDetails from "./ProjectDetails";
import UploadDatasets from "./UploadDatasets";
import AISetup from "./AISetup";

const API_URL = import.meta.env.VITE_API_URL ?? "";

interface NewProjectProps {
  workspaceId: number | string;
  onCancel: () => void;
  onProjectCreated?: (config: { objective: string; instructions: string }) => void;
}

export default function NewProject({
  workspaceId: currentWorkspaceId,
  onCancel,
  onProjectCreated,
}: NewProjectProps) {
  const [step, setStep] = useState(1);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [projectName, setProjectName] = useState<string>("Untitled Dashboard");
  const [uploadedDatasets, setUploadedDatasets] = useState<any[]>([]);

  // Holds the raw file across wizard steps until AI Setup submits it for analysis.
  const [rawFile, setRawFile] = useState<File | null>(null);

  const handleBack = () => setStep(2);

  async function handleAISetupFinish(config: { objective: string; instructions: string }) {
    if (!projectId) return;

    const token = sessionStorage.getItem("token");

    const res = await fetch(`${API_URL}/api/projects/${projectId}/ai-config`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        objective: config.objective,
        instructions: config.instructions,
      }),
    });

    if (!res.ok) {
      console.error("Failed to update AI configuration.");
    }

    if (onProjectCreated) {
      onProjectCreated({
        objective: config.objective,
        instructions: config.instructions,
      });
    } else {
      onCancel();
    }
  }

  switch (step) {
    case 1:
      return (
        <ProjectDetails
          workspaceId={Number(currentWorkspaceId)}
          onCancel={onCancel}
          onNext={(newProjectId, newProjectName) => {
            setProjectId(newProjectId);
            setProjectName(newProjectName);
            setStep(2);
          }}
        />
      );

    case 2:
      return (
        <UploadDatasets
          projectId={projectId!}
          datasets={uploadedDatasets}
          onDatasetsChange={setUploadedDatasets}
          onBack={() => setStep(1)}
          onNext={() => setStep(3)}
          onRawFileChange={(file) => setRawFile(file)}
        />
      );

    case 3:
      return (
        <AISetup
          projectId={projectId!}
          projectName={projectName}
          datasets={uploadedDatasets}
          onBack={handleBack}
          onFinish={handleAISetupFinish}
          rawFileObject={rawFile}
        />
      );

    default:
      return null;
  }
}