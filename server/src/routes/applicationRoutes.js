import { Router } from "express";
import { submitApplication, trackApplication } from "../controllers/applicationController.js";
import { applicationUpload } from "../middleware/uploadMiddleware.js";

const router = Router();
router.post("/", applicationUpload.any(), submitApplication);
router.get("/track/:applicationId", trackApplication);
export default router;
