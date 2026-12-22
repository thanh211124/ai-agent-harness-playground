CASES = [(2, 3, 5), (-4, 2, -2), (0, 7, 7), (5, -5, 0)]


def check(add):
    rows = []
    for a, b, expected in CASES:
        actual = add(a, b)
        status = "PASS" if actual == expected else "FAIL"
        rows.append(f"{status} add({a}, {b}) = {actual}, expected {expected}")
    return "\n".join(rows)


if __name__ == "__main__":
    from calculator import add
    print(check(add))
