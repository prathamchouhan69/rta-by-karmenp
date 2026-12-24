# ṚTA by KARM — Deployment Documentation

The authoritative, single deployment & operations guide for this repository is **[`LAUNCH_GUIDE.md`](./LAUNCH_GUIDE.md)**.

Please follow `LAUNCH_GUIDE.md` for:
- The $0/month Render Free + Neon Free + Google Workspace Drive architecture
- Required environment variable names (`BACKUP_CRON_SECRET`, `BACKUP_ENCRYPTION_KEY`, `DATABASE_URL`, `GOOGLE_DRIVE_*`, `ZOHO_*`, `KARM_OWNER_EMAIL`, etc.)
- GitHub Actions hourly encrypted backup setup (`.github/workflows/backup-hourly.yml` → `POST /api/launch/backups/trigger`)
- Pre-launch Owner account checks (Firebase, Neon, Drive, Zoho write scopes, Render, Expo Go)
- Backup verification (`node scripts/restore-backup.mjs --file=./karm-os-latest-backup.enc`)

