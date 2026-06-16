const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");

const inviteRoutes = require("./routes/inviteRoutes");
 
const workspaceRoutes = require("./routes/WorkspaceRoutes");

const adminRoutes = require("./routes/adminRoutes");

const app = express();

app.use(cors({
  origin: "http://localhost:5173",
  credentials: true
}));

app.use(express.json());

// ✅ ROUTES
app.use("/api/auth", authRoutes);

app.use("/api", inviteRoutes);

app.use("/api", workspaceRoutes);

app.use("/api", adminRoutes);

// TEST
app.get("/", (req, res) => {
  res.send("API running");
});

app.listen(5000, () => {
  console.log("Server running on port 5000");
});