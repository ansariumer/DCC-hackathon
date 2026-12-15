import { Router } from "express";
import { updateApplicationStatus } from "../controllers/adminController.js";
import { requireAdminSecret } from "../middleware/adminSecret.js";

const router = Router();
router.patch("/applications/:applicationId/status", requireAdminSecret, updateApplicationStatus);
export default router;
