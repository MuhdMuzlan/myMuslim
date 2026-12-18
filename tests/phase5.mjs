import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {authorities,directory} from "../features/zakat/authorities.ts";
import {splitTurns} from "../features/surah-night/model.ts";
import {alerts} from "../scripts/schedule.mjs";
const json=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),"utf8"));
test("All JAKIM states have fixed HTTPS zakat destinations",()=>{
const states=new Set(json("../features/prayer-times/zones.json").map(z=>z.negeri));
assert.equal(states.size,14);
assert.deepEqual(new Set(Object.keys(authorities)),states);
for (const dest of [directory,...Object.values(authorities).map(a=>a.url)]) {
 const url=new URL(dest);assert.equal(url.protocol,"https:");assert.equal(url.search,"");assert.equal(url.username,"");
}
});
test("Every surah splits into nonempty consecutive parts through the last ayah",()=>{
for (const {verseCount} of json("../lib/quran-data.json").chapterCatalog)for(let n=1;n<=30;n++){
 const ends=splitTurns(verseCount,n);
 assert.equal(ends.length,Math.min(n,verseCount));
 assert.equal(ends.at(-1),verseCount);
 assert.ok(ends.every((end,i)=>end>(ends[i-1]??0)));
}
});
test("Family reminders require opt-in and respect quiet hours across midnight",()=>{
 const now=new Date("2026-12-18T00:01:00+08:00");
 const familyDue=[{kind:"night",id:"n",at:"2026-12-18T00:00"},{kind:"handoff",id:"h",at:"2026-12-17T23:59"}];
 const due=settings=>alerts({...settings,familyDue},{},[],now).map(x=>x[1]);
 assert.deepEqual(due({}),[]);
 assert.deepEqual(due({family:true}),["night","handoff"]);
 assert.deepEqual(due({family:true,quiet_start:"22:00",quiet_end:"00:00"}),["night"]);
 assert.deepEqual(due({family:true,quiet_start:"22:00",quiet_end:"06:00"}),[]);
});
