import { z } from "zod";
import { dateOnly } from "./shipping";

export const ratingInput = z.object({ stars: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() }).strict();
export const ratingResult = z.object({ id: z.string(), orderId: z.string(), stars: z.number().int().min(1).max(5), comment: z.string().nullish(), createdAt: z.string() });
export const rescheduleInput = z.object({ newDate: dateOnly }).strict();
export const cancelledResult = z.object({ id: z.string(), currentStatus: z.literal("cancelled") });
export const canCancel = (status: string) => ["order_placed", "confirmed", "batched", "assigned"].includes(status);
export const canReschedule = (status: string) => ["confirmed", "batched", "assigned", "failed_attempt"].includes(status);
export const philippineToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
