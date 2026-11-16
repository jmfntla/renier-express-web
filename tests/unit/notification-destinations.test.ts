import { expect, it } from "vitest";
import { notice, noticeHref, type Notice } from "@/lib/api/notifications";

const item = (data?: Notice["data"]) =>
  notice.parse({
    id: "notice",
    title: "Account update",
    body: "Update",
    isRead: false,
    createdAt: "2026-11-16",
    data,
  });
it("keeps all member destination fields and audience through schema parsing", () => {
  const data = {
    deletionRequestId: "deletion",
    orderId: "order",
    batchId: "batch",
    profileId: "profile",
    type: "account",
    audience: "requester",
  };
  expect(item(data).data).toEqual(data);
});
it.each([
  [
    {
      deletionRequestId: "delete",
      orderId: "order",
      batchId: "batch",
      profileId: "profile",
      audience: "requester",
    },
    "/member/delete-account",
  ],
  [{ deletionRequestId: "delete", audience: "admin" }, "/member/delete-account"],
  [{ orderId: "order-1", batchId: "batch", profileId: "profile" }, "/member/bookings/order-1"],
  [{ batchId: "batch", profileId: "profile" }, "/member/orders"],
  [{ profileId: "profile" }, "/member"],
  [{}, undefined],
  [null, undefined],
  [undefined, undefined],
  [{ deletionRequestId: "", batchId: "", profileId: "" }, undefined],
  [{ orderId: "../profile" }, undefined],
] as const)("routes %j to %s", (data, expected) => {
  expect(noticeHref(item(data))).toBe(expected);
});
it("refuses non-string destination data", () => {
  expect(() => item({ batchId: 1 } as unknown as Notice["data"])).toThrow();
});
