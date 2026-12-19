import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ADZAN, nextReminder, normalizeAdzan, quietAt,
  subtractMinutes,
  matchAdzanTrigger,
} from "../features/adzan/model.ts";

const sampleDays = [
  {
    date: "2026-12-19",
    times: ["05:55", "07:08", "13:12", "16:33", "19:08", "20:22"],
  },
];

test("subtractMinutes crosses hour and midnight boundaries safely", () => {
  assert.equal(subtractMinutes("06:02", 5), "05:57");
  assert.equal(subtractMinutes("13:00", 10), "12:50");
  assert.equal(subtractMinutes("00:03", 5), "23:58");
});

test("matchAdzanTrigger excludes Syuruk and respects per-prayer toggles, lead time and quiet hours", () => {
  assert.equal(
    matchAdzanTrigger(DEFAULT_ADZAN, sampleDays, "2026-12-19", "07:08"),
    null,
  );
  const exact = matchAdzanTrigger(
    DEFAULT_ADZAN,
    sampleDays,
    "2026-12-19",
    "16:33",
  );
  assert.equal(exact?.prayer, "Asar");
  assert.equal(exact?.prayerTime, "16:33");

  const lead = matchAdzanTrigger(
    { ...DEFAULT_ADZAN, leadMinutes: 5 },
    sampleDays,
    "2026-12-19",
    "16:28",
  );
  assert.equal(lead?.prayer, "Asar");
  assert.equal(lead?.leadMinutes, 5);

  const disabled = matchAdzanTrigger(
    { ...DEFAULT_ADZAN, prayers: { ...DEFAULT_ADZAN.prayers, asar: false } },
    sampleDays,
    "2026-12-19",
    "16:33",
  );
  assert.equal(disabled, null);

  const quieted = matchAdzanTrigger(
    DEFAULT_ADZAN,
    sampleDays,
    "2026-12-19",
    "05:55",
    (t) => t >= "22:00" || t < "06:00",
  );
  assert.equal(quieted, null);
});

import { alerts } from "../scripts/schedule.mjs";
const tomorrow={...sampleDays[0],date:"2026-12-20"};
const days=[...sampleDays,tomorrow];
const today=sampleDays[0].date;
const at=time=>new Date(today+"T"+time+":00+08:00");

test("upgrade defaults and malformed sound settings are safe",()=>{
 const settings=normalizeAdzan({sound:"bogus",sounds:{subuh:"chime",asar:"silent",zohor:"oops"},quiet:{start:"55:00",end:"06:00"},volume:2,prayers:{subuh:"invalid"}});
 assert.equal(settings.sound,"makkah");
 assert.deepEqual(settings.sounds,{subuh:"chime",asar:"silent"});
 assert.equal(settings.quiet,null);
 assert.equal(settings.volume,1);
 assert.equal(settings.prayers.subuh,true);
 assert.deepEqual(normalizeAdzan({}),DEFAULT_ADZAN);
});

test("next reminder honors lead, disabled slots, quiet hours and sound overrides",()=>{
 const cfg=normalizeAdzan({prayers:{zohor:false},leadMinutes:5,sounds:{asar:"silent",subuh:"madinah"}});
 assert.deepEqual(nextReminder(cfg,days,today,"06:00",""),{prayer:"Asar",date:today,time:"16:28",sound:"silent"});
 assert.equal(nextReminder(cfg,days,today,"16:28","").prayer,"Maghrib");
 assert.equal(nextReminder(cfg,days,today,"06:30",today).sound,"madinah");
 assert.equal(nextReminder({...cfg,enabled:false},days,today,"06:30",""),undefined);
 assert.equal(nextReminder(cfg,days,today,"06:00","",t=>t==="16:28").prayer,"Maghrib");
});

test("quiet boundaries agree across foreground, push and late retries",()=>{
 const quiet={start:"22:00",end:"05:56"};
 const adzan=normalizeAdzan({quiet});
 assert.equal(quietAt(quiet,"22:00"),true);
 assert.equal(quietAt(quiet,"05:56"),false);
 assert.equal(matchAdzanTrigger(adzan,days,today,"05:55"),null);
 assert.equal(nextReminder(adzan,days,today,"00:01","").prayer,"Zohor");
 for(const t of ["05:55","05:56","05:57"])assert.deepEqual(alerts({prayers:true},{adzan},days,at(t)),[]);
 assert.equal(alerts({prayers:true},{adzan},days,at("13:12")).length,1);
});
test("mute today leaves Tadarus alerts alone and expires at Malaysia midnight",()=>{
 const settings={prayers:true,family:true,familyDue:[{at:today+"T05:55",kind:"night",id:"1"}]};
 const record={adzanMutedDay:today};
 assert.deepEqual(alerts(settings,record,days,at("05:55")).map(x=>x[1]),["night"]);
 assert.equal(alerts(settings,record,days,new Date(tomorrow.date+"T05:55:00+08:00"))[0][1],"prayer");
});
