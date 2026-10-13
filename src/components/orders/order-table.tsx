import Link from "next/link";
import type { OrderSummary } from "@/lib/server/customer-policy";
import { orderStatusTone } from "@/lib/api/order-actions";

export function OrderTable({ orders, label }: { orders: OrderSummary[]; label: string }) {
  return (
    <div
      className="activity-table-wrap"
      role="group"
      aria-label={`${label}: scrollable table`}
      tabIndex={0}
    >
      <table className="activity-table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Recipient / delivery address</th>
            <th scope="col">Delivery date</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <Link
                  className="text-link"
                  href={`/member/bookings/${encodeURIComponent(order.id)}`}
                >
                  {order.referenceCode}
                </Link>
              </td>
              <td>
                <strong>{order.recipientName}</strong>
                <span className="activity-address">{order.dropoffAddress}</span>
              </td>
              <td>
                <time dateTime={order.preferredDeliveryDate.slice(0, 10)}>
                  {order.preferredDeliveryDate.slice(0, 10)}
                </time>
              </td>
              <td>
                <span className={`status-badge ${orderStatusTone(order.currentStatus)}`}>
                  {order.currentStatus.replaceAll("_", " ")}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
