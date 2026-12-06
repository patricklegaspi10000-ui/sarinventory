const express = require("express");
const auth = require("../middleware/auth");
const { list } = require("../controllers/stockController");

const router = express.Router();

router.get("/", auth, list);

module.exports = router;