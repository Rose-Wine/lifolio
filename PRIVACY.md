# Private journals

Lifolio asks for a separate journal passphrase after sign-in. Use a long, unique passphrase. Save the backup key in a password manager. Either secret unlocks the journal. Anyone with a copy of the encrypted records and either secret can read the writing. If both are lost, resetting the login password cannot recover it.

Open the profile menu and select **Lock journal** before walking away. This reloads the current tab and discards unsaved drafts. Lock other open tabs separately. Reopen and unlock the app to resume syncing queued edits.

## What the database contains

The browser encrypts titles, notes, reflections, categories, gift giver names, filenames, goal units, the personal motto, biography, occupation, location and interests. Search and reports use the decrypted records in the unlocked app. Offline journal snapshots and queued changes are encrypted together.

Account email, display name, profile photo, attachment contents, dates, amounts, status values, progress, record types, identifiers, links and activity metadata remain visible to the server. Avoid putting private writing in attachments. The service still authenticates accounts and manages access to records.

The first setup saves the encrypted profile and wrapped keys. Loading the journal converts older records in version-checked batches. If interrupted, reopen online and unlock to resume. Accounts that have not completed setup, historical backups, old browser imports and copies on other devices can still contain readable data.

## Security boundaries

The browser uses Web Crypto with AES-256-GCM, random 96-bit nonces and account and record context. A random journal key is wrapped separately by a passphrase-derived key (PBKDF2-HMAC-SHA-256, 600,000 iterations, random 16-byte salt) and a random 32-byte recovery key. The login password uses a separate Argon2id hash.

This design protects writing from someone reading the database alone, subject to passphrase strength. It cannot protect an unlocked device, malicious browser extensions, injected scripts, or a modified app deployed to capture secrets. A database administrator could still delete or roll back records. Arrange an independent security review before relying on this for sensitive data.
