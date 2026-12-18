import {test} from "node:test";
import assert from "node:assert/strict";
import {missing} from "../features/reminders/merge.ts";
const a={id:"1", title:"Read",time:"12:05",category:"Al-Quran"};
const b={...a,id:"2",time:"21:00"};
test("A guest reminder at a new time can join an existing list once",()=>{
const account=[{...a,done:"2026-12-18"}];
assert.deepEqual(missing(account,[a,b,b,{...a,id:"3",title:" READ "}]),[b]);
assert.deepEqual(missing([...account,b],[a,b]),[]);
assert.equal(account[0].done,"2026-12-18");
});
test("Invalid guest rows never enter the reminder picker",()=>assert.deepEqual(missing([],[null,{}, {...a,time:"24:00"},{...a,title:"  "}]),[]));
