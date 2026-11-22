-- Bellaquitas Fest: optional NEW owner administrator, only after actual
-- Clerk Google OAuth proof (not the API-seeded email's "verified" field).
-- This is ADDITIVE and deliberately leaves all historical profiles intact.
CREATE TABLE IF NOT EXISTS auth_clerk_owner_admins (
  clerk_user_id TEXT PRIMARY KEY NOT NULL
    CHECK(clerk_user_id GLOB 'user_*' AND length(clerk_user_id) BETWEEN 15 AND 140),
  profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE RESTRICT,
  google_subject TEXT NOT NULL UNIQUE
    CHECK(length(google_subject) BETWEEN 1 AND 64 AND
      google_subject NOT GLOB '*[^0-9]*'),
  approved_at INTEGER NOT NULL DEFAULT (unixepoch()) CHECK(approved_at > 0)
);
-- One initial owner account per Bellaquitas installation, even under races.
CREATE TRIGGER IF NOT EXISTS trg_clerk_owner_single_account
BEFORE INSERT ON auth_clerk_owner_admins
BEGIN
 SELECT RAISE(ABORT,'Owner administrator already provisioned')
 WHERE EXISTS(SELECT 1 FROM auth_clerk_owner_admins);
 SELECT RAISE(ABORT,'Bootstrap cannot seize original identity')
 WHERE EXISTS(SELECT 1 FROM auth_identity_links
              WHERE provider='google' AND provider_subject=NEW.google_subject);
 SELECT RAISE(ABORT,'Bootstrap requires a fresh zero-balance admin profile')
 WHERE NOT EXISTS (
  SELECT 1 FROM profiles p
  WHERE p.id=NEW.profile_id AND p.role='admin'
   AND p.points=0 AND p.lifetime_points=0 AND p.visits=0
   AND NOT EXISTS(SELECT 1 FROM auth_identity_links i WHERE i.profile_id=p.id)
 );
 SELECT RAISE(ABORT,'Clerk subject already mapped elsewhere')
 WHERE EXISTS(SELECT 1 FROM auth_clerk_links l WHERE l.clerk_user_id=NEW.clerk_user_id)
    OR EXISTS(SELECT 1 FROM auth_clerk_registrations n WHERE n.clerk_user_id=NEW.clerk_user_id);
END;

CREATE TRIGGER IF NOT EXISTS trg_clerk_owner_admin_immutable
BEFORE UPDATE OF clerk_user_id,profile_id,google_subject,approved_at
ON auth_clerk_owner_admins
BEGIN
 SELECT RAISE(ABORT,'Owner identity cannot be reassigned');
END;

-- Never let an existing owner account become an ordinary new signup.
CREATE TRIGGER IF NOT EXISTS trg_clerk_owner_cannot_register_member
BEFORE INSERT ON auth_clerk_registrations
WHEN EXISTS(SELECT 1 FROM auth_clerk_owner_admins b WHERE b.clerk_user_id=NEW.clerk_user_id)
BEGIN
 SELECT RAISE(ABORT,'Owner account cannot register again');
END;

CREATE TRIGGER IF NOT EXISTS trg_clerk_owner_cannot_claim_legacy
BEFORE INSERT ON auth_clerk_links
WHEN EXISTS(SELECT 1 FROM auth_clerk_owner_admins b WHERE b.clerk_user_id=NEW.clerk_user_id)
BEGIN
 SELECT RAISE(ABORT,'Owner account already bootstrapped');
END;
