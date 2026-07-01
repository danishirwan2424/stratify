const pool = require("../database/connection");

exports.createProject = async (req, res) => {
    try {

        const {
            project_name,
            description,
            project_type,
        } = req.body;

        // TODO: Replace with authenticated user later
        const workspace_id = 1;
        const created_by = 1;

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