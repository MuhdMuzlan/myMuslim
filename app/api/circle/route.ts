import { parseRef } from "@/features/family-circle/position";
import { randomBytes, createHash } from "node:crypto";
import { json, error, protect, transaction } from "@/server/http";
import { z } from "zod";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const input = z.object({
  action: z.enum([
    "read",
    "create",
    "invite",
    "join",
    "leave",
    "reset",
    "remove",
    "revoke",
    "reserve",
    "release",
    "offer",
    "accept",
    "decline",
    "cancel",
    "mark",
    "disband",
  ]),
  name: z.string().trim().min(1).max(70).optional(),
  token: z.string().trim().max(100).optional(),
  juz: z.number().int().min(1).max(30).optional(),
  done: z.boolean().optional(),
  nextAyah: z.string().trim().max(7).optional(),
  target: z.string().min(1).max(150).optional(),
  cycle: z.number().int().positive().optional(),
  circle: z.uuid().optional(),
  invite: z.uuid().optional(),
});
export const POST = protect(async (r, id) => {
  const {
    action,
    name,
    token,
    juz,
    done,
    target,
    cycle,
    circle,
    invite,
    nextAyah,
  } = input.parse(await r.json());
  return transaction(async (c) => {
    await c.query('select id from "user" where id=$1 for update', [id]);
    // Serialize the whole cycle, including resets and membership changes.
    const row = (
      await c.query(
        "select id,name,owner,cycle from circles where id=(select circle from members where uid=$1) for update",
        [id],
      )
    ).rows[0];
    if (action === "create" || action === "join") {
      if (row) return error("Leave your current circle first");
      let group;
      if (action === "create") {
        if (!name) return error("Enter a circle name");
        group = (
          await c.query(
            "insert into circles(owner,name) values($1,$2) returning id",
            [id, name],
          )
        ).rows[0].id;
      } else {
        const digest = hash(token ?? "");
        group = (
          await c.query(
            "select id from circles where id=(select circle from circle_invites where digest=$1) for update",
            [digest],
          )
        ).rows[0]?.id;
        if (
          !group ||
          !(
            await c.query(
              "delete from circle_invites where circle=$1 and digest=$2 and expires>clock_timestamp()",
              [group, digest],
            )
          ).rowCount
        )
          return error("Invalid, used or expired invitation");
      }
      await c.query("insert into members(uid,circle) values($1,$2)", [
        id,
        group,
      ]);
      return json({ ok: true });
    }
    const members = row
      ? (
          await c.query(
            'select u.id,u.name from members m join "user" u on u.id=m.uid where circle=$1 order by u.name,u.id',
            [row.id],
          )
        ).rows
      : [];
    if (!row || !members.some((m) => m.id === id))
      return action === "read"
        ? json(null)
        : error("Circle membership required", 403);
    const owner = row.owner === id;
    if (action === "read") {
      const completed = (
        await c.query(
          "select juz,(author=$3 or $4) as undo from completions where circle=$1 and cycle=$2",
          [row.id, row.cycle, id, owner],
        )
      ).rows;
      const reserved = (
        await c.query(
          "select juz,reader,recipient,case when reader=$3 then assignment end as assignment,case when recipient is not null and ($3=reader or $3=recipient) then offered end as offered,case when $3=reader then starting end as starting from juz_reservations where circle=$1 and cycle=$2 order by juz",
          [row.id, row.cycle, id],
        )
      ).rows;
      const invites = owner
        ? (
            await c.query(
              "select id,label,expires from circle_invites where circle=$1 and expires>now() order by expires desc",
              [row.id],
            )
          ).rows
        : [];
      return json({ ...row, members, completed, reserved, invites });
    }
    if (row.id !== circle) return error("Circle membership required", 403);
    if (
      [
        "reserve",
        "release",
        "offer",
        "cancel",
        "accept",
        "decline",
        "mark",
        "reset",
      ].includes(action) &&
      cycle !== row.cycle
    )
      return error("This cycle ended. Check the new board.", 409);
    const conflict = () =>
      error("This juz changed. Check the updated board.", 409);
    if (action === "leave" && !owner)
      await c.query("delete from members where uid=$1", [id]);
    else if (
      ["invite", "remove", "revoke", "reset", "disband"].includes(action)
    ) {
      if (!owner) return error("Owner access required", 403);
      if (action === "disband")
        await c.query("delete from circles where id=$1", [circle]);
      if (action === "reset") {
        await c.query("delete from juz_reservations where circle=$1", [circle]);
        await c.query("update circles set cycle=cycle+1 where id=$1", [circle]);
      }
      if (action === "remove") {
        if (!target || target === id) return error("Choose a different member");
        await c.query("delete from members where circle=$1 and uid=$2", [
          circle,
          target,
        ]);
      }
      if (action === "invite") {
        await c.query(
          "delete from circle_invites where circle=$1 and expires<=now()",
          [circle],
        );
        const raw = randomBytes(24).toString("base64url");
        const created = (
          await c.query(
            "insert into circle_invites(circle,label,digest,expires) values($1,$2,$3,now()+interval '24 hours') returning id,expires",
            [circle, name ?? "Guest " + raw.slice(-4), hash(raw)],
          )
        ).rows[0];
        return json({ ...created, token: raw });
      }
      if (action === "revoke") {
        if (!invite) return error("Choose an invitation");
        await c.query("delete from circle_invites where circle=$1 and id=$2", [
          circle,
          invite,
        ]);
      }
    } else {
      if (!juz) return error("Choose a juz");
      const key = [circle, cycle, juz];
      const reservation = (
        await c.query(
          "select reader,recipient from juz_reservations where circle=$1 and cycle=$2 and juz=$3",
          key,
        )
      ).rows[0];
      const clear = () =>
        c.query(
          "delete from juz_reservations where circle=$1 and cycle=$2 and juz=$3",
          key,
        );
      if (action === "reserve") {
        if (
          reservation ||
          (
            await c.query(
              "select 1 from completions where circle=$1 and cycle=$2 and juz=$3",
              key,
            )
          ).rowCount
        )
          return conflict();
        await c.query(
          "insert into juz_reservations(circle,cycle,juz,reader) values($1,$2,$3,$4)",
          [...key, id],
        );
      } else if (action === "mark" && done === false) {
        if (
          !(
            await c.query(
              "delete from completions where circle=$1 and cycle=$2 and juz=$3 and (author=$4 or $5)",
              [...key, id, owner],
            )
          ).rowCount
        )
          return conflict();
      } else if (action === "accept" || action === "decline") {
        if (reservation?.recipient !== id || reservation.reader !== target)
          return conflict();
        await c.query(
          "update juz_reservations set assignment=case when $5 then gen_random_uuid() else assignment end,starting=case when $5 then offered else starting end,offered=null,reader=$4,recipient=null where circle=$1 and cycle=$2 and juz=$3",
          [
            ...key,
            action === "accept" ? id : reservation.reader,
            action === "accept",
          ],
        );
      } else {
        if (reservation?.reader !== id) return conflict();
        if (action === "release") await clear();
        else if (action === "mark" && done) {
          await c.query("insert into completions values($1,$2,$3,$4)", [
            ...key,
            id,
          ]);
          await clear();
        } else if (action === "offer" || action === "cancel") {
          if (action === "offer" && nextAyah && !parseRef(juz, nextAyah))
            return error("Enter a valid surah:ayah in this juz.");
          if (
            action === "offer" &&
            (!members.some((m) => m.id === target) ||
              target === id ||
              reservation.recipient)
          )
            return conflict();
          if (action === "cancel" && reservation.recipient !== target)
            return conflict();
          await c.query(
            "update juz_reservations set recipient=$4,offered=$5,offered_at=case when $4::text is null then null else now() end where circle=$1 and cycle=$2 and juz=$3",
            [
              ...key,
              action === "offer" ? target : null,
              action === "offer" && nextAyah ? nextAyah : null,
            ],
          );
        } else return error("Invalid action");
      }
    }
    return json({ ok: true });
  });
});
