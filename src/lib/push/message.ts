export type PushData = { profileId: string; eventId: string; orderId?: string };
export function parsePushData(value: unknown): PushData | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.profileId !== "string" ||
    v.profileId.length > 200 ||
    !v.profileId ||
    typeof v.eventId !== "string" ||
    !/^[A-Za-z0-9_-]{1,200}$/.test(v.eventId)
  )
    return null;
  if (
    v.orderId !== undefined &&
    (typeof v.orderId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(v.orderId))
  )
    return null;
  return {
    profileId: v.profileId,
    eventId: v.eventId,
    ...(v.orderId ? { orderId: v.orderId as string } : {}),
  };
}
export function notificationDestination(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value === "/member?notifications=open" ||
    /^\/member\/bookings\/[A-Za-z0-9_-]{1,200}$/.test(value)
    ? value
    : null;
}
