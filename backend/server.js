require("dns").setServers(["8.8.8.8", "8.8.4.4"]);
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./src/config/db");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/v1/health", (req, res) => res.json({ ok: true }));
app.use("/api/v1/auth", require("./src/routes/authRoutes"));
app.use("/api/v1/categories", require("./src/routes/categoryRoutes"));
app.use("/api/v1/products", require("./src/routes/productRoutes"));
app.use("/api/v1/sales", require("./src/routes/saleRoutes"));
app.use("/api/v1/restocks", require("./src/routes/restockRoutes"));
app.use("/api/v1/dashboard", require("./src/routes/dashboardRoutes"));
app.use("/api/v1/reports", require("./src/routes/reportRoutes"));
app.use("/api/v1/alerts", require("./src/routes/alertRoutes"));
app.use("/api/v1/stock-history", require("./src/routes/stockRoutes"));
app.use("/api/v1/analytics", require("./src/routes/analyticsRoutes"));

connectDB()
  .then(() => {
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, "0.0.0.0", () => console.log(`Server on port ${PORT}`));
  })
  .catch((err) => console.error(err));