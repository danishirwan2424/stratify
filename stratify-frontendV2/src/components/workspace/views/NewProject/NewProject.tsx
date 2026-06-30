import { useState } from "react";

import UploadDatasets from "./UploadDatasets";
import ProjectDetails from "./ProjectDetails";
import AISetup from "./AISetup";

export default function NewProject({
    workspaceId: currentWorkspaceId,
    onCancel,
}: {
    workspaceId: number | string;
    onCancel: () => void;
}) {

    const [step, setStep] = useState(1);

    const [projectId, setProjectId] = useState<number | null>(null);

    const [uploadedDatasets, setUploadedDatasets] = useState<any[]>([]);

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
                    onBack={() => setStep(2)}
                />
            );

        default:
            return null;
    }
}