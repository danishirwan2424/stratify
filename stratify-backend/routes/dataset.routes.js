import express from "express";
import { generateDashboard } from "../python/services/python.service.js";

const router = express.Router();

router.post("/dashboard/generate", async (req, res) => {
  try {
    const { filePath, projectType } = req.body;

    const result = await generateDashboard(filePath, projectType);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;