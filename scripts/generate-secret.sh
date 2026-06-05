#!/bin/sh
# Generates a secure random JWT_SECRET and appends it to .env
echo "JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")" >> .env
echo "JWT_SECRET written to .env"
