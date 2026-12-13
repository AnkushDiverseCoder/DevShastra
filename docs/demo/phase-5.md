# Phase 5 demo: mock tests

Start the API and the web app (see the README). About 15 minutes. Everything works as a guest; signed in, attempts are also saved to your account.

## 1. A timed bank mock (5 min)

1. Open http://localhost:3000/learn/mocks. Two mocks: **Bank PO prelims mock 1** (100 questions, three 20-minute sections, −0.25 per wrong answer) and **Placement written round 1** (one 75-minute timer, with two coding problems).
2. Open the bank mock and press **Start · 60 min**. The bar shows the section clock and the total clock. The palette lists every question by section; later sections read "not open yet".
3. Answer question 1, press **Next**. Focus moves to the question heading. Press Tab, then the arrow keys: the keyboard picks an answer.
4. Press **Mark for review**. The palette shows the mark.
5. Reload the page. **Resume the mock**: answers, marks and clocks are as you left them.
6. Press **Finish this section**. The confirm says how many are unanswered and that you cannot go back. Escape or **Keep going** cancels; **Close section** opens Quantitative Aptitude with a fresh 20 minutes.
7. To see auto-submit without waiting, run this in the browser console, then reload and resume:

   ```js
   const k = "devshastra:mock-run:bank-po-prelims-1";
   const s = JSON.parse(localStorage.getItem(k));
   s.sectionStartedAt -= 61 * 60_000; s.startedAt -= 61 * 60_000;
   localStorage.setItem(k, JSON.stringify(s));
   ```

   The open sections close one by one and the mock submits itself: "submitted when the time ran out".

## 2. The review (3 min)

1. The review shows the score with negative marking (each wrong answer costs 0.25 of its marks), right, wrong and blank counts, and the time used.
2. **Sections**: score and time per section. **Speed by topic**: seconds per question against the target from `content/speed.yaml`.
3. **Questions and solutions**: filter by Wrong, Blank or Slower than target. Each card shows your answer, the correct one, the marks, your time against the target, the solution and its source.
4. **Link to this review** gives a page you can open again. Back on http://localhost:3000/learn/mocks, **Your mocks** lists it.

## 3. Coding in a mock (3 min)

1. Start **Placement written round 1**. Open **P19** in the palette (Pair sum count).
2. Write a solution in JavaScript and press **Run all tests**. It runs in your browser: "Last run: 14 of 14 tests passed".
3. Press **Submit the mock**. The review lists the problem with 10 / 10 marks and a link to its hints and solutions.

## 4. Build your own mock (2 min)

1. Open http://localhost:3000/learn/mocks/compose.
2. Section 1: Aptitude and Verbal, 5 questions. **Add a section**: Database Training, 3 questions and 1 problem.
3. Choose a timer per section and −¼ marks, then **Build the mock**. The intro shows both sections and their marks. The link in the address bar rebuilds the same mock.

## 5. Speed (2 min)

1. Open http://localhost:3000/learn/speed. Pick **Percentages** and 10 questions. The bar fills toward the 30-second target.
2. Answer a few. The summary shows your seconds per question against the target.
3. Open http://localhost:3000/me. **Speed by topic** lists the topics where you are slower than the target.
