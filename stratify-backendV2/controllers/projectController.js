const pool = require("../database/connection");

exports.createProject = async (req, res) => {
    try {
        const {
            project_name,
            description,
            project_type,
        } = req.body;

        const created_by = req.user?.id || req.user?.user_id;
        const workspace_id = req.body.workspace_id || req.user?.workspace_id || 1;

        if (!created_by) {
            return res.status(401).json({ message: "Unauthorized." });
        }

        const result = await pool.query(
            `
            INSERT INTO projects
            (
                workspace_id,
                created_by,
                name,
                description,
                project_type,
                status
            )
            VALUES ($1,$2,$3,$4,$5,$6)
            RETURNING project_id;
            `,
            [
                workspace_id,
                created_by,
                project_name,
                description,
                project_type,
                "Draft",
            ]
        );

        res.status(201).json({
            project_id: result.rows[0].project_id,
            message: "Project created successfully.",
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: "Failed to create project.",
        });
    }
};

exports.getAllProjects = async (req, res) => {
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
             ORDER BY p.updated_at DESC`,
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
        console.error("Error in getAllProjects controller lookup:", error);
        return res.status(500).json({ message: "Server error fetching all projects." });
    }
};


exports.deleteProjects = async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.user_id;
        if (!userId) return res.status(401).json({ message: "Unauthorized." });

        const { project_ids } = req.body;

        if (!Array.isArray(project_ids) || project_ids.length === 0) {
            return res.status(400).json({ message: "project_ids must be a non-empty array." });
        }

        const placeholders = project_ids.map((_, i) => `$${i + 2}`).join(",");

        // Scoped to created_by so users can only delete their own projects,
        // regardless of what IDs the client sends.
        const result = await pool.query(
            `DELETE FROM projects
             WHERE created_by = $1
             AND project_id IN (${placeholders})
             RETURNING project_id;`,
            [userId, ...project_ids]
        );

        res.json({
            message: "Projects deleted successfully.",
            deleted_count: result.rowCount,
            deleted_ids: result.rows.map((r) => String(r.project_id)),
        });

    } catch (err) {
        console.error("Error deleting projects:", err);
        res.status(500).json({
            message: "Failed to delete projects.",
        });
    }
};


// Update project with AI settings and move status out of draft mode
exports.updateAIConfig = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { ai_objective, custom_instructions, status } = req.body;

        const result = await pool.query(
            `
            UPDATE projects
            SET 
                ai_objective = $1,
                custom_instructions = $2,
                status = $3,
                updated_at = NOW()
            WHERE project_id = $4
            RETURNING project_id, name, status, ai_objective;
            `,
            [
                ai_objective, 
                custom_instructions, 
                status || 'Completed', 
                projectId
            ]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ 
                message: "Project not found." 
            });
        }

        res.json({
            message: "AI Configuration updated successfully.",
            project: result.rows[0]
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: "Failed to update AI configuration.",
        });
    }
};