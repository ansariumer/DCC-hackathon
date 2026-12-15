import multer from "multer";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const uploadDirectory = path.resolve(here, "../../private_uploads");

const storage = multer.diskStorage({
  destination: (req, file, callback) => callback(null, uploadDirectory),
  filename: (req, file, callback) => {
    const randomName = `${Date.now()}-${randomBytes(16).toString("hex")}.pdf`;
    callback(null, randomName);
  },
});

export const applicationUpload = multer({
  storage,
  limits: { fileSize: Number(process.env.MAX_FILE_SIZE_MB || 5) * 1024 * 1024, files: 10 },
  fileFilter: (req, file, callback) => {
    const extensionOk = path.extname(file.originalname).toLowerCase() === ".pdf";
    const mimeOk = file.mimetype === "application/pdf";
    if (!extensionOk || !mimeOk) {
      const error = new Error("Only PDF files are accepted.");
      error.statusCode = 400;
      return callback(error);
    }
    callback(null, true);
  },
});
