const pool = require("../database/connection");
const { parseDataset } = require("../services/datasetService");

exports.uploadDataset = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "No file uploaded",
            });
        }

        const project_id = req.body.project_id;
        const datasetInfo = parseDataset(req.file.path);

        // --- BULLETPROOF LENGTH CLAMPING FOR VARCHAR(50) ---
        
        // 1. Safe Dataset Name
        const originalName = req.file.originalname;
        const safeDatasetName = originalName.length > 50 
            ? originalName.substring(0, 47) + "..." 
            : originalName;

        // 2. Safe File Type (Mimetype) - e.g. Excel spreadsheet mimetypes are 65 chars long!
        const rawMimeType = req.file.mimetype || "unknown";
        const safeFileType = rawMimeType.length > 50 
            ? rawMimeType.substring(0, 50) 
            : rawMimeType;

        // 3. Safe File Path (Just in case your upload folder path is deep)
        const rawPath = req.file.path || "";
        const safeFilePath = rawPath.length > 50 
            ? rawPath.substring(rawPath.length - 50) // Keep the end of the path/filename
            : rawPath;

        // ----------------------------------------------------

        const result = await pool.query(
            `
            INSERT INTO datasets
            (
                project_id,
                uploaded_by,
                dataset_name,
                source_type,
                file_path,
                file_type,
                file_size,
                row_count,
                column_count,
                status
            )
            VALUES
            ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
            RETURNING dataset_id
            `,
            [
                project_id,
                1, // TODO: Replace with authenticated user
                safeDatasetName, 
                "Upload",
                safeFilePath,   
                safeFileType,   
                req.file.size,
                datasetInfo.rowCount,
                datasetInfo.columnCount,
                "Active", 
            ]
        );

        await pool.query(
            `
            UPDATE projects
            SET status='Uploading'
            WHERE project_id=$1
            AND status='Draft'
            `,
            [project_id]
        );

        res.json({
            dataset_id: result.rows[0].dataset_id,
            project_id,
            dataset_name: originalName, 
            row_count: datasetInfo.rowCount,
            column_count: datasetInfo.columnCount,
            preview: datasetInfo.preview,
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: err.message,
        });
    }
};