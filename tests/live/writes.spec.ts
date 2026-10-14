import { z } from "zod";
import {
  addressInput,
  savedAddress,
  scheduledBookingInput,
  bookingCreated,
} from "../../src/lib/api/shipping";
import { orderDetail } from "../../src/lib/api/bookings";
import {
  test,
  expect,
  settings,
  accountCredentials,
  signIn,
  read,
  privateJsonFile,
  type RunRecords,
} from "./support";
import type { CreatedRecord } from "./safety";
import type { APIResponse } from "@playwright/test";

const writeDataSchema = z
  .object({
    address: addressInput,
    booking: scheduledBookingInput,
  })
  .strict();

async function writeData() {
  const parsed = writeDataSchema.safeParse(
    await privateJsonFile(process.env.QA_WRITE_DATA_FILE!, "QA_WRITE_DATA_FILE"),
  );
  expect(parsed.success, "Owner-approved write data must match backend input rules").toBe(true);
  if (!parsed.success) throw new Error("Invalid QA_WRITE_DATA_FILE.");
  expect(parsed.data.address.isDefault, "QA addresses must not replace a baseline default").toBe(
    false,
  );
  return parsed.data;
}

async function saveReceipt(response: APIResponse, record: CreatedRecord, records: RunRecords) {
  expect(response.ok(), "Creation request must succeed; never retry an uncertain result").toBe(
    true,
  );
  const body = await response.json();
  // Save the cleanup ID before full contract assertions can fail.
  if (typeof body.id === "string") await records.created(record, body.id);
  return body;
}

test("WEB-ADDR-01 WEB-SEC-06 run-owned sender and recipient create, edit and ownership denial", async ({
  context,
  browser,
  records,
}) => {
  test.skip(
    !settings.allowWrites,
    "Writes require explicit owner consent and LIVE_ALLOW_WRITES=true.",
  );
  test.skip(
    !accountCredentials("MEMBER_A") ||
      !accountCredentials("MEMBER_B") ||
      !process.env.QA_WRITE_DATA_FILE,
    "Provide designated A/B accounts and owner-approved QA_WRITE_DATA_FILE.",
  );
  const input = await writeData();
  const memberA = await signIn(context, "MEMBER_A");
  const other = await browser.newContext({ baseURL: settings.baseURL });
  try {
    const memberB = await signIn(other, "MEMBER_B");
    expect(memberA.profile.id !== memberB.profile.id, "Ownership accounts must be distinct").toBe(
      true,
    );
    for (const addressType of ["sender", "recipient"] as const) {
      const record = await records.plan(
        "address",
        "MEMBER_B",
        `${test.info().project.name}-${addressType}`,
        other.request,
      );
      const payload = { ...input.address, label: record.label, addressType };
      const response = await records.mutate(other.request, "POST", "/addresses", payload);
      const receipt = await saveReceipt(response, record, records);
      expect(savedAddress.safeParse(receipt).success, "Created address contract").toBe(true);
      expect(Boolean(record.id), "Address cleanup ID").toBe(true);
      for (const method of ["PATCH", "DELETE"]) {
        const denied = await records.mutate(
          context.request,
          method,
          `/addresses/${record.id}`,
          method === "PATCH" ? payload : undefined,
        );
        expect(
          [403, 404].includes(denied.status()),
          "Another member must not alter a QA address",
        ).toBe(true);
      }
      const patch = { ...payload, notes: `QA ${settings.runId} edited` };
      const edited = await records.mutate(other.request, "PATCH", `/addresses/${record.id}`, patch);
      expect(edited.ok(), "Owner address edit").toBe(true);
      const list = await read(other.request, "/api/customer/addresses", z.array(savedAddress));
      expect(
        list.some((address) => address.id === record.id && address.notes === patch.notes),
        "Address edit persisted",
      ).toBe(true);
    }
  } finally {
    // This session must stay open until all Member B cleanup requests finish.
    try {
      await records.cleanup();
    } finally {
      await other.close();
    }
  }
});

test("WEB-BOOK-01/04 WEB-DET-05 scheduled COD and non-COD bookings persist and cancel", async ({
  context,
  records,
}) => {
  test.skip(
    !settings.allowWrites,
    "Writes require explicit owner consent and LIVE_ALLOW_WRITES=true.",
  );
  test.skip(
    !accountCredentials("MEMBER_A") || !process.env.QA_WRITE_DATA_FILE,
    "Provide designated Member A and owner-approved QA_WRITE_DATA_FILE.",
  );
  const input = await writeData();
  await signIn(context, "MEMBER_A");
  for (const cod of [false, true]) {
    const record = await records.plan(
      "booking",
      "MEMBER_A",
      `${test.info().project.name}-${cod ? "cod" : "non-cod"}`,
      context.request,
    );
    const payload = {
      ...input.booking,
      itemDescription: record.label,
      paymentOnDelivery: cod,
      codAmount: cod ? input.booking.codAmount : 0,
    };
    if (cod)
      expect(payload.codAmount > 0, "Approved write data needs a positive COD amount").toBe(true);
    const response = await records.mutate(context.request, "POST", "/bookings", payload);
    const receipt = await saveReceipt(response, record, records);
    const parsed = bookingCreated.safeParse(receipt);
    expect(parsed.success, "Booking receipt contract").toBe(true);
    if (!parsed.success) throw new Error("Booking receipt contract mismatch.");
    expect(
      Math.round(parsed.data.totalCollectionAmount * 100) ===
        Math.round((parsed.data.deliveryFeeAmount + parsed.data.codAmount) * 100),
      "Server-confirmed total",
    ).toBe(true);
    const detail = await read(context.request, `/api/customer/bookings/${record.id}`, orderDetail);
    expect(
      detail.itemDescription === record.label && detail.referenceCode === parsed.data.referenceCode,
      "Created order identity",
    ).toBe(true);
    expect(
      detail.preferredPickupDate.slice(0, 10) === payload.preferredPickupDate &&
        detail.preferredDeliveryDate.slice(0, 10) === payload.preferredDeliveryDate,
      "Saved booking dates",
    ).toBe(true);
    expect(
      detail.pickupAddress === payload.pickupAddress &&
        detail.dropoffAddress === payload.dropoffAddress &&
        detail.recipientContact === payload.recipientContact,
      "Saved delivery details",
    ).toBe(true);
    expect(detail.codAmount === payload.codAmount, "Saved COD amount").toBe(true);
    for (const key of [
      "itemLengthCm",
      "itemWidthCm",
      "itemHeightCm",
      "itemWeightKg",
      "isFragile",
      "isPerishable",
      "keepUpright",
      "handlingNotes",
    ] as const) {
      if (payload[key] !== undefined)
        expect(detail[key] === payload[key], `Saved parcel ${key}`).toBe(true);
    }
    await records.cleanup();
  }
});
