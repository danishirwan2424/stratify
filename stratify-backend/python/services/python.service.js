// python.service.js
// This file is responsible for communicating
// with the Python backend API
// to generate dashboard data.

// -----------------------------
// IMPORTS
// -----------------------------

// axios
// Used for making HTTP requests
// from Node.js / JavaScript.
import axios from "axios";


// -----------------------------
// FUNCTION: generateDashboard
// -----------------------------
// Sends a request to the Python API
// to generate dashboard insights,
// charts, or analysis.

export const generateDashboard = async (filePath, projectType) => {
  try {

    // Step 1:
    // Send POST request to Python backend.
    // Endpoint:
    // http://localhost:8000/generate-dashboard

    const response = await axios.post(
      "http://localhost:8000/generate-dashboard",
      {

        // File path of uploaded data
        // (Excel / CSV file)
        file_path: filePath,

        // Project type selected by user
        // Example:
        // strategic
        // operational
        // analytical
        project_type: projectType,
      }
    );

    // Step 2:
    // Return response data
    // received from Python API.
    // Usually includes dashboard results,
    // charts, insights, or processed data.
    return response.data;

  } catch (error) {

    // Step 3:
    // If API request fails,
    // log the error message
    // for debugging.
    console.error(
      "Python API Error:",
      error.message
    );

    // Step 4:
    // Re-throw error
    // so calling service/controller
    // can handle it.
    throw error;
  }
};


// Final Purpose:
// This file acts as a bridge
// between the Node.js backend
// and the Python backend.
//
// Flow:
// User uploads file
// → Node.js receives file
// → Calls Python API
// → Sends file path + project type
// → Python analyzes dataset
// → Generates dashboard data
// → Returns response
// → Node.js sends result to frontend
//
// Common use case:
// Backend-to-backend communication
// for AI analysis or data processing.




import axios from "axios";

export const generateDashboard = async (filePath, projectType) => {
  try {
    const response = await axios.post("http://localhost:8000/generate-dashboard", {
      file_path: filePath,
      project_type: projectType,
    });

    return response.data;
  } catch (error) {
    console.error("Python API Error:", error.message);
    throw error;
  }
};