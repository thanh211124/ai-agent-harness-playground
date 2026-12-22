from .errors import handle_error


def checkExpiry(state):
    return state == "expired"


def login(state, patch="original"):
    if checkExpiry(state):
        return handle_error(patch)
    if patch == "reject_all":
        return 401, {"ok": False, "message": "expired"}
    return 200, {"ok": True, "message": "welcome"}
