import { timingSafeEqual } from "node:crypto";

export function requireAdminSecret(req, res, next) {
  const supplied = req.get("x-admin-secret") || "";
  const expected = process.env.ADMIN_SECRET || "";
  if (!expected || supplied.length !== expected.length) {
    return res.status(401).json({ success: false, message: "Invalid admin secret." });
  }
  const valid = timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
  if (!valid) return res.status(401).json({ success: false, message: "Invalid admin secret." });
  return next();
}
