import { inJuz } from "@/features/family-circle/position";
import { chapterCatalog } from "@/lib/quran-data.json";
import { configured, db, emailEnabled, registrationOpen } from "@/server/auth";
import {
  error,
  json,
  protect,
  roles,
  session,
  transaction,
} from "@/server/http";
import { z } from "zod";
import { places } from "@/features/prayer-times/places";
import zones from "@/features/prayer-times/zones.json";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const text = z.string().min(1).max(120);
const n = z.number().int().min(0).max(99999999);
const position = z.object({
  chapter: n.min(1).max(114),
  verse: n.min(1).max(286),
});
const ref = z
  .string()
  .regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}$/)
  .refine((id) => {
    const [s, v] = id.split(":").map(Number);
    return chapterCatalog[s - 1]?.verseCount >= v;
  });
const targets = z.object({
  read: n.max(6236),
  recall: n.max(6236),
  lessons: n.max(4),
});
const schemas: Record<string, z.ZodType> = {
  "myMuslim:quranGoals": targets.extend({
    pace: z.enum(["steady", "frequent", "extended"]).optional(),
    reviewsOnly: z.boolean().optional(),
    sessionMinutes: n.max(60).optional(),
    newPerSession: n.max(20).optional(),
    passage: z
      .object({ chapter: n.min(1).max(114), first: n.min(1), last: n.min(1) })
      .refine(
        (p) =>
          p.first <= p.last &&
          p.last <= chapterCatalog[p.chapter - 1].verseCount,
      )
      .optional(),
  }),
  "myMuslim:readingView": z.object({
    focus: z.boolean(),
    flow: z.boolean().optional(),
    theme: z.enum(["paper", "white", "night", "black"]).optional(),
    spacing: z.number().min(1.85).max(2.7).optional(),
    translationSize: n.min(14).max(28).optional(),
    script: z.enum(["quran", "system"]).optional(),
    zoom: z.boolean().optional(),
    spread: z.boolean().optional(),
    awake: z.boolean().optional(),
    english: z.boolean(),
    edition: z.enum(["ms.basmeih", "en.sahih"]).optional(),
    tajwid: z.boolean().optional(),
    words: z.boolean().optional(),
    inline: z.boolean().optional(),
  }),
  "myMuslim:quranJournal": z.object({
    day: z.iso.date(),
    read: z.array(ref).max(6236),
    recall: z.array(ref).max(6236),
    lessons: z.array(z.enum(["makharij", "madd", "recall", "phrasing"])).max(4),
    history: z.record(z.iso.date(), targets),
    cards: z.record(ref, z.object({ due: z.iso.date(), level: n.max(5) })),
    last: ref.optional(),
  }),
  "myMuslim:location": z
    .object({ zone: z.string(), area: z.string() })
    .refine((v) => places.some((x) => x.zone === v.zone && x.area === v.area)),
  "myMuslim:adzan": z.object({
    gradual: z.boolean().optional(),
    sounds: z
      .partialRecord(
        z.enum(["subuh", "zohor", "asar", "maghrib", "isyak"]),
        z.enum(["makkah", "madinah", "chime", "silent"]),
      )
      .optional(),
    quiet: z
      .object({
        start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      })
      .refine((q) => q.start !== q.end)
      .nullable()
      .optional(),
    enabled: z.boolean(),
    prayers: z.object({
      subuh: z.boolean(),
      zohor: z.boolean(),
      asar: z.boolean(),
      maghrib: z.boolean(),
      isyak: z.boolean(),
    }),
    leadMinutes: z.union([z.literal(0), z.literal(5), z.literal(10)]),
    sound: z.enum(["makkah", "madinah", "chime", "silent"]),
    volume: z.number().min(0.2).max(1),
  }),
  "myMuslim:adzanMutedDay": z.string().max(10),
  "myMuslim:phoneLock": z.object({
    enabled: z.boolean(),
    target: z.object({
      unit: z.enum(["ayat", "page"]),
      count: n.min(1).max(20),
      source: z.enum(["progress", "surah"]),
      chapter: n.min(1).max(114),
      verse: n.min(1).max(286),
    }),
    schedules: z
      .array(
        z.object({
          id: text.max(48),
          label: text.max(48),
          enabled: z.boolean(),
          kind: z.enum(["time", "prayer"]),
          time,
          prayer: z
            .enum(["subuh", "zohor", "asar", "maghrib", "isyak"])
            .optional(),
          offsetMinutes: n.max(60).optional(),
          days: z.array(n.max(6)).max(7),
        }),
      )
      .max(12),
    emergencyNumber: z.string().min(1).max(16),
  }),
  "myMuslim:hidePrayerTotals": z.boolean(),
  "myMuslim:zone": z
    .string()
    .refine((v) => zones.some((x) => x.jakimCode === v)),
  "myMuslim:goals": z
    .array(
      z.object({
        id: text,
        title: text,
        time,
        category: text,
        done: z.string().max(10).optional(),
      }),
    )
    .max(200),
  "myMuslim:events": z
    .array(
      z.object({
        id: text,
        title: text,
        start: z.iso.datetime({ local: true }),
        speaker: z.string().max(100),
        mosque: text,
      }),
    )
    .max(250),
  "myMuslim:fasts": z.array(z.iso.date()).max(10000),
  "myMuslim:ramadan": z.boolean(),
  "myMuslim:owed": n,
  "myMuslim:paid": n,
  "myMuslim:tasbih": n,
  "myMuslim:juz": z.array(n.min(1).max(30)).max(30),
  "quran-companion:position": position,
  "quran-companion:bookmarks": z
    .array(
      position.extend({
        ribbon: z
          .enum(["Reading", "Hafazan", "Family", "Favourite", "Revision"])
          .optional(),
      }),
    )
    .max(6236),
  "quran-companion:arabic-size": n.min(26).max(52),
  "quran-companion-learning-v1": z.record(
    text,
    z.object({ interval: n, dueAt: z.number() }),
  ),
  lastPractice: z.iso.datetime(),
};
function validate(key: string, value: unknown) {
  const pin = key.match(/^myMuslim:juzPin-([1-9]|[12]\d|30)$/);
  if (pin)
    return position
      .extend({
        circle: z.uuid().nullable(),
        cycle: n,
        assignment: z.uuid().nullable().optional(),
      })
      .refine(
        (p) =>
          inJuz(Number(pin[1]), p) && (p.circle ? p.cycle > 0 : p.cycle === 0),
      )
      .parse(value);
  const schema = /^myMuslim:solat-\d{4}-\d{2}-\d{2}$/.test(key)
    ? z.record(
        z.string(),
        z.union([
          n.max(3),
          z.object({
            timing: z.enum(["unspecified", "onTime", "qada"]),
            jemaah: z.boolean(),
          }),
        ]),
      )
    : Object.hasOwn(schemas, key)
      ? schemas[key]
      : z.never();
  return schema.parse(value);
}
export async function GET(request: Request) {
  try {
    const user = await session(request);
    const profile = user
      ? { id: user.id, name: user.name, email: user.email, ...roles(user.id) }
      : null;
    const records = user
      ? (
          await db.query(
            "select key,value,revision from personal where uid=$1",
            [user.id],
          )
        ).rows
      : [];
    return json({
      configured,
      emailEnabled,
      registrationOpen,
      profile,
      records,
      publicKey:
        process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT
          ? process.env.VAPID_PUBLIC_KEY || null
          : null,
    });
  } catch {
    return error("Account service unavailable", 503);
  }
}
export const POST = protect(async (r, id) => {
  const { key, value, revision } = z
    .object({ key: z.string(), value: z.unknown(), revision: n })
    .parse(await r.json());
  const data = JSON.stringify(validate(key, value));
  if (key === "myMuslim:owed" || key === "myMuslim:paid") {
    return transaction(async (c) => {
      await c.query('select id from "user" where id=$1 for update', [id]);
      const current = (
        await c.query(
          "select key,value,revision from personal where uid=$1 and key in ('myMuslim:owed','myMuslim:paid')",
          [id],
        )
      ).rows;
      const row = current.find((r) => r.key === key);
      if ((row?.revision ?? 0) !== revision)
        return error("Updated elsewhere. Refresh before editing.", 409);
      const other = current.find((r) => r.key !== key)?.value ?? 0;
      if (
        key === "myMuslim:owed"
          ? Number(data) < other
          : Number(data) > other && Number(data) >= (row?.value ?? 0)
      )
        return error("Review your Qada balance.", 409);
      const result = await c.query(
        "insert into personal(uid,key,value) values($1,$2,$3) on conflict(uid,key) do update set value=excluded.value,revision=personal.revision+1 returning revision",
        [id, key, data],
      );
      return json(result.rows[0]);
    });
  }
  const result =
    revision === 0
      ? await db.query(
          "insert into personal(uid,key,value) values($1,$2,$3) on conflict do nothing returning revision",
          [id, key, data],
        )
      : await db.query(
          "update personal set value=$3,revision=revision+1 where uid=$1 and key=$2 and revision=$4 returning revision",
          [id, key, data, revision],
        );
  return result.rowCount
    ? json(result.rows[0])
    : error("Updated elsewhere. Refresh before editing.", 409);
});
export const PUT = protect(async (r, id) => {
  const entries = z
    .array(z.tuple([z.string(), z.unknown()]))
    .max(5000)
    .parse(await r.json());
  return transaction(async (c) => {
    let imported = 0;
    await c.query('select id from "user" where id=$1 for update', [id]);
    const qada = entries.filter(([k]) =>
      ["myMuslim:owed", "myMuslim:paid"].includes(k),
    );
    let skipped = false;
    if (qada.length) {
      const owed = entries.find(([k]) => k === "myMuslim:owed")?.[1] ?? 0;
      const paid = entries.find(([k]) => k === "myMuslim:paid")?.[1] ?? 0;
      if (
        Number(paid) > Number(owed) ||
        new Set(qada.map(([k]) => k)).size !== qada.length
      )
        return error("Check the guest Qada balance before importing.");
      skipped = !!(
        await c.query(
          "select 1 from personal where uid=$1 and key in ('myMuslim:owed','myMuslim:paid')",
          [id],
        )
      ).rowCount;
    }
    for (const [key, value] of entries) {
      if (skipped && ["myMuslim:paid", "myMuslim:owed"].includes(key)) continue;
      const result = await c.query(
        "insert into personal(uid,key,value) values($1,$2,$3) on conflict do nothing",
        [id, key, JSON.stringify(validate(key, value))],
      );
      imported += result.rowCount ?? 0;
    }
    return json({ imported, skipped });
  });
});
