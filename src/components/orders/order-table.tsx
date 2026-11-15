"use client";
import { useConfirmNavigation } from "@/components/layout/unsaved-changes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { orderFact, type OrderListItem } from "@/lib/api/order-facts";
import { orderHref, orderPlace } from "./order-card";

/**
 * The desktop Orders table (Figma screen 05). The reference leads each row in
 * full, as on the app's order cards. The recipient cell holds the
 * row's one link (the keyboard and screen-reader target); a click anywhere
 * else on the row follows the same link, unless the member is selecting text.
 */
export function OrderTable({ orders }: { orders: OrderListItem[] }) {
  const router = useRouter();
  const confirmNavigation = useConfirmNavigation();
  return (
    <div className="order-table-wrap">
      <table className="order-table">
        <caption className="sr-only">Orders</caption>
        <thead>
          <tr>
            <th scope="col">Reference</th>
            <th scope="col">Recipient</th>
            <th scope="col">Status</th>
            <th scope="col">Delivery</th>
            <th scope="col">Address</th>
            <td aria-hidden="true" />
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const href = orderHref(order);
            return (
              <tr
                key={order.id}
                onClick={(event) => {
                  if ((event.target as Element).closest("a")) return;
                  if (window.getSelection()?.toString()) return;
                  confirmNavigation(() => router.push(href));
                }}
              >
                <td className="order-table-ref">{order.referenceCode}</td>
                <td>
                  <Link href={href} className="order-table-main">
                    {order.recipientName}
                  </Link>
                </td>
                <td>
                  <StatusChip status={order.currentStatus} />
                </td>
                <td>{orderFact(order)}</td>
                <td className="muted order-table-address">
                  <span>{orderPlace(order)}</span>
                </td>
                <td className="order-table-chevron" aria-hidden="true">
                  <Icon name="chevron" size={20} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
