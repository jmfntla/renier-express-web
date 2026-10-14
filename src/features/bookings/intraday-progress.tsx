"use client";
import { useQuery } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import { useMember } from "@/features/auth/member-session";
import type { OrderDetail } from "@/lib/api/bookings";
import { recordedTime } from "@/lib/api/order-evidence";

export function IntradayMessage({ order, expiresAt }: { order?: OrderDetail; expiresAt?: string }) {
  const deadline = order ? order.intradayExpiresAt : expiresAt;
  const accepted = order?.history.some((event) =>
    event.remarks?.includes("Intra-day insertion accepted"),
  );
  const fallback = order?.history.some((event) =>
    /Intra-day insertion (declined|timed out)/.test(event.remarks ?? ""),
  );
  if (order?.currentStatus === "cancelled")
    return expiresAt ? <p role="status">This pickup request was cancelled.</p> : null;
  if (deadline && (!order || order.currentStatus === "order_placed"))
    return (
      <div role="status">
        <h2>Waiting for rider response</h2>
        <p>Response deadline: {recordedTime(deadline)} (Philippine time).</p>
        <p>
          If the deadline passes, wait for the updated booking before making another request. A
          declined or expired pickup moves to the next day; the requested delivery date is kept when
          it still fits.
        </p>
      </div>
    );
  if (fallback)
    return (
      <div role="status">
        <h2>Pickup rescheduled</h2>
        <p>
          Your request moved to scheduled delivery. Pickup:{" "}
          {order!.preferredPickupDate.slice(0, 10)}. Delivery:{" "}
          {order!.preferredDeliveryDate.slice(0, 10)}.
        </p>
      </div>
    );
  if (accepted)
    return (
      <p role="status">
        Your same-day pickup was accepted. Follow the order history for delivery updates.
      </p>
    );
  return null;
}

export function IntradayProgress({ id, expiresAt }: { id: string; expiresAt?: string }) {
  const member = useMember();
  const query = useQuery({
    queryKey: [member.id, "booking", id],
    queryFn: ({ signal }) =>
      api<OrderDetail>(`/api/customer/bookings/${encodeURIComponent(id)}`, { signal }),
    refetchInterval: (query) =>
      !query.state.data || query.state.data.intradayExpiresAt ? 15000 : false,
    refetchIntervalInBackground: false,
  });
  const denied = query.error instanceof ClientError && [401, 403, 404].includes(query.error.status);
  return (
    <section className="section-gap" aria-label="Pickup request status">
      {!denied && <IntradayMessage order={query.data} expiresAt={expiresAt} />}
      {query.error && (
        <p role="alert">
          The latest request status could not be checked.{" "}
          {denied ? "Open your orders to check access." : "Refresh before making another request."}
        </p>
      )}
      <button
        type="button"
        className="text-button"
        disabled={query.isFetching}
        onClick={() => query.refetch()}
      >
        Refresh request status
      </button>
    </section>
  );
}
