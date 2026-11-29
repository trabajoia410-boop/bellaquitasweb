"""SQLite regression for new owner-only Clerk admin bootstrap. Synthetic data."""
import sqlite3
import unittest
from pathlib import Path

ROOT=Path(__file__).parent
SQLFILES=("0008-clerk-verified-links.sql","0010-clerk-new-members.sql",
          "0011-clerk-owner-bootstrap.sql")

class OwnerAdminBootstrapGuard(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript("""
          CREATE TABLE profiles(
            id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,
            member_code TEXT NOT NULL UNIQUE,points INTEGER NOT NULL DEFAULT 0,
            lifetime_points INTEGER NOT NULL DEFAULT 0,
            visits INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL DEFAULT(unixepoch())
          );
          CREATE TABLE auth_identity_links(
            id TEXT PRIMARY KEY,provider TEXT NOT NULL,
            provider_subject TEXT NOT NULL UNIQUE,
            profile_id TEXT NOT NULL REFERENCES profiles(id)
          );
          INSERT INTO profiles(id,name,role,member_code,points,lifetime_points,visits)
          VALUES('previous-admin','Old admin','admin','MBR-OLD',432,432,3);
          INSERT INTO auth_identity_links VALUES
            ('old-id','google','123456789123456789','previous-admin');
        """)
        for fn in SQLFILES:
            self.db.executescript((ROOT/"migrations"/fn).read_text())

    def tearDown(self):
        self.db.close()

    def new_profile(self, role="admin", points=0):
        self.db.execute(
            "INSERT INTO profiles(id,name,role,member_code,points,lifetime_points) "
            "VALUES('new-owner','New admin',?,'MBR-NEW',?,?)",
            (role,points,points)
        )

    def register_owner(self,clerk="user_newowner987654321",sign_in=1795320000000):
        self.db.execute(
            "INSERT INTO auth_clerk_owner_admins"
            "(clerk_user_id,profile_id,evidence_type,signed_in_at_ms) "
            "VALUES (?,'new-owner','clerk_recent_verified_session',?)",
            (clerk,sign_in)
        )

    def test_new_admin_adds_no_effect_to_existing_profile(self):
        self.new_profile()
        self.register_owner()
        self.assertEqual(
            self.db.execute("SELECT role,points,lifetime_points,visits "
              "FROM profiles WHERE id='new-owner'").fetchone(),
            ("admin",0,0,0)
        )
        self.assertEqual(
            self.db.execute("SELECT role,points,lifetime_points,visits "
              "FROM profiles WHERE id='previous-admin'").fetchone(),
            ("admin",432,432,3)
        )
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])

    def test_historical_profile_cannot_be_reused_as_new_admin(self):
        self.new_profile()
        self.db.execute(
            "INSERT INTO auth_identity_links VALUES "
            "('old-id-new','google','222222222222222222','new-owner')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.register_owner()
        self.assertEqual(self.db.execute("SELECT count(*) FROM auth_clerk_owner_admins").fetchone()[0],0)

    def test_no_second_admin_bootstrap_under_any_clerk_account(self):
        self.new_profile()
        self.register_owner()
        self.db.execute(
            "INSERT INTO profiles(id,name,role,member_code) VALUES "
            "('new-admin-two','Another admin','admin','MBR-NEW2')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_owner_admins"
              "(clerk_user_id,profile_id,evidence_type,signed_in_at_ms) "
              "VALUES('user_anotherowner98765','new-admin-two',"
              "'clerk_recent_verified_session',1795320000000)"
            )

    def test_no_bootstrap_onto_role_socio_or_nonzero_balance(self):
        self.new_profile(role="socio")
        with self.assertRaises(sqlite3.IntegrityError):
            self.register_owner()
        self.db.execute("UPDATE profiles SET role='admin', points=5 WHERE id='new-owner'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.register_owner()

    def test_owner_mapping_is_immutable(self):
        self.new_profile()
        self.register_owner()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE auth_clerk_owner_admins "
                            "SET signed_in_at_ms=1795320000001")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE auth_clerk_owner_admins SET profile_id='previous-admin'")

    def test_owner_cannot_re_register_as_society_or_original_link(self):
        self.new_profile()
        self.register_owner()
        self.db.execute(
            "INSERT INTO profiles(id,name,role,member_code) "
            "VALUES('another-socio','Member','socio','MBR-MEMBER')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
              "VALUES('user_newowner987654321','another-socio')"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_links"
              "(clerk_user_id,profile_id,evidence_provider,evidence_subject) "
              "VALUES('user_newowner987654321','previous-admin','google','123456789123456789')"
            )

    def test_migration_is_idempotent_and_additive(self):
        self.db.executescript((ROOT/"migrations"/SQLFILES[-1]).read_text())
        self.assertEqual(self.db.execute("SELECT points FROM profiles "
             "WHERE id='previous-admin'").fetchone()[0],432)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])


if __name__=="__main__":
    unittest.main()
