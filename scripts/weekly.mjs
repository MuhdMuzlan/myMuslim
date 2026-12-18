export async function advanceWeekly(db, only = null) {
  // Start the next weekly occurrence only after every part is complete.
  await db.query(
    `with due as (
 select id from surah_nights n where ($1::uuid is null or n.id=$1) and weekly and starts+interval '7 days'<=now()
 and not exists(select 1 from surah_turns t where t.night=n.id and not done)
 for update skip locked
 ), moved as (
 update surah_nights n set starts=starts+interval '7 days'*floor(extract(epoch from (now()-starts))/604800)
 from due where n.id=due.id returning n.id
 ), cleared as (delete from turn_notices where night in (select id from moved)) update surah_turns set version=version+1,resume=first,reader=null,done=false,recipient=null,offered=null,offered_at=null where night in (select id from moved)`,
    [only],
  );
}
