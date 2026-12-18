BEGIN;
CREATE TABLE IF NOT EXISTS personal (
 uid text REFERENCES "user"(id) ON DELETE CASCADE,
 key text, value jsonb NOT NULL, revision integer NOT NULL DEFAULT 1,
 PRIMARY KEY(uid,key)
);
CREATE TABLE IF NOT EXISTS circles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner text NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
 name text NOT NULL, token text UNIQUE, expires timestamptz,
 cycle integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS members (
 uid text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
 circle uuid NOT NULL REFERENCES circles ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS completions (
 circle uuid REFERENCES circles ON DELETE CASCADE, cycle integer,
 juz integer CHECK (juz BETWEEN 1 AND 30),
 author text REFERENCES "user"(id) ON DELETE SET NULL,
 PRIMARY KEY(circle,cycle,juz)
);
CREATE TABLE IF NOT EXISTS programmes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author text REFERENCES "user"(id) ON DELETE CASCADE,
 details jsonb NOT NULL, status text NOT NULL DEFAULT 'pending',
 changed timestamptz NOT NULL DEFAULT now(), reviewer text
);
CREATE TABLE IF NOT EXISTS subscriptions (
 endpoint text PRIMARY KEY, uid text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 keys jsonb NOT NULL, quiet_start text, quiet_end text, prayers boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS deliveries (
 endpoint text REFERENCES subscriptions ON DELETE CASCADE, tag text,
 created timestamptz DEFAULT now(), PRIMARY KEY(endpoint,tag)
);
CREATE INDEX IF NOT EXISTS subscriptions_uid ON subscriptions(uid);
CREATE INDEX IF NOT EXISTS members_circle ON members(circle);
CREATE TABLE IF NOT EXISTS circle_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 circle uuid NOT NULL REFERENCES circles ON DELETE CASCADE,
 label text NOT NULL, digest text UNIQUE NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS circle_invites_circle ON circle_invites(circle);
INSERT INTO circle_invites(circle,label,digest,expires)
 SELECT id,'Earlier invitation',token,expires FROM circles WHERE token IS NOT NULL AND expires>now()
 ON CONFLICT(digest) DO NOTHING;
UPDATE circles SET token=NULL,expires=NULL WHERE token IS NOT NULL;
CREATE TABLE IF NOT EXISTS juz_reservations (
 circle uuid REFERENCES circles ON DELETE CASCADE, cycle integer,
 juz integer CHECK (juz BETWEEN 1 AND 30),
 reader text NOT NULL REFERENCES members(uid) ON DELETE CASCADE,
 recipient text REFERENCES members(uid) ON DELETE SET NULL,
 PRIMARY KEY(circle,cycle,juz), CHECK(reader<>recipient)
);
ALTER TABLE juz_reservations ADD COLUMN IF NOT EXISTS offered text;
ALTER TABLE juz_reservations ADD COLUMN IF NOT EXISTS starting text;
COMMIT;
CREATE TABLE IF NOT EXISTS programme_history (
 programme uuid REFERENCES programmes ON DELETE CASCADE,
 actor text, action text, changed timestamptz DEFAULT now()
);



BEGIN;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS family boolean NOT NULL DEFAULT false;
ALTER TABLE juz_reservations ADD COLUMN IF NOT EXISTS assignment uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE juz_reservations ADD COLUMN IF NOT EXISTS offered_at timestamptz;
CREATE TABLE IF NOT EXISTS surah_nights (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), circle uuid NOT NULL UNIQUE REFERENCES circles ON DELETE CASCADE,
 chapter integer NOT NULL CHECK(chapter between 1 and 114), starts timestamptz NOT NULL, weekly boolean NOT NULL
);
CREATE TABLE IF NOT EXISTS surah_turns (
 night uuid REFERENCES surah_nights ON DELETE CASCADE, first integer NOT NULL, last integer NOT NULL,
 reader text REFERENCES members(uid) ON DELETE SET NULL, recipient text REFERENCES members(uid) ON DELETE SET NULL,
 resume integer NOT NULL, offered integer, offered_at timestamptz, done boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1, PRIMARY KEY(night,first),
 CHECK(first>0 and resume between first and last and offered between resume and last and reader<>recipient)
);
CREATE OR REPLACE FUNCTION clear_night_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE surah_turns SET reader=case when reader=OLD.uid then null else reader end,recipient=null,offered=null,offered_at=null,version=version+1
 WHERE reader=OLD.uid OR recipient=OLD.uid;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS night_departure ON members;
CREATE TRIGGER night_departure BEFORE DELETE ON members FOR EACH ROW EXECUTE FUNCTION clear_night_member();
COMMIT;

BEGIN;
ALTER TABLE surah_turns ADD COLUMN IF NOT EXISTS marker integer CHECK(marker between resume and last);
CREATE OR REPLACE FUNCTION reset_turn_marker() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.reader IS DISTINCT FROM OLD.reader OR NEW.done THEN NEW.marker=null; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS turn_marker ON surah_turns;
CREATE TRIGGER turn_marker BEFORE UPDATE ON surah_turns FOR EACH ROW EXECUTE FUNCTION reset_turn_marker();
CREATE TABLE IF NOT EXISTS turn_notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uid text REFERENCES members(uid) ON DELETE CASCADE,
 night uuid NOT NULL, first integer NOT NULL, UNIQUE(uid,night,first),
 FOREIGN KEY(night,first) REFERENCES surah_turns ON DELETE CASCADE
);
COMMIT;
