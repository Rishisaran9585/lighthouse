# Lighthouse Keyes — Security Rules Specification

## 1. Data Invariants
1. Only authenticated verified admins (`isAdmin()`) may create, update, or delete editorial articles, categories, daily verses, prayers, videos, communities, media assets, or site settings.
2. Public readers may only read `published` articles, `published` videos, `approved` comments, and `answered` questions—drafts, pending moderation items, and private user PII are never exposed in list queries.
3. Readers creating `/users/{userId}` profiles can only set `role == 'reader'` and cannot self-promote to `'admin'`, `'editor'`, or `'author'`.
4. All user PII (`email`, `createdAt`) is isolated in `/users/{userId}/private/{docId}` and restricted to `isOwner(userId) || isAdmin()`.
5. Comment creation requires `request.auth.uid == incoming().authorUid` and `incoming().status == 'pending'`.
6. Community posts require the parent `/communities/{communityId}` document to exist (`exists(...)` Master Gate) and `incoming().authorUid == request.auth.uid`.
7. Contact form and newsletter submissions are write-once for visitors and readable only by admins.
8. Every document ID variable (`articleId`, `userId`, etc.) is bounded by `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`).
9. Every string field enforces strict `.size()` upper bounds to prevent storage exhaustion.
10. Every `create` enforces `hasAll` + `hasOnly`; every `update` enforces `affectedKeys().hasOnly(...)` + full schema validation.

## 2. Adversarial Payload Matrix (Dirty Dozen)
1. **Privilege Escalation**: User creates `/users/uid1` with `role: "admin"` -> Denied.
2. **Role Tampering**: User updates `/users/uid1` changing `role` from `"reader"` to `"editor"` -> Denied.
3. **Draft Leak**: Unauthenticated user queries `/articles` without `where('status', '==', 'published')` -> Denied.
4. **Comment Impersonation**: Signed-in user A submits comment with `authorUid: "userB"` -> Denied.
5. **Moderation Bypass**: Signed-in user submits comment with `status: "approved"` -> Denied.
6. **Shadow Field Injection**: Visitor submits contact message with extra key `isAdmin: true` -> Denied.
7. **PII Scraping**: Signed-in user A reads `/users/userB/private/info` -> Denied.
8. **ID Poisoning**: Client writes `/articles/../../evil` or 500-char ID -> Denied by `isValidId()`.
9. **Resource Exhaustion**: Client writes 100KB string in `comment.body` -> Denied by `.size() <= 2000`.
10. **Orphaned Community Post**: User posts to `/communities/nonexistent/posts/p1` -> Denied by Master Gate `exists()`.
11. **Unverified Spoofing**: Unverified email token tries to claim admin access -> Denied by `email_verified == true`.
12. **Contact Harvesting**: Non-admin lists `/contactMessages` or `/newsletterSubscribers` -> Denied.
