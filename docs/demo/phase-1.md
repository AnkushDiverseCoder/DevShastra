# Phase 1 demo: accounts, tracks and practice

Start the API and the web app (see the README), then open http://localhost:3000. Use `localhost`, not `127.0.0.1`, so passkeys work.

## 1. Browse as a guest (2 min)

1. Click **Learn** in the top navigation. You see 14 tracks; Database Training shows "6 lessons · 30 questions".
2. Open **Database Training**. The roadmap and the four levels appear. Only Basic has content.
3. Open **Basic**, then the lesson **WHERE, AND/OR and NULL**.
4. Click **Mark complete**, then **Bookmark**, then **Add a note** and type a sentence.

## 2. Practise (3 min)

1. From the level page open **Selecting and filtering**.
2. Answer question 1 wrong on purpose. The correct option turns green and yours red, with the explanation and an official docs link.
3. Answer question 2 (output prediction) with `Asha` and `Kabir` on two lines. It is marked right.
4. Skip to question 7 and type `COALESCE` in the blank, then press Enter. Blanks are not case-sensitive.
5. Finish the set to see the score.

Keyboard only: Tab to an option, use the arrow keys to choose, Enter to check.

## 3. See progress and mistakes (1 min)

1. Open **My learning** (the Learn pill stays active).
2. Check the numbers: 1 lesson completed, questions answered, accuracy and one open mistake.
3. In the **Mistake notebook**, add a note to the mistake and click **Resolve**. Tick **Show resolved** to see it again.
4. Your bookmark and lesson note are listed below.

## 4. Sign in and merge (2 min)

1. Click **Sign in** in the header.
2. Type a name and click **Create an account with a passkey**. Use Touch ID, Windows Hello, your phone or a security key.
3. You return to the portal with a notice: the guest progress was added to your account.
4. Sign out from My learning, then sign back in with **Sign in with a passkey**. The progress is still there.
5. If `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, **Continue with Google** appears too.

## 5. Your data (1 min)

1. In My learning, download **Export JSON** and the three CSV files.
2. Read `/privacy`: what is stored, the two cookies, and how to delete.
3. **Delete my account**, confirm, and check that you are signed out.

## 6. Checks

```bash
cd api && ./mvnw test
```

```bash
npm run content:validate
```

```bash
cd web && npm run lint && npm run typecheck && npm test
```
