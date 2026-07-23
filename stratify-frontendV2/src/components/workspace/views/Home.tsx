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
    // Page-level scroll instead of a clipped viewport box: sections take
    // the height their content actually needs, and the page grows instead
    // of every panel fighting over one fixed slice of the screen.
    <div className="h-full overflow-y-auto bg-gray-50">
      <div className="max-w-[1400px] mx-auto px-8 py-10 space-y-10">

        {/* Welcome */}
        <div className="flex items-start justify-between gap-6">
          <div>
            <h1 className="text-[2.25rem] leading-tight font-bold text-gray-900 tracking-tight">
              Welcome back{userName ? `, ${userName}` : ""} 👋
            </h1>
            <p className="text-gray-500 mt-2.5 text-[15px]">
              Here's what's happening in your workspace today.
            </p>
          </div>

          <button
            onClick={onCreateProject}
            className="shrink-0 mt-1 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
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

        {/* Quick actions — promoted above the fold as their own row, not
            squeezed under the projects list where it used to compete for
            the last scrap of vertical space. */}
        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Quick Start
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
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

        {/* Main content: projects take the natural height their list
            needs (capped, with their own scroll, so a long list doesn't
            stretch the page endlessly); activity and insights sit
            alongside at a matched height instead of being forced to
            fill leftover space. */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

          {/* Left */}
          <div className="xl:col-span-8 bg-white rounded-2xl border border-gray-200 p-7">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900">
                Recent Projects
              </h2>
              <button
                onClick={onViewAllProjects}
                className="text-sm font-medium text-violet-600 hover:text-violet-700 hover:underline"
              >
                View All
              </button>
            </div>

            {projects.length > 0 ? (
              <div className="max-h-[520px] overflow-y-auto pr-1 divide-y divide-gray-100">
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
              <div className="py-16 flex items-center justify-center text-sm text-gray-400">
                {isLoading
                  ? "Loading projects…"
                  : "No projects yet. Create one to get started."}
              </div>
            )}
          </div>

          {/* Right */}
          <div className="xl:col-span-4 flex flex-col gap-6">

            <div className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">
                Recent Activity
              </h2>
              <div className="max-h-[220px] overflow-y-auto divide-y divide-gray-100 pr-1">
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
                  <div className="py-8 flex items-center justify-center text-sm text-gray-400">
                    {isLoading ? "Loading activity…" : "No recent activity yet."}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                AI Insights for You
              </h2>
              <div className="max-h-[220px] overflow-y-auto space-y-3 pr-1">
                {insights.length > 0 ? (
                  insights.map((insight) => (
                    <InsightCard key={insight.id} message={insight.message} />
                  ))
                ) : (
                  <div className="py-8 flex items-center justify-center text-sm text-gray-400">
                    {isLoading ? "Generating insights…" : "No AI insights yet."}
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
