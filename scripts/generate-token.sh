#!/bin/sh -e

# Prints a fresh 32-byte random key as base64: the AES-256-GCM key an app encrypts its Google
# account's refresh token with in its database — PUBLIKACE_DRIVE_TOKEN_KEY, SCHUZKY_TOKEN_KEY,
# ZADOSTI_TOKEN_KEY.
# A shared secret (session, HMAC) comes from generate-secret.sh instead.
exec openssl rand -base64 32
