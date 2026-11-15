// Writes src/components/ui/icon-paths.ts: the website's icon set, taken from
// Material Icons (@material-design-icons/svg, Apache-2.0) in the variants the
// app uses (owner, renier-express 2e6ff01): rounded everywhere, except
// inventory_2, home and delivery_dining, which are outlined; info_outline and
// lock_outline have no rounded file in the package and use the outlined glyph.
// To add an icon: add a row below (key, style/glyph from
// node_modules/@material-design-icons/svg, the Flutter name, its use), then run
// `node scripts/build-icons.mjs`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format } from "prettier";

const root = "node_modules/@material-design-icons/svg";
const target = "src/components/ui/icon-paths.ts";

// [key, style/glyph, Flutter name, use]
const icons = [
  ["account", "round/person_outline", "person_outline_rounded", "account, profile"],
  ["add", "round/add", "add_rounded", "add"],
  ["add-location", "round/add_location_alt", "add_location_alt_rounded", "new saved address"],
  ["add-photo", "round/add_a_photo", "add_a_photo_rounded", "add a photo"],
  ["arrow-back", "round/arrow_back", "arrow_back_rounded", "back (in-page)"],
  ["back", "round/arrow_back_ios_new", "arrow_back_ios_new_rounded", "back to the previous page"],
  ["bell", "round/notifications_none", "notifications_none_rounded", "notification bell"],
  ["block", "round/block", "block_rounded", "refused, blocked"],
  ["bookmark", "round/bookmark", "bookmark_rounded", "saved (selected)"],
  ["bookmark-outline", "round/bookmark_border", "bookmark_border_rounded", "saved addresses"],
  ["calendar", "round/calendar_today", "calendar_today_rounded", "dates"],
  ["call", "round/phone", "phone_rounded", "phone numbers"],
  ["camera", "round/photo_camera", "photo_camera_rounded", "take a photo"],
  ["cancel", "round/cancel", "cancel_rounded", "cancelled"],
  ["chat", "round/chat_bubble_outline", "chat_bubble_outline_rounded", "messages, contact"],
  ["check", "round/check", "check_rounded", "done, selected"],
  ["check-circle", "round/check_circle_outline", "check_circle_outline_rounded", "success"],
  ["check-circle-filled", "round/check_circle", "check_circle_rounded", "completed step"],
  [
    "chevron",
    "round/chevron_right",
    "chevron_right_rounded",
    "row disclosure; rotate for other directions",
  ],
  ["close", "round/close", "close_rounded", "close, dismiss"],
  ["cloud-off", "round/cloud_off", "cloud_off_rounded", "offline"],
  ["copy", "round/content_copy", "copy_rounded", "copy"],
  ["delete", "round/delete_outline", "delete_outline_rounded", "delete"],
  ["delivery", "outlined/delivery_dining", "delivery_dining_outlined", "rider, delivery"],
  ["description", "round/description", "description_rounded", "documents, terms"],
  ["directions", "round/directions", "directions_rounded", "route"],
  ["download", "outlined/download", "download_outlined", "download"],
  ["edit", "round/edit", "edit_rounded", "edit"],
  ["edit-location", "round/edit_location_alt", "edit_location_alt_rounded", "change a location"],
  ["error", "round/error_outline", "error_outline_rounded", "error"],
  ["event-repeat", "round/event_repeat", "event_repeat_rounded", "reschedule"],
  ["expand", "round/expand_more", "expand_more_rounded", "open a menu or section"],
  ["flash", "round/flash_on", "flash_on_rounded", "same-day"],
  ["fullscreen", "round/fullscreen", "fullscreen_rounded", "full-screen map"],
  ["help", "round/help_outline", "help_outline_rounded", "help"],
  ["history", "round/history", "history_rounded", "history"],
  ["home", "outlined/home", "home_outlined", "Home"],
  ["hourglass", "round/hourglass_top", "hourglass_top_rounded", "waiting"],
  ["info", "outlined/info", "info_outline_rounded", "information"],
  ["local-shipping", "round/local_shipping", "local_shipping_rounded", "in transit"],
  ["lock", "outlined/lock", "lock_outline_rounded", "password, locked"],
  ["logout", "round/logout", "logout_rounded", "sign out"],
  ["mail", "round/mail_outline", "mail_outline_rounded", "email"],
  ["map", "round/map", "map_rounded", "map"],
  ["moped", "round/electric_moped", "electric_moped_rounded", "the in-app brand mark"],
  ["my-location", "round/my_location", "my_location_rounded", "use my location"],
  ["notes", "round/notes", "notes_rounded", "notes, instructions"],
  ["open-in-new", "round/open_in_new", "open_in_new_rounded", "opens elsewhere"],
  ["parcel", "outlined/inventory_2", "inventory_2_outlined", "parcels, orders"],
  ["photo-library", "round/photo_library", "photo_library_rounded", "choose a photo"],
  ["pin", "round/location_on", "location_on_rounded", "addresses, locations"],
  ["refresh", "round/refresh", "refresh_rounded", "reload"],
  ["remove", "round/remove", "remove_rounded", "remove, decrease"],
  ["report", "round/report", "report_rounded", "error message"],
  ["schedule", "round/schedule", "schedule_rounded", "times"],
  ["search", "round/search", "search_rounded", "search"],
  ["shield", "round/shield", "shield_rounded", "privacy, security"],
  ["star", "round/star", "star_rounded", "rating (filled)"],
  ["star-outline", "round/star_outline", "star_outline_rounded", "rating (empty)"],
  ["store", "round/store_mall_directory", "store_mall_directory_rounded", "hub, pickup point"],
  ["timer", "round/timer", "timer_rounded", "countdown"],
  ["verified", "round/verified", "verified_rounded", "verified"],
  ["visibility", "round/visibility", "visibility_rounded", "show password"],
  ["visibility-off", "round/visibility_off", "visibility_off_rounded", "hide password"],
  ["warning", "round/warning_amber", "warning_amber_rounded", "warning"],
];

function toPath(svg, file) {
  const body = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const parts = [];
  const re = /<(\w+)([^>]*)\/>/g;
  let m;
  let consumed = "";
  while ((m = re.exec(body))) {
    consumed += m[0];
    const [, tag, attrs] = m;
    if (/fill="none"|opacity/.test(attrs)) throw new Error(`${file}: unsupported attrs ${attrs}`);
    const a = Object.fromEntries([...attrs.matchAll(/(\w+)="([^"]*)"/g)].map((x) => [x[1], x[2]]));
    if (tag === "path") parts.push(a.d);
    else if (tag === "circle") {
      const cx = +a.cx,
        cy = +a.cy,
        r = +a.r;
      parts.push(`M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`);
    } else throw new Error(`${file}: unsupported <${tag}>`);
  }
  if (consumed !== body) throw new Error(`${file}: unparsed content`);
  return parts.join("");
}
const lines = [
  "// Generated by scripts/build-icons.mjs from @material-design-icons/svg",
  "// (Apache-2.0). Do not edit by hand: add the icon to that script and run it.",
  "export const iconPaths = {",
];
for (const [key, glyph, flutter, use] of icons) {
  const file = join(root, `${glyph}.svg`);
  const d = toPath(readFileSync(file, "utf8"), file);
  lines.push(`  // ${flutter}: ${use}`);
  lines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(d)},`);
}
lines.push("} as const;", "");
const source = await format(lines.join("\n"), { filepath: target });
writeFileSync(target, source);
console.log(`Wrote ${icons.length} icons to ${target}.`);
