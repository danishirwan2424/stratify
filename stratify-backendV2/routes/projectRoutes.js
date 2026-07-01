const express = require("express");
const router = express.Router();

const {
    createProject,
    updateAIConfig,
} = require("../controllers/projectController");

// POST /api/projects
router.post("/", createProject);

// PUT /api/projects/:projectId/ai-config
router.put("/:projectId/ai-config", updateAIConfig);

module.exports = router;