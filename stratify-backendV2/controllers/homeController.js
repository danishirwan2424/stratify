const pool = require("../database/connection"); 

// ===============================
// HOME STATISTICS (DYNAMICALLY UPDATED)
// ===============================
exports.getStats = async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.user_id;

        if (!userId) {
            return res.status(401).json({ message: "Unauthorized context signature." });
        }

        const projectCountResult = await pool.query(
            `SELECT COUNT(*) as total_projects FROM projects WHERE created_by = $1`,
            [userId]
        );

        const datasetCountResult = await pool.query(
            `SELECT COUNT(*) as total_datasets 
             FROM datasets d
             INNER JOIN projects p ON d.project_id = p.project_id
             WHERE p.created_by = $1`,
            [userId]
        );

        const projectCountRow = projectCountResult.rows[0];
        const datasetCountRow = datasetCountResult.rows[0];

        return res.json({
            projects: parseInt(projectCountRow.total_projects, 10),
            projectsChange: "Real-time summary tracking",
            datasets: parseInt(datasetCountRow.total_datasets, 10),
            datasetsChange: "Real-time file uploads tracking",
            dashboards: 0,
            dashboardsChange: "Placeholder tracking",
            reports: 0,
            reportsChange: "Placeholder tracking",
        });

    } catch (error) {
        console.error("Error executing home statistics counter query pools:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to compile aggregate database telemetry rows."
        });
    }
};

// ===============================
// RECENT PROJECTS
// ===============================
exports.getProjects = async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.user_id;
        if (!userId) return res.status(401).json({ message: "Unauthorized." });

        const projectResult = await pool.query(
            `SELECT 
                p.project_id, 
                p.workspace_id,
                p.name, 
                p.status, 
                p.project_type,
                p.updated_at,
                (SELECT COUNT(*) FROM datasets d WHERE d.project_id = p.project_id) as datasets_count
             FROM projects p
             WHERE p.created_by = $1 
             ORDER BY p.updated_at DESC 
             LIMIT 5`,
            [userId]
        );
        const projectRows = projectResult.rows;

        if (projectRows.length === 0) {
            return res.json([]);
        }

        const workspaceIds = [...new Set(projectRows.map((p) => p.workspace_id))];
        const placeholders = workspaceIds.map((_, i) => `$${i + 1}`).join(",");

        const memberResult = await pool.query(
            `SELECT 
                wm.workspace_id,
                u.user_id,
                u.username,
                u.avatar_url,
                wm.joined_at
             FROM workspace_members wm
             INNER JOIN users u ON u.user_id = wm.user_id
             WHERE wm.workspace_id IN (${placeholders})
             ORDER BY wm.joined_at ASC`,
            workspaceIds
        );
        const memberRows = memberResult.rows;

        const membersByWorkspace = new Map();
        for (const row of memberRows) {
            const list = membersByWorkspace.get(row.workspace_id) || [];
            list.push({
                user_id: String(row.user_id),
                username: row.username,
                avatar_url: row.avatar_url || null,
            });
            membersByWorkspace.set(row.workspace_id, list);
        }

        const formattedProjects = projectRows.map(project => ({
            project_id: String(project.project_id),
            name: project.name,
            status: project.status || "Active",
            project_type: project.project_type || null,
            datasets: parseInt(project.datasets_count, 10) || 0,
            updated_at: project.updated_at,
            members: (membersByWorkspace.get(project.workspace_id) || []).slice(0, 4),
        }));

        return res.json(formattedProjects);

    } catch (error) {
        console.error("Error in getProjects controller lookup:", error);
        return res.status(500).json({ message: "Server error fetching recent projects matrix." });
    }
};

// ===============================
// RECENT ACTIVITY
// ===============================
exports.getActivity = async (req, res) => {
    // Keeps fallback or you can wire this up to log tables later
    res.json([
        { id: "1", title: "Sales_Q2_2026.xlsx", subtitle: "Dataset uploaded", time: "2 hours ago" },
        { id: "2", title: "Executive Dashboard", subtitle: "Dashboard viewed", time: "3 hours ago" }
    ]); // [cite: 76, 77]
};

// ===============================
// AI INSIGHTS
// ===============================
exports.getInsights = async (req, res) => {
    res.json([
        { id: "1", message: "Review dashboard layout components for optimal render bounds." }
    ]);
};