import { Check } from "lucide-react";

interface WizardStepsProps {
  currentStep: number;
}

const STEPS = [
  { number: 1, label: "Project Details" },
  { number: 2, label: "Upload Data" },
  { number: 3, label: "AI Setup" },
];

export default function WizardSteps({ currentStep }: WizardStepsProps) {
  return (
    <div className="flex items-center gap-2 shrink-0">
      {STEPS.map((step, idx) => {
        const isComplete = currentStep > step.number;
        const isActive = currentStep === step.number;

        return (
          <div key={step.number} className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  isComplete
                    ? "bg-violet-600 text-white"
                    : isActive
                    ? "bg-violet-100 text-violet-700 ring-2 ring-violet-600"
                    : "bg-gray-100 text-gray-400"
                }`}
              >
                {isComplete ? <Check size={14} /> : step.number}
              </div>
              <span
                className={`text-sm font-medium hidden sm:inline ${
                  isActive ? "text-gray-900" : "text-gray-400"
                }`}
              >
                {step.label}
              </span>
            </div>

            {idx < STEPS.length - 1 && (
              <div
                className={`h-px w-8 sm:w-12 transition-colors ${
                  isComplete ? "bg-violet-600" : "bg-gray-200"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}