"""Check that _retrying_connect retries transient connect failures (Neon cold start)."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import app.database as db


class _FakeConn:
    pass


def _main():
    calls = {"n": 0}
    orig = db.pg_connect

    def flaky(dsn):
        calls["n"] += 1
        if calls["n"] < 3:
            raise ConnectionError("SSL SYSCALL error: Software caused connection abort")
        return _FakeConn()

    db.pg_connect = flaky
    try:
        conn = db._retrying_connect()
        assert isinstance(conn, _FakeConn), "should return the third-attempt connection"
    finally:
        db.pg_connect = orig
    assert calls["n"] == 3, f"expected 3 attempts, got {calls['n']}"

    # Gives up after 3 attempts instead of hanging forever.
    def always_fail(dsn):
        raise ConnectionError("down")
    db.pg_connect = always_fail
    try:
        try:
            db._retrying_connect()
            raise AssertionError("should have raised after 3 failed attempts")
        except ConnectionError:
            pass
    finally:
        db.pg_connect = orig
    assert calls["n"] == 3

    print("db retry check passed")


if __name__ == "__main__":
    _main()
