const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken");

const {
    createProject,
    updateAIConfig,
    getAllProjects,
    deleteProjects,
} = require("../controllers/projectController");

// This matches GET http://localhost:5000/api/projects
router.get("/", verifyToken, getAllProjects);

// This matches POST http://localhost:5000/api/projects
router.post("/", verifyToken, createProject);

// This matches PUT http://localhost:5000/api/projects/:projectId/ai-config
router.put("/:projectId/ai-config", verifyToken, updateAIConfig);

// This matches DELETE http://localhost:5000/api/projects
router.delete("/", verifyToken, deleteProjects);
module.exports = router;