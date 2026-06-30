const express = require("express");
const router = express.Router();

const {
    getStats,
    getProjects,
    getActivity,
    getInsights,
} = require("../controllers/homeController");

router.get("/stats", getStats);
router.get("/projects", getProjects);
router.get("/activity", getActivity);
router.get("/insights", getInsights);

module.exports = router;