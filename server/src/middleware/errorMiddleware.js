export function notFound(req, res) {
  res.status(404).json({ success: false, message: "API route not found." });
}

export function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ success: false, message: "A PDF exceeds the configured maximum file size." });
  }
  if (error?.code === "LIMIT_UNEXPECTED_FILE") {
    return res.status(400).json({ success: false, message: "An unexpected PDF field was uploaded." });
  }
  const status = error.statusCode || error.status || 500;
  const message = status >= 500 ? "An unexpected server error occurred." : error.message;
  res.status(status).json({ success: false, message });
}
