// ===============================
// HOME STATISTICS
// ===============================
exports.getStats = async (req, res) => {
    res.json({
        projects: 7,
        projectsChange: "+2 from last month",

        datasets: 23,
        datasetsChange: "+5 from last month",

        dashboards: 14,
        dashboardsChange: "+3 from last month",

        reports: 9,
        reportsChange: "+1 from last month",
    });
};

// ===============================
// RECENT PROJECTS
// ===============================
exports.getProjects = async (req, res) => {
    res.json([
        {
            id: "1",
            title: "Sales Performance Analysis",
            updated: "2 hours ago",
            datasets: 3,
            status: "Active",
        },
        {
            id: "2",
            title: "Customer Segmentation",
            updated: "Yesterday",
            datasets: 2,
            status: "Active",
        },
        {
            id: "3",
            title: "Marketing Campaign Analysis",
            updated: "2 days ago",
            datasets: 4,
            status: "In Progress",
        },
        {
            id: "4",
            title: "Financial Overview Q2 2026",
            updated: "3 days ago",
            datasets: 2,
            status: "Draft",
        },
        {
            id: "5",
            title: "Inventory Optimization",
            updated: "5 days ago",
            datasets: 1,
            status: "Active",
        },
    ]);
};

// ===============================
// RECENT ACTIVITY
// ===============================
exports.getActivity = async (req, res) => {
    res.json([
        {
            id: "1",
            title: "Sales_Q2_2026.xlsx",
            subtitle: "Dataset uploaded",
            time: "2 hours ago",
        },
        {
            id: "2",
            title: "Executive Dashboard",
            subtitle: "Dashboard viewed",
            time: "3 hours ago",
        },
        {
            id: "3",
            title: "Marketing Analysis",
            subtitle: "Report generated",
            time: "1 day ago",
        },
        {
            id: "4",
            title: "Customer_Data.csv",
            subtitle: "Dataset cleaned",
            time: "2 days ago",
        },
        {
            id: "5",
            title: "Sales Performance",
            subtitle: "AI insight generated",
            time: "3 days ago",
        },
    ]);
};

// ===============================
// AI INSIGHTS
// ===============================
exports.getInsights = async (req, res) => {
    res.json([
        {
            id: "1",
            message: "Sales dropped 12% compared to last month. Consider reviewing your top-performing regions.",
        },
        {
            id: "2",
            message: "3 datasets contain missing values that may affect dashboard accuracy.",
        },
        {
            id: "3",
            message: "Customer churn increased by 8% this month. Retention analysis is recommended.",
        },
    ]);
};