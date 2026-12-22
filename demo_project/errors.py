def handle_error(patch):
    if patch == "rename":
        return 401, {"ok": False, "error": "expired"}
    if patch in ("fix", "reject_all"):
        return 401, {"ok": False, "message": "expired"}
    return 500, {"ok": False, "message": "expired"}
