const express = require("express");
const router = express.Router();

const upload = require("../middleware/upload");
const {
    uploadDataset,
} = require("../controllers/datasetController");

router.post(
    "/upload",
    upload.single("file"),
    uploadDataset
);

module.exports = router;