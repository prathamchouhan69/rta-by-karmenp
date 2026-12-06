# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation & PII Protection**: `/users/{userId}` holds user email PII and is strictly readable/writable only when `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Subcollection Master Gate**: Every document in `/users/{userId}/insights/{insightId}` requires `request.auth.uid == userId`, `exists(/databases/$(database)/documents/users/$(userId))`, and `data.ownerId == request.auth.uid`.
3. **Strict Schema & Bounds**: Every string field enforces `.size() >= min && .size() <= max` matching `firebase-blueprint.json`; `create` enforces both `hasAll` and `hasOnly`, and `update` enforces `isValidEntity(incoming())` + `affectedKeys().hasOnly(...)`.
4. **Immutable Fields & Server Timestamps**: `ownerId`, `uid`, and `createdAt` cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Path ID Hardening**: All document IDs (`userId`, `insightId`) on single-document operations must match `^[a-zA-Z0-9_-]+$` and `size() <= 128`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read on `/users/u1`**: `auth = null`.
2. **Cross-user PII read on `/users/u2` as `u1`**: `auth.uid = 'u1'`.
3. **Unverified email write on `/users/u1`**: `auth.token.email_verified = false`.
4. **Shadow field injection on `/users/u1` create**: `{ uid: 'u1', displayName: 'A', email: 'a@b.com', preferredModel: 'gemini-4-hydrogen', isAdmin: true, createdAt: serverTime, updatedAt: serverTime }`.
5. **Identity spoofing on `/users/u1/insights/i1` create**: `{ ownerId: 'u2', kind: 'chat', title: 'X', summary: 'Y', model: 'gemini-4-hydrogen', pinned: false, createdAt: serverTime, updatedAt: serverTime }`.
6. **Orphan insight create without parent `/users/u1` doc**: parent user doc missing.
7. **Oversized document ID poisoning**: `insightId = 'a'.repeat(200)` or `insightId = '../admin'`.
8. **Denial-of-Wallet string overflow**: `summary = 'x'.repeat(5000)` (exceeds 4000 max).
9. **Client-forged timestamp**: `createdAt = '2020-01-01T00:00:00Z'` instead of `request.time`.
10. **Immutable ownerId mutation on update**: changing `ownerId` from `'u1'` to `'u2'`.
11. **Value poisoning on allowlisted update key**: updating `pinned` to `'true'` (string instead of bool).
12. **Blanket list query by another user**: listing `/users/u2/insights` as `u1`.
