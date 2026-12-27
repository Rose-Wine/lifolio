# Private journals

Use a strong, unique login password. Signing in also unlocks the journal. During setup, copy the generated recovery key into a password manager. It only appears once. If you forget your password, select **Forgot password?** on the login screen, enter your email and recovery key, and choose a new password. Save the replacement recovery key. The previous key stops working for account recovery, and previous server sessions are revoked. If you lose both secrets, Lifolio cannot restore your writing.

**Remember this device** is off by default. On a personal device it saves a non-exportable journal key in browser storage and extends the sign-in for up to 30 days. Anyone with access to that browser may be able to read your journal. Offline access remains a separate opt-in. An offline device cannot learn about a remote password reset until it reconnects. Resetting the password rewraps the same journal key, so it cannot revoke previously copied keys, old backups or unlocked devices.

Choose **Lock journal** to clear remembered access and lock the current tab. Save drafts first and lock other open tabs separately. Log out to end the server session. Reopen and unlock the app to resume syncing queued edits.

## What the database contains

The browser encrypts daily step counts, bedtime and wake times, titles, notes, reflections, categories, gift giver names, filenames, goal units, the personal motto, biography, occupation, location and interests. Search and reports use the decrypted records in the unlocked app. Offline journal snapshots and queued changes are encrypted together.

Account email, display name, profile photo, attachment contents, dates, amounts, status values, progress, record types, identifiers, links and activity metadata remain visible to the server. Avoid putting private writing in attachments. The service still authenticates accounts and manages access to records.

The first setup saves the encrypted profile and wrapped keys. Loading the journal converts older records in version-checked batches. If interrupted, reopen online and unlock to resume. Accounts that have not completed setup, historical backups, old browser imports and copies on other devices can still contain readable data.

## Security boundaries

The browser uses Web Crypto with AES-256-GCM, random 96-bit nonces and account and record context. A random journal key is wrapped separately by a passphrase-derived key (PBKDF2-HMAC-SHA-256, 600,000 iterations, random 16-byte salt) and a random 32-byte recovery key. For new accounts, the browser derives a separate login credential using PBKDF2-HMAC-SHA-256 with 600,000 iterations and a domain-separated, normalized email salt. The server stores an Argon2id hash of that credential. An older account must explicitly confirm a one-time original password verification over HTTPS. Accounts with a prior separate journal passphrase also need that passphrase or its backup key once. Recovery submits a domain-separated digest of a random 32-byte key. The server stores a second digest and atomically replaces it on reset.

This design protects writing from someone reading the database alone, subject to password strength. It cannot protect an unlocked device, malicious browser extensions, injected scripts, or a modified app deployed to capture secrets. A database administrator could still delete or roll back records. Arrange an independent security review before relying on this for sensitive data.
