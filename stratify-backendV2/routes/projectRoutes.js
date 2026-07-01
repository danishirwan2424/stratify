const express = require("express");
const router = express.Router();

const {
    createProject,
    updateAIConfig,
} = require("../controllers/projectController");

// This matches POST http://localhost:5000/api/projects
router.post("/", createProject);

// This matches PUT http://localhost:5000/api/projects/:projectId/ai-config
router.put("/:projectId/ai-config", updateAIConfig); 

module.exports = router;