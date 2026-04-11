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