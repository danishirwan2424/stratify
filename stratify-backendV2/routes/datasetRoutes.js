const express = require("express");
const router = express.Router();

const upload = require("../middleware/upload");
// 🚀 Option A: Destructured functions are imported here safely
const { uploadDataset, updateDatasetTags } = require("../controllers/datasetController");

// Existing upload route
router.post("/upload", upload.single("file"), uploadDataset);

// 🚀 Fix: Use the destructured function directly and remove the duplicate line!
router.put("/:dataset_id/tags", updateDatasetTags);

module.exports = router;