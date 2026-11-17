import * as z from "zod";

export const notice = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  isRead: z.boolean(),
  createdAt: z.string(),
  data: z
    .object({
      orderId: z.string().optional(),
      type: z.string().optional(),
      deletionRequestId: z.string().optional(),
      batchId: z.string().optional(),
      profileId: z.string().optional(),
      audience: z.string().optional(),
    })
    .nullish(),
});
export type Notice = z.infer<typeof notice>;

const channels = z.object({ inApp: z.boolean(), push: z.boolean(), email: z.boolean().optional() });
export const preferences = z.object({
  booking: channels,
  delivery: channels,
  account: channels,
  marketing: channels,
});
export type Preferences = z.infer<typeof preferences>;

const channelPatch = channels
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Choose a notification setting.");
export const preferencesPatch = z
  .object({
    booking: channelPatch.optional(),
    delivery: channelPatch.optional(),
    account: channelPatch.optional(),
    marketing: channelPatch.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Choose a notification setting.");

/** Member destinations, in the same precedence as mobile notification_routes.dart. */
export function noticeHref(item: Notice) {
  const data = item.data;
  if (data?.deletionRequestId) return "/member/delete-account";
  if (data?.orderId && /^[A-Za-z0-9_-]+$/.test(data.orderId))
    return `/member/bookings/${data.orderId}`;
  if (data?.batchId) return "/member/orders";
  if (data?.profileId) return "/member";
  return undefined;
}
