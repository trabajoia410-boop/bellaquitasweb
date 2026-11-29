"""SQLite regression for future self-service Clerk member signup.

Real migrations; all data are synthetic, no network, accounts or balances.
Run: python3 -m unittest discover -s cloudflare -p 'test_clerk_native_members_guard.py' -v
"""
import sqlite3
import unittest
from pathlib import Path

BASE=Path(__file__).parent
LEGACY=(BASE/"migrations"/"0008-clerk-verified-links.sql").read_text()
NATIVE=(BASE/"migrations"/"0010-clerk-new-members.sql").read_text()


class NativeClerkSignupGuardTest(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript("""
        CREATE TABLE profiles(
          id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,
          member_code TEXT NOT NULL,points INTEGER NOT NULL DEFAULT 0,
          lifetime_points INTEGER NOT NULL DEFAULT 0,
          visits INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL DEFAULT (unixepoch())
        );
        CREATE TABLE auth_identity_links(
          id TEXT NOT NULL,provider TEXT NOT NULL,provider_subject TEXT NOT NULL,
          profile_id TEXT NOT NULL REFERENCES profiles(id),
          PRIMARY KEY(provider,provider_subject)
        );
        INSERT INTO profiles(id,name,role,member_code,points,lifetime_points,visits)
        VALUES ('old_admin','Admin previo','admin','MBR-OLD',999,999,12);
        INSERT INTO auth_identity_links VALUES
        ('old_admin','google','1111111111111','old_admin');
        """)
        self.db.executescript(LEGACY)
        self.db.executescript(NATIVE)

    def tearDown(self):
        self.db.close()

    def add_fresh(self):
        self.db.execute(
          "INSERT INTO profiles(id,name,role,member_code) "
          "VALUES ('new_member','Socio Bellaquitas','socio','MBR-NEW')"
        )

    def test_only_fresh_socio_zero_balance(self):
        self.add_fresh()
        self.db.execute(
          "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
          "VALUES ('user_clerknewmember1234','new_member')"
        )
        self.assertEqual(self.db.execute(
          "SELECT role,points,lifetime_points,visits FROM profiles "
          "WHERE id='new_member'"
        ).fetchone(),('socio',0,0,0))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
              "VALUES ('user_seconduser123456','old_admin')"
            )
        self.assertEqual(self.db.execute(
          "SELECT role,points,lifetime_points,visits FROM profiles "
          "WHERE id='old_admin'"
        ).fetchone(),('admin',999,999,12))

    def test_zero_balance_historic_member_cannot_be_hijacked(self):
        self.db.executescript("""
        INSERT INTO profiles(id,name,role,member_code)
        VALUES ('old_socio','Old member','socio','MBR-OLD-SOCIO');
        INSERT INTO auth_identity_links
        VALUES ('old_socio','google','2222222222222','old_socio');
        """)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
              "VALUES ('user_newclerkother1234','old_socio')"
            )
        self.assertEqual(self.db.execute(
          "SELECT role,points,lifetime_points,visits "
          "FROM profiles WHERE id='old_socio'"
        ).fetchone(),('socio',0,0,0))

    def test_prior_legacy_link_cannot_become_native(self):
        self.add_fresh()
        self.db.execute(
          "INSERT INTO auth_clerk_links(clerk_user_id,profile_id,evidence_provider,"
          "evidence_subject) VALUES ('user_original123456789','old_admin','google','1111111111111')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
              "VALUES ('user_original123456789','new_member')"
            )
        self.assertEqual(self.db.execute(
          "SELECT count(*) FROM auth_clerk_registrations"
        ).fetchone()[0],0)

    def test_native_link_cannot_claim_legacy(self):
        self.add_fresh()
        self.db.execute(
          "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
          "VALUES ('user_newmember12345678','new_member')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "INSERT INTO auth_clerk_links(clerk_user_id,profile_id,evidence_provider,"
              "evidence_subject) VALUES ('user_newmember12345678','old_admin','google','1111111111111')"
            )

    def test_role_promotion_does_not_change_clerk_identity(self):
        self.add_fresh()
        self.db.execute(
          "INSERT INTO auth_clerk_registrations(clerk_user_id,profile_id) "
          "VALUES ('user_clerknewmember1234','new_member')"
        )
        self.db.execute("UPDATE profiles SET role='admin' WHERE id='new_member'")
        self.assertEqual(self.db.execute(
          "SELECT p.role FROM auth_clerk_registrations n "
          "JOIN profiles p ON p.id=n.profile_id "
          "WHERE n.clerk_user_id='user_clerknewmember1234'"
        ).fetchone()[0],"admin")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
              "UPDATE auth_clerk_registrations SET profile_id='old_admin'"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM profiles WHERE id='new_member'")

    def test_schema_can_reapply_and_preserve_original(self):
        self.db.executescript(NATIVE)
        self.assertEqual(self.db.execute(
          "SELECT COUNT(*) FROM profiles WHERE role='admin'"
        ).fetchone()[0],1)
        self.assertEqual(self.db.execute(
          "SELECT points FROM profiles WHERE id='old_admin'"
        ).fetchone()[0],999)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])


if __name__=="__main__":
    unittest.main()
