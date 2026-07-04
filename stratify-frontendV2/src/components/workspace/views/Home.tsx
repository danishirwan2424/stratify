import {
  FolderOpen,
  Database,
  LayoutDashboard,
  FileText,
  Plus,
} from "lucide-react";
import {
  Upload,
  FolderPlus,
  Sparkles,
  BarChart3,
} from "lucide-react";
 
import StatCard from "../../cards/StatCard";
import ProjectCard from "../../cards/ProjectCard";
import ActivityCard from "../../cards/ActivityCard";
import InsightCard from "../../cards/InsightCard";
import QuickStartCard from "../../cards/QuickStartCard";

// ── Data contracts ───────────────────────────────────────────────
// Home renders purely from these props. No values are hardcoded —
// wire this up to your API / store and pass the real payload in.

export interface HomeStats {
  projects: number;
  projectsChange?: string;
  datasets: number;
  datasetsChange?: string;
  dashboards: number;
  dashboardsChange?: string;
  reports: number;
  reportsChange?: string;
}

export interface ProjectMember {
  user_id: string;
  username: string;
  avatar_url?: string | null;
}

export interface ProjectItem {
  project_id: string;     
  workspace_id: string;    
  name: string;          
  description: string;   
  status: string;     
  project_type: string; 
  ai_objective: string;    
  updated_at: string;   
  datasets: number;  
  members?: ProjectMember[];
}

export interface ActivityItem {
  id: string;
  title: string;
  subtitle: string;
  time: string;
}

export interface InsightItem {
  id: string;
  message: string;
}

interface HomeProps {
  userName?: string;
  stats?: HomeStats | null;
  projects?: ProjectItem[];
  activities?: ActivityItem[];
  insights?: InsightItem[];
  isLoading?: boolean;
  onViewAllProjects?: () => void;
  onUploadDataset?: () => void;
  onCreateProject?: () => void;
  onOpenAiAssistant?: () => void;
  onCreateDashboard?: () => void;
}

export default function Home({
  userName,
  stats = null,
  projects = [],
  activities = [],
  insights = [],
  isLoading = false,
  onViewAllProjects,
  onUploadDataset,
  onCreateProject,
  onOpenAiAssistant,
  onCreateDashboard,
}: HomeProps) {
  return (
    <div className="h-full min-h-0 flex flex-col p-6 bg-gray-50 overflow-hidden">

      {/* Welcome */}
      <div className="mb-6 shrink-0 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">
            Welcome back{userName ? `, ${userName}` : ""} 👋
          </h1>

          <p className="text-gray-500 mt-2">
            Here's what's happening in your workspace today.
          </p>
        </div>

        <button
          onClick={onCreateProject}
          className="shrink-0 mt-2 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-4 gap-4 shrink-0">

        <StatCard
          title="Projects"
          value={isLoading ? "—" : stats?.projects ?? 0}
          change={stats?.projectsChange}
          icon={FolderOpen}
        />

        <StatCard
          title="Datasets"
          value={isLoading ? "—" : stats?.datasets ?? 0}
          change={stats?.datasetsChange}
          icon={Database}
        />

        <StatCard
          title="Dashboards"
          value={isLoading ? "—" : stats?.dashboards ?? 0}
          change={stats?.dashboardsChange}
          icon={LayoutDashboard}
        />

        <StatCard
          title="Reports"
          value={isLoading ? "—" : stats?.reports ?? 0}
          change={stats?.reportsChange}
          icon={FileText}
        />

      </div>

      {/* Main Content */}
      <div className="grid grid-cols-12 gap-4 mt-6 flex-1 min-h-0">

        {/* Left */}
        <div className="col-span-9 flex flex-col gap-4 min-h-0">

          <div className="bg-white rounded-2xl border border-gray-200 p-6 flex-1 min-h-0 flex flex-col">

            <div className="flex justify-between items-center mb-5 shrink-0">
              <h2 className="text-xl font-semibold">
                Recent Projects
              </h2>

              <button
                onClick={onViewAllProjects}
                className="text-violet-600 hover:underline"
              >
                View All
              </button>
            </div>
 
<div className="flex-1 min-h-0 overflow-y-auto">
  {projects.length > 0 ? (
    <div className="flex flex-col gap-3">
      {projects.slice(0, 5).map((project, idx) => (
        <ProjectCard 
          key={project.project_id || `project-fallback-${idx}`}
          id={project.project_id}
          name={project.name}
          status={project.status}
          datasets={project.datasets}
          projectType={project.project_type}
          members={project.members}
        />
      ))}
    </div>
  ) : (
    <div className="h-full flex items-center justify-center text-sm text-gray-400">
      {isLoading ? "Loading projects…" : "No projects yet. Create one to get started."}
    </div>
  )}
</div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-6 shrink-0">

            <h2 className="text-xl font-semibold">
              Quick Start
            </h2>

            <p className="text-gray-500 text-sm mt-1">
              Get started with your analysis journey.
            </p>

            <div className="grid grid-cols-4 gap-4 mt-5">

              <QuickStartCard
                title="Upload Dataset"
                subtitle="Import your data"
                icon={Upload}
                bgColor="bg-violet-100"
                onClick={onUploadDataset}
              />

              <QuickStartCard
                title="Create Project"
                subtitle="New analysis project"
                icon={FolderPlus}
                bgColor="bg-green-100"
                iconColor="text-green-600"
                onClick={onCreateProject}
              />

              <QuickStartCard
                title="AI Assistant"
                subtitle="Ask data questions"
                icon={Sparkles}
                bgColor="bg-purple-100"
                iconColor="text-purple-600"
                onClick={onOpenAiAssistant}
              />

              <QuickStartCard
                title="Create Dashboard"
                subtitle="Visualize your data"
                icon={BarChart3}
                bgColor="bg-blue-100"
                iconColor="text-blue-600"
                onClick={onCreateDashboard}
              />

            </div>

          </div>

        </div>


        {/* Right */}
        <div className="col-span-3 flex flex-col gap-6 min-h-0">

          <div className="bg-white rounded-2xl border border-gray-200 p-6 flex-1 min-h-0 flex flex-col">

            <h2 className="text-lg font-semibold mb-4 shrink-0">
              Recent Activity
            </h2>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
              {activities.length > 0 ? (
                activities.map((activity) => (
                  <ActivityCard
                    key={activity.id}
                    title={activity.title}
                    subtitle={activity.subtitle}
                    time={activity.time}
                  />
                ))
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-gray-400">
                  {isLoading ? "Loading activity…" : "No recent activity yet."}
                </div>
              )}
            </div>

          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-6 flex-1 min-h-0 flex flex-col">

            <h2 className="text-lg font-semibold mb-4 shrink-0">
              AI Insights for You
            </h2>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-4">
              {insights.length > 0 ? (
                insights.map((insight) => (
                  <InsightCard key={insight.id} message={insight.message} />
                ))
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-gray-400">
                  {isLoading ? "Generating insights…" : "No AI insights yet."}
                </div>
              )}
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}