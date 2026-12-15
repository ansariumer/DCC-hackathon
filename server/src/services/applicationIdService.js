import { randomBytes } from "node:crypto";

export function generateApplicationId() {
  return `WEL-${randomBytes(8).toString("hex").toUpperCase()}`;
}
