import { parseExcelFile } from "../python/services/pythonService.js";

export const uploadDataset = async (req, res) => {
  try {
    const filePath = req.file.path;

    const dataset = {
      name: req.file.originalname,
      path: filePath,
    };

    // send file to python for parsing
    await parseExcelFile(filePath);

    res.json({
      message: "File uploaded successfully",
      dataset,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};