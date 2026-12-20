const fs=require('node:fs'),assert=require('node:assert/strict');
// Use an existing PGlite installation for an isolated, in-memory PostgreSQL test.
const {PGlite}=require(process.env.PGLITE_MODULE_PATH||'@electric-sql/pglite');
(async()=>{
 const db=new PGlite();
 try{
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
 CREATE TABLE community_documents(id text PRIMARY KEY,payload jsonb,version bigint DEFAULT 0);
 CREATE TABLE rewards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),twitch_username text,display_name text,platform text,amount numeric,type text,title text,status text,claimed boolean,paid boolean,claimed_at timestamptz);
 CREATE TABLE trash_boss_claims(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),username text,boss integer,period_start date,period_end date,target numeric,amount numeric,reward_id uuid,UNIQUE(username,boss,period_start));
 CREATE TABLE site_tracker_hunts(hunt_id text,deleted_at timestamptz,currency text);
 CREATE TABLE site_tracker_entries(hunt_id text,username text,deleted_at timestamptz,status text,payout numeric,payout_usd numeric,call_id text,payout_recorded_at timestamptz,updated_at timestamptz);
 CREATE TABLE giveaway_luck(twitch_username text,luck numeric,vip_luck numeric);
 INSERT INTO giveaway_luck VALUES('preserved',13,7);
 INSERT INTO community_documents VALUES('hunts','{"prizeSettings":{"leaderboardStart":"2026-12-05","leaderboardEnd":"2027-01-05","leaderboardArchives":[{"start":"2026-11-05","end":"2026-12-05","prizes":[525]}],"navigation":{"tournaments":false,"community":true}}}',0);`);
 await db.exec(fs.readFileSync('supabase/migrations/20261014141350_weekly_wager_rewards.sql','utf8'));
 const migration=fs.readFileSync('supabase/migrations/20261220173507_weekly_affiliate_program.sql','utf8');
 await db.exec(migration.replaceAll('now()',"TIMESTAMPTZ '2026-12-20 12:00:00+00'"));
 const get=async sql=>(await db.query(sql)).rows;
 assert.equal((await get("select resolve_leaderboard_settings(payload->'prizeSettings','2026-12-26T00:00:00Z')->>'leaderboardStart' as start from community_documents"))[0].start,'2026-12-26');
 for(const [stamp,start,end]of [
 ['2026-12-26T00:00:00Z','2026-12-26','2027-01-05'],['2027-01-04T23:59:59Z','2026-12-26','2027-01-05'],
 ['2027-01-05T00:00:00Z','2027-01-05','2027-01-12'],['2027-02-28T12:00:00Z','2027-02-26','2027-03-05'],
 ['2028-02-29T12:00:00Z','2028-02-26','2028-03-05']]){
 const row=(await db.query("select resolve_leaderboard_settings(payload->'prizeSettings',$1::timestamptz) as settings from community_documents",[stamp])).rows[0].settings;
 assert.equal(row.leaderboardStart,start);assert.equal(row.leaderboardEnd,end);
 }
 const claim="select claim_monthly_wager('tester','weekly-1k','2026-12-19','2026-12-25',1000,5,1000) as id";
 const first=(await get(claim))[0].id;assert.equal((await get(claim))[0].id,first);
 for(const sql of ["select claim_monthly_wager('other','weekly-1k','2026-12-19','2026-12-25',1000,99,1000)","select claim_monthly_wager('other','weekly-1k','2026-12-12','2026-12-18',1000,5,1000)","select claim_monthly_wager('other','weekly-1k','2026-12-19','2026-12-25',1000,5,999.99)"])await assert.rejects(get(sql));
 await db.exec("INSERT INTO site_tracker_hunts VALUES('h',null,'USD');INSERT INTO site_tracker_entries VALUES('h','monster',null,'collected',500,500,'call','2026-12-19T00:00:00Z',now())");
 const monster="select claim_trash_boss('monster',0,'2026-12-19','2026-12-26',500,5) as id";
 assert.equal((await get(monster))[0].id,(await get(monster))[0].id);
 await assert.rejects(get("select claim_trash_boss('monster',0,'2026-12-12','2026-12-19',500,5)"));
 assert.equal(Number((await get('select count(*) as count from rewards'))[0].count),2);
 assert.equal(Number((await get("select luck from giveaway_luck where twitch_username='preserved'"))[0].luck),13);
 assert.equal(Number((await get("select vip_luck from giveaway_luck where twitch_username='preserved'"))[0].vip_luck),7);
 assert.equal((await get("select payload->'prizeSettings'->'leaderboardArchives'->0->>'start' as start from community_documents"))[0].start,'2026-11-05');
 assert.equal((await get("select has_function_privilege('anon','claim_monthly_wager(text,text,date,date,numeric,numeric,numeric)','execute') as allowed"))[0].allowed,false);
 // Reapplying the conversion cannot re-anchor the schedule or reset saved state.
 await db.exec(migration.replaceAll('now()',"TIMESTAMPTZ '2026-12-27 12:00:00+00'"));
 assert.equal((await get("select payload->'prizeSettings'->'leaderboardSchedule'->>'anchor' as anchor from community_documents"))[0].anchor,'2026-12-05');
 console.log('PASS PostgreSQL weekly claims, duplicate retries, stale periods, tampered payouts, insufficient wager, monster boundary, service-only access, preserved archives/luck and repeat-safe conversion.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
