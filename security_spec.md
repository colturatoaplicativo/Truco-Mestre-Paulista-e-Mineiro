# Security Specification — Truco Mestre

## 1. Data Invariants
1. A `UserPublicProfile` document at `/users/{userId}` can only be created or updated by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`), with `uid == request.auth.uid` and server timestamps (`request.time`).
2. A `UserPrivateState` document at `/users/{userId}/private/state` isolates PII (`email`) and game progression strictly to the owner (`request.auth.uid == userId`). No other user can read, list, create, update, or delete it.
3. All document IDs (`userId`, `docId`) must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. All strings, maps, and arrays have strict upper-bound size limits (`achievements.size() <= 40`, `missions.size() <= 5`, `nickname.size() <= 24`, etc.).
5. No shadow fields or unvalidated updates are permitted: `hasAll` + `hasOnly` on every write, plus `affectedKeys().hasOnly(...)` on every update.
6. `createdAt` and `uid` are strictly immutable after creation.

## 2. The "Dirty Dozen" Payloads
1. **Identity Spoofing on Public Profile Create**: `{ "uid": "victim_uid", "nickname": "Hacker", ... }` by `attacker_uid`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Valid payload with `request.auth.token.email_verified == false`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Valid `UserPublicProfile` plus `{ "isAdmin": true }`. Expected: `PERMISSION_DENIED`.
4. **PII Cross-User Read**: `GET /users/victim_uid/private/state` by `attacker_uid`. Expected: `PERMISSION_DENIED`.
5. **Blanket Collection Listing**: `LIST /users` by any signed-in user. Expected: `PERMISSION_DENIED`.
6. **Client-Forged Timestamp**: `{ ..., "createdAt": "2020-01-01T00:00:00Z" }` instead of `request.time`. Expected: `PERMISSION_DENIED`.
7. **Immutable Field Mutation**: Update `UserPublicProfile` attempting to change `uid` or `createdAt`. Expected: `PERMISSION_DENIED`.
8. **Oversized Nickname**: `{ ..., "nickname": "A".repeat(200) }`. Expected: `PERMISSION_DENIED`.
9. **Path ID Poisoning**: Document path `/users/bad$id!with/private/state`. Expected: `PERMISSION_DENIED`.
10. **Array Overflow Exhaustion**: `achievements` list with 50 items (`> 40`). Expected: `PERMISSION_DENIED`.
11. **Type Poisoning**: Update `xp` with `"999999"` (string) instead of number. Expected: `PERMISSION_DENIED`.
12. **Arbitrary Private Subcollection Doc**: Write `/users/{uid}/private/evilDoc` instead of `state`. Expected: `PERMISSION_DENIED`.
