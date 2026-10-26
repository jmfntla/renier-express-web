"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { Notice } from "@/lib/api/notifications";

export const NOTIFICATION_PAGE_SIZE = 20;

export function notificationsKey(memberId: string) {
  return [memberId, "notifications"] as const;
}

/**
 * The member's notifications, newest first, 20 at a time. The bell's dot and
 * the inbox share this one query. Like the mobile app, the dot shows whether
 * any loaded notification is unread; the backend has no unread total.
 */
export function useNotifications() {
  const member = useMember();
  return useInfiniteQuery({
    queryKey: notificationsKey(member.id),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      api<Notice[]>(
        `/api/customer/notifications?limit=${NOTIFICATION_PAGE_SIZE}&offset=${pageParam}`,
        { signal },
      ),
    getNextPageParam: (last, pages) =>
      last.length === NOTIFICATION_PAGE_SIZE ? pages.length * NOTIFICATION_PAGE_SIZE : undefined,
    refetchInterval: 60000,
  });
}

/** An order link only for an ID-like value, never arbitrary text from a notification. */
export function noticeOrderId(notice: Notice) {
  const id = notice.data?.orderId;
  return id && /^[A-Za-z0-9_-]+$/.test(id) ? id : undefined;
}
