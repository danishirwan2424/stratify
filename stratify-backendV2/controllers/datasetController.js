const pool = require("../database/connection");
const { parseDataset } = require("../services/datasetService");

// 🚀 GET DATASETS WITH TAGS INCLUDED
exports.getDatasetsByProject = async (req, res) => {
    try {
        const { project_id } = req.params;

        // Uses a LEFT JOIN combined with jsonb_agg to safely grab all tags 
        // as a neat string array ['Cleaned', 'Medical'] without duplicating rows.
        const result = await pool.query(
            `
            SELECT 
                d.*,
                COALESCE(
                    jsonb_agg(t.tag_name) FILTER (WHERE t.tag_name IS NOT NULL), 
                    '[]'::jsonb
                ) as tags
            FROM public.datasets d
            LEFT JOIN public.dataset_tags t ON d.dataset_id = t.dataset_id
            WHERE d.project_id = $1
            GROUP BY d.dataset_id
            ORDER BY d.dataset_id DESC
            `,
            [project_id]
        );

        res.json(result.rows);
    } catch (err) {
        console.error("Error retrieving datasets with tag matrices:", err);
        res.status(500).json({ message: "Internal server error" });
    }
};

// 🚀 UPLOAD DATASET AND ATTACH OPTIONAL TAGS
exports.uploadDataset = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "No file uploaded" });
        }

        const project_id = req.body.project_id;
        let workspace_id = req.body.workspace_id; // Received from frontend query context
        const rawTags = req.body.tags; 

        // 🚀 FIX: If workspace_id is missing, look it up from the project's record!
        if (!workspace_id && project_id) {
            const projectLookup = await pool.query(
                `SELECT workspace_id FROM public.projects WHERE project_id = $1`,
                [project_id]
            );
            if (projectLookup.rows.length > 0) {
                workspace_id = projectLookup.rows[0].workspace_id;
            }
        }

        const datasetInfo = parseDataset(req.file.path);

        // 1. Insert master dataset row record
        const result = await pool.query(
            `INSERT INTO public.datasets
            (project_id, uploaded_by, dataset_name, source_type, file_path, file_type, file_size, row_count, column_count, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING dataset_id`,
            [project_id, 1, req.file.originalname, "Upload", req.file.path, req.file.mimetype, req.file.size, datasetInfo.rowCount, datasetInfo.columnCount, "Active"]
        );

        const newDatasetId = result.rows[0].dataset_id;
        let finalTagsList = [];

        // 2. Safely parse incoming tags array string
        if (rawTags && workspace_id) {
            let tagsArray = [];
            try {
                tagsArray = typeof rawTags === 'string' && rawTags.startsWith('[') 
                    ? JSON.parse(rawTags) 
                    : (Array.isArray(rawTags) ? rawTags : rawTags.split(",").map(t => t.trim()));
            } catch (e) {
                tagsArray = rawTags.split(",").map(t => t.trim());
            }

            tagsArray = tagsArray.filter(t => t && t.trim().length > 0);

            for (const tagName of tagsArray) {
                // Find or insert the clean tag name in the tags directory for this specific workspace
                let tagLookup = await pool.query(
                    `SELECT tag_id FROM public.tags WHERE workspace_id = $1 AND LOWER(name) = LOWER($2)`,
                    [workspace_id, tagName]
                );

                let targetTagId;

                if (tagLookup.rows.length > 0) {
                    targetTagId = tagLookup.rows[0].tag_id;
                } else {
                    // Create the master tag under this workspace safely
                    let newTagRecord = await pool.query(
                        `INSERT INTO public.tags (workspace_id, name, color) VALUES ($1, $2, $3) RETURNING tag_id`,
                        [workspace_id, tagName, "#7C3AED"]
                    );
                    targetTagId = newTagRecord.rows[0].tag_id;
                }

                // 3. 🔗 Insert relation mapping row into dataset_tags
                await pool.query(
                    `INSERT INTO public.dataset_tags (dataset_id, tag_id, color)
                     VALUES ($1, $2, $3)
                     ON CONFLICT (dataset_id, tag_id) DO NOTHING`,
                    [newDatasetId, targetTagId, "#7C3AED"]
                );

                finalTagsList.push(tagName);
            }
        }

        res.json({
            dataset_id: newDatasetId,
            project_id,
            dataset_name: req.file.originalname,
            row_count: datasetInfo.rowCount,
            column_count: datasetInfo.columnCount,
            tags: finalTagsList
        });

    } catch (err) {
        console.error("Relational Tag Insertion Failed:", err);
        res.status(500).json({ message: "Internal server error" });
    }
};



// 🚀 UPDATE DATASET TAGS (OVERWRITE METHOD)
exports.updateDatasetTags = async (req, res) => {
    try {
        const { dataset_id } = req.params;
        const { tags, workspace_id } = req.body; // Expects tags array and current workspace_id

        if (!tags || !Array.isArray(tags) || !workspace_id) {
            return res.status(400).json({ message: "Missing required tags array or workspace_id parameters." });
        }

        const client = await pool.connect();
        
        try {
            await client.query("BEGIN");

            // Step 1: Clear old mapping links
            await client.query(`DELETE FROM public.dataset_tags WHERE dataset_id = $1`, [dataset_id]);

            const cleanTags = tags.map(t => t.trim()).filter(t => t.length > 0);

            for (const tagName of cleanTags) {
                // Find or create global tag identity
                let tagCheck = await client.query(
                    `SELECT tag_id FROM public.tags WHERE workspace_id = $1 AND LOWER(name) = LOWER($2)`,
                    [workspace_id, tagName]
                );

                let targetTagId;
                if (tagCheck.rows.length > 0) {
                    targetTagId = tagCheck.rows[0].tag_id;
                } else {
                    let newTag = await client.query(
                        `INSERT INTO public.tags (workspace_id, name, color) VALUES ($1, $2, $3) RETURNING tag_id`,
                        [workspace_id, tagName, "#7C3AED"]
                    );
                    targetTagId = newTag.rows[0].tag_id;
                }

                // Step 2: Establish connection mapping
                await client.query(
                    `INSERT INTO public.dataset_tags (dataset_id, tag_id) VALUES ($1, $2)`,
                    [dataset_id, targetTagId]
                );
            }

            await client.query("COMMIT");
            res.json({ dataset_id: Number(dataset_id), tags: cleanTags, message: "Tags updated successfully." });

        } catch (txErr) {
            await client.query("ROLLBACK");
            throw txErr;
        } finally {
            client.release();
        }

    } catch (err) {
        console.error("Update tags error:", err);
        res.status(500).json({ message: "Internal server error" });
    }
};