const express = require("express");
const router = express.Router();

const dashboardController = require("../controllers/dashboardController");

router.post("/save", dashboardController.saveDashboard);

module.exports = router;