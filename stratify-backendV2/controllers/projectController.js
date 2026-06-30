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