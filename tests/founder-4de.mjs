import test from "node:test";
import assert from "node:assert/strict";
import {following,nextAvailable,assignmentLabel} from "../features/family-circle/assignment.ts";
import {grade,empty,today,passageProgress} from "../features/goals/model.ts";
const board={members:[{id:"a",name:"Amir"}],reserved:[{reader:"a",juz:30}],completed:[{juz:1}]};
test("Assignment text identifies the holder, viewer and finished juz",()=>{
 assert.equal(assignmentLabel(board,30,"a"),"Reserved by you");
 assert.equal(assignmentLabel(board,30,"b"),"Preview only · Reserved by Amir");
 assert.match(assignmentLabel(board,1,"a"),/Completed/);
 assert.equal(assignmentLabel(null,1),"Preview only");
});
test("Reservation fallback wraps and skips completed and held juz",()=>{
 assert.equal(nextAvailable(board,30),2);
 assert.equal(nextAvailable({...board,completed:Array.from({length:29},(_,i)=>({juz:i+1}))},30),null);
});
test("Optional handoff suggestion can cross a surah but never a juz",()=>{
 const pos=(chapter,verse)=>({chapter,verse});
 assert.deepEqual(following(pos(2,150),286,pos(2,252)),pos(2,151));
 assert.deepEqual(following(pos(1,7),7,pos(2,141)),pos(2,1));
 assert.equal(following(pos(2,252),286,pos(2,252)),null);
});
test("Repeated retries count once for practice and remain due until remembered",()=>{
 let j=today(empty,"2026-12-18");
 for(const [id,ok] of [["1:1",false],["1:1",false],["1:2",true]])j=grade(j,id,ok);
 const p={chapter:1,first:1,last:3};
 const result=passageProgress(j,p);
 assert.equal(j.recall.length,2);
 assert.equal(result.ready,1);
 assert.equal(result.fresh,1);
 assert.deepEqual(result.due,["1:1"]);
 assert.equal(passageProgress(grade(j,"1:1",true),p).target,"1:3");
});
