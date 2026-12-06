const express = require("express");
const auth = require("../middleware/auth");
const requireOwner = require("../middleware/requireOwner");
const { sales } = require("../controllers/analyticsController");

const router = express.Router();

router.get("/sales", auth, requireOwner, sales);

module.exports = router;