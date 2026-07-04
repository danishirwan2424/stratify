const express = require("express");
const router = express.Router();

const {
    getStats,
    getProjects,
    getActivity,
    getInsights,
} = require("../controllers/homeController");
const verifyToken = require("../middleware/verifyToken");

router.get("/stats", verifyToken, getStats);
router.get("/projects", verifyToken, getProjects);
router.get("/activity", verifyToken, getActivity);
router.get("/insights", verifyToken, getInsights);

module.exports = router;