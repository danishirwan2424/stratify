import { useState } from "react";

import UploadDatasets from "./UploadDatasets";
import ProjectDetails from "./ProjectDetails";
import AISetup from "./AISetup";

const API_URL = import.meta.env.VITE_API_URL ?? "";

interface NewProjectProps {
    workspaceId: number | string;
    onCancel: () => void;
    onProjectCreated?: () => void; // Optional callback to reload the workspace dashboard when done
}

export default function NewProject({
    workspaceId: currentWorkspaceId,
    onCancel,
    onProjectCreated,
}: NewProjectProps) {

    const [step, setStep] = useState(1);
    const [projectId, setProjectId] = useState<number | null>(null);
    const [uploadedDatasets, setUploadedDatasets] = useState<any[]>([]);

    const handleBack = () => setStep(2);

    // Finalizes configuration, saves to backend, and redirects
    async function handleAISetupFinish(config: { objective: string; instructions: string }) {
        if (!projectId) return;

        const token = sessionStorage.getItem("token");
        
        const res = await fetch(`${API_URL}/projects/${projectId}/ai-config`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                ai_objective: config.objective,
                custom_instructions: config.instructions,
                status: "Active" // Or "Processing" depending on your pipeline requirements
            }),
        });

        if (!res.ok) {
            const data = await res.json();
            throw new Error(data.message || "Failed to save AI configuration settings.");
        }

        // Configuration succeeded, kick off UI refresh/redirect
        if (onProjectCreated) {
            onProjectCreated();
        } else {
            onCancel(); // Fallback fallback to clear wizard view
        }
    }

    switch (step) {
        case 1:
            return (
                <ProjectDetails
                    workspaceId={Number(currentWorkspaceId)}
                    onCancel={onCancel}
                    onNext={(newProjectId) => {
                        setProjectId(newProjectId);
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
                />
            );

        case 3:
            return (
                <AISetup 
                    projectId={projectId!} 
                    datasets={uploadedDatasets} 
                    onBack={handleBack} 
                    onFinish={handleAISetupFinish} 
                />
            );

        default:
            return null;
    }
}