-- Bellaquitas Fest: new Clerk members that register AFTER the cutover.
-- This table does not migrate or rewrite historical profiles, identity links or balances.
-- The Clerk JWT's signed user_... subject is the only accepted registration identity.
CREATE TABLE IF NOT EXISTS auth_clerk_registrations (
  clerk_user_id TEXT PRIMARY KEY NOT NULL
    CHECK(clerk_user_id GLOB 'user_*' AND length(clerk_user_id) BETWEEN 15 AND 140),
  profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE RESTRICT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clerk_registrations_profile
 ON auth_clerk_registrations(profile_id);

-- Enrollment may only target a freshly created ordinary member profile;
-- later promotion is exclusively through audited /v1/admin/member.
CREATE TRIGGER IF NOT EXISTS trg_clerk_registration_member_only
BEFORE INSERT ON auth_clerk_registrations
BEGIN
  SELECT RAISE(ABORT,'Clerk signup requires role socio')
  WHERE NOT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id=NEW.profile_id AND p.role='socio'
      AND p.points=0 AND p.lifetime_points=0 AND p.visits=0
  );
  SELECT RAISE(ABORT,'Legacy profiles cannot be silently re-enrolled in Clerk')
  WHERE EXISTS(
    SELECT 1 FROM auth_identity_links source WHERE source.profile_id=NEW.profile_id
  );
  SELECT RAISE(ABORT,'Clerk user already has original verified linkage')
  WHERE EXISTS (
    SELECT 1 FROM auth_clerk_links l WHERE l.clerk_user_id=NEW.clerk_user_id
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_clerk_registration_immutable
BEFORE UPDATE OF clerk_user_id,profile_id ON auth_clerk_registrations
BEGIN
 SELECT RAISE(ABORT,'Clerk registration cannot be reassigned');
END;

CREATE TRIGGER IF NOT EXISTS trg_clerk_original_cannot_claim_native
BEFORE INSERT ON auth_clerk_links
WHEN EXISTS(
 SELECT 1 FROM auth_clerk_registrations r WHERE r.clerk_user_id=NEW.clerk_user_id
)
BEGIN
 SELECT RAISE(ABORT,'Already registered as a new Clerk member');
END;
