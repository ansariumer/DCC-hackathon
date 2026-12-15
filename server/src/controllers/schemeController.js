import Scheme from "../models/Scheme.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listSchemes = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page || "1", 10));
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit || "10", 10)));
  const query = { isActive: true };
  if (req.query.category) query.category = String(req.query.category);
  if (req.query.search) {
    const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const search = new RegExp(escaped, "i");
    query.$or = [
      { name: search },
      { shortDescription: search },
      { description: search },
      { category: search },
    ];
  }
  const [schemes, total] = await Promise.all([
    Scheme.find(query).select("-__v").sort({ name: 1 }).skip((page - 1) * limit).limit(limit),
    Scheme.countDocuments(query),
  ]);
  res.json({
    success: true,
    data: { schemes, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
  });
});

export const getScheme = asyncHandler(async (req, res) => {
  const scheme = await Scheme.findOne({ _id: req.params.id, isActive: true }).select("-__v");
  if (!scheme) return res.status(404).json({ success: false, message: "Scheme not found." });
  res.json({ success: true, data: { scheme } });
});
