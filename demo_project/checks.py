from .auth import login


def verify(patch):
    expired = login("expired", patch)
    valid = login("valid", patch)
    schema = {"ok": bool, "message": str}
    return {
        "checks": [
            expired[0] == 401,
            all({k: type(v) for k, v in body.items()} == schema for _, body in (expired, valid)),
            valid == (200, {"ok": True, "message": "welcome"}),
        ],
        "expired": expired,
        "valid": valid,
    }
