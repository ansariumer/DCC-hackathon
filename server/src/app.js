import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import fs from "node:fs";
import schemeRoutes from "./routes/schemeRoutes.js";
import eligibilityRoutes from "./routes/eligibilityRoutes.js";
import applicationRoutes from "./routes/applicationRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import { connectDatabase } from "./config/db.js";
import { notFound, errorMiddleware } from "./middleware/errorMiddleware.js";
import { uploadDirectory } from "./middleware/uploadMiddleware.js";

const app = express();
const port = Number(process.env.PORT || 5000);

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "100kb" }));

const searchLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false });
const actionLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

app.use("/api/schemes", searchLimit, schemeRoutes);
app.use("/api/eligibility", actionLimit, eligibilityRoutes);
app.use("/api/applications", actionLimit, applicationRoutes);
app.use("/api/admin", actionLimit, adminRoutes);
app.use(notFound);
app.use(errorMiddleware);

fs.mkdirSync(uploadDirectory, { recursive: true });
await connectDatabase();
app.listen(port, () => console.log(`Welfare scheme API listening on http://localhost:${port}`));
