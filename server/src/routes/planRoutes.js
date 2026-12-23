const express = require("express");
const { listPlans, getPlan } = require("../controllers/planController");

const router = express.Router();

router.get("/", listPlans);
router.get("/:planKey", getPlan);

module.exports = router;
