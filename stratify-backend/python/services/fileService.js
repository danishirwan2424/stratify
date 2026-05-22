// fileService.js
// This file is responsible for handling file uploads
// using Multer middleware in Node.js / Express.

// -----------------------------
// IMPORTS
// -----------------------------

// multer
// Middleware used for handling multipart/form-data
// especially file uploads.

// path
// Used for checking file extensions
// and handling file paths.


// -----------------------------
// STORAGE CONFIGURATION
// -----------------------------

// multer.diskStorage()
// Configures how uploaded files
// should be stored on disk.

const storage = multer.diskStorage({

  // destination(req, file, cb)
  // Defines where uploaded files
  // will be saved.

  // "uploads/" folder is used
  // as storage location.
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },

  // filename(req, file, cb)
  // Defines custom filename
  // for uploaded files.

  // Uses current timestamp
  // + original filename
  // to prevent duplicate names.
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});


// -----------------------------
// MULTER INSTANCE
// -----------------------------

// upload
// Creates Multer middleware
// with custom storage settings
// and file validation.

export const upload = multer({
  storage,

  // fileFilter(req, file, cb)
  // Validates allowed file types.

  fileFilter: (req, file, cb) => {

    // Get file extension
    // from uploaded filename.
    const ext = path.extname(file.originalname);

    // Allow only:
    // .xlsx (Excel files)
    // .csv  (CSV files)
    if (ext !== ".xlsx" && ext !== ".csv") {
      return cb(new Error("Only Excel/CSV allowed"));
    }

    // Accept file
    cb(null, true);
  },
});


// Final Purpose:
// This file acts as a file upload service
// for backend APIs.
//
// Flow:
// User uploads file
// → Multer checks file type
// → Generates unique filename
// → Saves file into uploads folder
// → Makes file available
//   for processing or analysis
//
// Supported files:
// ✔ .xlsx
// ✔ .csv
//
// Rejected files:
// ✖ Other file types




import multer from "multer";
import path from "path";

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

export const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    if (ext !== ".xlsx" && ext !== ".csv") {
      return cb(new Error("Only Excel/CSV allowed"));
    }
    cb(null, true);
  },
});