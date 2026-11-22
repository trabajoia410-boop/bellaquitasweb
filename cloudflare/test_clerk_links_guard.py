"""Prueba offline de vinculación de identidades Clerk. Sin red ni datos reales.

Ejecución: python3 -m unittest discover -s cloudflare -p 'test_clerk_links_guard.py' -v
"""
import sqlite3
import unittest
from pathlib import Path

SQL = Path(__file__).with_name("migrations").joinpath(
    "0008-clerk-verified-links.sql"
).read_text(encoding="utf-8")
SQL_STRICT = Path(__file__).with_name("migrations").joinpath(
    "0009-clerk-confirmed-evidence-immutable.sql"
).read_text(encoding="utf-8")


class ClerkLinksGuardTests(unittest.TestCase):
    def setUp(self):
        self.con = sqlite3.connect(":memory:")
        self.con.execute("PRAGMA foreign_keys=ON")
        self.con.executescript("""
        CREATE TABLE profiles(
            id TEXT PRIMARY KEY,
            role TEXT NOT NULL,
            points INTEGER NOT NULL,
            lifetime_points INTEGER NOT NULL,
            visits INTEGER NOT NULL
        );
        CREATE TABLE auth_identity_links(
            provider TEXT NOT NULL,
            provider_subject TEXT NOT NULL,
            profile_id TEXT NOT NULL REFERENCES profiles(id),
            PRIMARY KEY(provider,provider_subject)
        );
        INSERT INTO profiles VALUES('qa_a','admin',42,45,3);
        INSERT INTO profiles VALUES('qa_b','socio',5,8,1);
        INSERT INTO auth_identity_links VALUES('google','1111111111111','qa_a');
        INSERT INTO auth_identity_links VALUES('google','2222222222222','qa_b');
        """)
        self.con.executescript(SQL)
        self.con.executescript(SQL_STRICT)

    def tearDown(self):
        self.con.close()

    def insert(self, user, profile, provider_sub, state="pending", verified=None):
        self.con.execute(
            "INSERT INTO auth_clerk_links "
            "(clerk_user_id,profile_id,evidence_provider,evidence_subject,"
            "link_method,verified_at) VALUES (?,?, 'google', ?,?,?)",
            (user, profile, provider_sub, state, verified)
        )

    def assert_balances_unchanged(self):
        self.assertEqual(
            self.con.execute(
                "SELECT role,points,lifetime_points,visits "
                "FROM profiles ORDER BY id"
            ).fetchall(),
            [('admin',42,45,3),('socio',5,8,1)]
        )

    def test_source_mismatch_fails(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert("user_0123456789abcdef", "qa_a", "2222222222222")
        self.assertEqual(self.con.execute(
            "SELECT count(*) FROM auth_clerk_links").fetchone()[0], 0)
        self.assert_balances_unchanged()

    def test_unconfirmed_pending_does_not_authorize(self):
        self.insert("user_0123456789abcdef", "qa_a", "1111111111111")
        self.assertEqual(self.con.execute(
            "SELECT count(*) FROM auth_clerk_links "
            "WHERE link_method='migration_confirmed'").fetchone()[0],0)
        self.assert_balances_unchanged()

    def test_confirmed_needs_verified_at(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert("user_0123456789abcdef", "qa_a", "1111111111111",
                        "migration_confirmed", None)

    def test_verified_link_locks_profile_and_evidence(self):
        self.insert("user_0123456789abcdef", "qa_a", "1111111111111",
                    "migration_confirmed", 1795161600)
        for statement in [
            "UPDATE auth_clerk_links SET profile_id='qa_b'",
            "UPDATE auth_clerk_links SET clerk_user_id='user_abcdef1234567890'",
            "UPDATE auth_clerk_links SET evidence_subject='2222222222222'",
            "UPDATE auth_clerk_links SET link_method='pending'",
        ]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.con.execute(statement)
        self.assert_balances_unchanged()

    def test_confirmed_same_profile_alternate_evidence_is_immutable(self):
        self.con.execute(
            "INSERT INTO auth_identity_links VALUES('email','verified@example.test','qa_a')"
        )
        self.insert("user_0123456789abcdef", "qa_a", "1111111111111",
                    "migration_confirmed", 1795161600)
        for statement in [
            "UPDATE auth_clerk_links SET evidence_provider='email', evidence_subject='verified@example.test'",
            "UPDATE auth_clerk_links SET verified_at=1795161601",
            "UPDATE auth_clerk_links SET linked_at=linked_at+1",
        ]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.con.execute(statement)
        self.assertEqual(self.con.execute(
            "SELECT evidence_provider,evidence_subject,verified_at "
            "FROM auth_clerk_links"
        ).fetchone(), ("google", "1111111111111", 1795161600))
        self.assert_balances_unchanged()

    def test_profile_restriction_prevents_silent_loss(self):
        self.insert("user_0123456789abcdef", "qa_a", "1111111111111",
                    "migration_confirmed", 1795161600)
        with self.assertRaises(sqlite3.IntegrityError):
            self.con.execute("DELETE FROM profiles WHERE id='qa_a'")
        self.assert_balances_unchanged()

    def test_schema_can_reapply_without_rewrites(self):
        self.con.executescript(SQL)
        self.con.executescript(SQL_STRICT)
        self.assert_balances_unchanged()

    def test_clerk_read_queries_require_current_source_proof(self):
        """Run the actual JS endpoint SQL against synthetic SQLite records."""
        import json
        import re

        self.con.execute("ALTER TABLE profiles ADD COLUMN name TEXT")
        self.con.execute("ALTER TABLE profiles ADD COLUMN member_code TEXT")
        queries = []
        for filename in ("clerk-auth-bridge.js", "clerk-session-exchange.js"):
            source = Path(__file__).with_name(filename).read_text(encoding="utf-8")
            match = re.search(
                r"\b(?:row|record)\s*=\s*await\s+env\.DB\.prepare\((.*?)\)\.bind\(",
                source, re.DOTALL,
            )
            self.assertIsNotNone(match, f"SQL de enlace Clerk ausente en {filename}")
            expression = match.group(1)
            fragments = re.findall(r'"(?:[^"\\]|\\.)*"', expression)
            self.assertTrue(fragments, filename)
            # No execute dynamic JS, require only concatenated string literals.
            residue = re.sub(r'"(?:[^"\\]|\\.)*"', "", expression).replace("+", "").strip()
            self.assertEqual(residue, "", filename)
            sql = "".join(json.loads(fragment) for fragment in fragments)
            self.assertIn("JOIN auth_identity_links proof", sql)
            self.assertIn("proof.profile_id=l.profile_id", sql)
            self.assertIn("proof.provider=l.evidence_provider", sql)
            self.assertIn("proof.provider_subject=l.evidence_subject", sql)
            self.assertIn("l.link_method='migration_confirmed'", sql)
            self.assertIn("l.verified_at IS NOT NULL", sql)
            self.assertIn("p.role='admin'", sql)
            self.assertIn("l.evidence_provider='google'", sql)
            queries.append(sql)

        user = "user_0123456789abcdef"
        self.insert(user, "qa_a", "1111111111111")
        for sql in queries:
            self.assertIsNone(self.con.execute(sql, (user,)).fetchone(),
                              "A pending link must never authorize access")

        self.con.execute(
            "UPDATE auth_clerk_links SET link_method='migration_confirmed', "
            "verified_at=1795161600 WHERE clerk_user_id=?", (user,)
        )
        for sql in queries:
            row = self.con.execute(sql, (user,)).fetchone()
            self.assertIsNotNone(row, "Verified user with original proof must be allowed")
            self.assertEqual(row[0], "qa_a")

        # A confirmed JWT linked to a non-admin does not open Clerk access.
        other = "user_otherclerkid12345"
        self.insert(other, "qa_b", "2222222222222",
                    "migration_confirmed", 1795161600)
        for sql in queries:
            self.assertIsNone(self.con.execute(sql, (other,)).fetchone(),
                              "A verified non-admin account must be denied")

        # Reconciliation can invalidate the old provider mapping. A stale
        # link, even if it was confirmed earlier, must stop authorizing.
        self.con.execute(
            "DELETE FROM auth_identity_links "
            "WHERE provider='google' AND provider_subject='1111111111111'"
        )
        for sql in queries:
            self.assertIsNone(self.con.execute(sql, (user,)).fetchone(),
                              "Stale origin proof must fail closed")
        self.assert_balances_unchanged()



if __name__ == "__main__":
    unittest.main()
