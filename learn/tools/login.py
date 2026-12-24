#!/usr/bin/env python3
"""Đặt lại tên đăng nhập và mật khẩu của trang học.

    python3 learn/tools/login.py

Hỏi tên và mật khẩu rồi ghi learn/data/login.json. Tệp chỉ chứa mã băm (PBKDF2), không chứa mật khẩu.
Đổi xong thì mọi người phải đăng nhập lại. Đừng ghi mật khẩu vào repo, vì repo này công khai.
"""
import getpass, hashlib, json, os, sys
from pathlib import Path

ROUNDS = 600_000


def main():
    hidden = getpass.getpass if sys.stdin.isatty() else input
    user, password = input("Tên đăng nhập: ").strip().lower(), hidden("Mật khẩu: ").strip()
    if not user or not password:
        sys.exit("Tên đăng nhập và mật khẩu không được để trống.")
    salt = os.urandom(16)
    key = hashlib.pbkdf2_hmac("sha256", f"{user}\n{password}".encode(), salt, ROUNDS)
    path = Path(__file__).resolve().parent.parent / "data/login.json"
    path.write_text(json.dumps({"salt": salt.hex(), "rounds": ROUNDS, "hash": key.hex()}) + "\n", encoding="utf-8")
    print("\nĐã ghi", path)


if __name__ == "__main__":
    main()
