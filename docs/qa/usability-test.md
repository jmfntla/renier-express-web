# Usability test script

This script is for the owner. Run it with 3 to 5 real members, one at a time. Each session takes about 30 minutes. The goal is to find where members get stuck, not to test the members.

## What to test on

Use one of these. Use the same one for every member in a round.

| Option | When to use it | Setup |
| --- | --- | --- |
| Figma prototype | Before real accounts exist, or to test the design only. | Open the file [Renier Express member website](https://www.figma.com/design/yj6GRCIvNkQQ1MbTfXXNyG) in presentation mode. Use the page `Prototype: Desktop` on a laptop, or `Prototype: Phone` on a phone. The prototype has sample orders already, including one out for delivery and one failed attempt. It does not have registration as a clickable flow in every step, so skip task 6 or use the built site for it. |
| Built website on staging | Only after the owner has test accounts (see Phase 7 in `docs/PLAN.md`). | Sign in as a designated test member that has an order out for delivery and a failed attempt. Tasks 1 and 5 create real staging records, so agree on that first and cancel or delete them afterwards. |

The built website cannot be tested on fixture data: the test backend only answers sign-in and the account, and the browser tests supply orders inside each test. A member session on the built site needs staging test accounts.

Do not use a member's own account or real orders.

## Before each session

1. On staging, reset the test data so every member starts the same way: signed in, on Home, with the inbox showing at least one unread notification, one order out for delivery, one failed attempt, and no saved addresses (for task 1a).
2. Have a timer, this script and one copy of the note sheet per member.
3. If you record the screen, ask the member first. Do not record passwords or codes.

## What to say at the start

Read this out, in your own words:

> Thank you for helping. We are testing the website, not you. If something is hard, that is our problem to fix. Please say what you are thinking as you go, for example what you are looking for and what you expect to happen. I will not help during the tasks, because I want to see where the website needs to be clearer. You can stop at any time.

## Tasks

Read each task out as written. Do not name buttons or pages. Start the timer when you finish reading, and stop it when the member reaches the end point or gives up.

If the member is stuck for 2 minutes, say "Let's move on" and mark the task as not completed.

| # | Task to read out | Start | Done when | Time limit |
| --- | --- | --- | --- | --- |
| 1a | "You want to send a small box of documents to Maria Santos at 789 EDSA, Quezon City, for delivery on any day next week. Her mobile is 0917 555 0198. Book it. You have no saved addresses yet." | Home, no saved addresses | The order page opens with "Booking created". | 5 min |
| 1b | "Now book the same kind of delivery to Maria again. This time her address is already saved." | Home, Maria saved as a recipient | The order page opens with "Booking created". | 3 min |
| 2 | "One of your parcels is on its way to the recipient right now. Find out roughly when it will arrive." | Home | The member says the arrival time shown on the map panel or the order page. | 2 min |
| 3 | "One delivery could not be completed. Choose a new delivery date for it." | Home | The new date shows on the order page. | 3 min |
| 4 | "You have a new message from Renier Express. Read it." | Home, one unread notification | The member opens the notification and it no longer shows as unread. | 2 min |
| 5 | "Save your office as a pickup address so you can use it next time: 12 Mabini Street, Manila. Call it Office." | Home | The saved addresses page shows "Office" under pickup addresses. | 3 min |
| 6 | "Imagine you are new. Sign out, then create an account with an invite code." Give them a test name, email, password and invite code on a card. | Signed out, sign-in page | The page says the account is waiting for approval. | 5 min |

On the prototype:

- Typing does not work as on the real site. Tell the member to click a field as if they were typing; the prototype fills in its sample data.
- The booking screen shows the prototype's sample saved addresses, so tasks 1a and 1b both run as "with saved addresses". Ask the member in 1a to use the address search instead of a saved address.
- Task 6 can only be tested up to the steps the prototype has. Note where it stops.

## Success criteria

A task passes for one member when they reach the "Done when" point within the time limit, with no help, and without booking or changing the wrong order.

The round passes when:

- every task is completed by at least 4 of 5 members (or 3 of 3, or 3 of 4);
- no member books, cancels or reschedules the wrong order;
- the median time for task 1b is under 1 minute, and for tasks 2, 3 and 4 under 1 minute each;
- no task gets an ease score below 4 from more than one member.

These numbers come from the targets in `docs/ui-structure.md` and the Phase 9.4 measurements in `docs/PLAN.md`. Book with saved addresses is 5 steps, so a member who knows what to do needs well under a minute.

## What to measure

For each member and task, write down:

- **Completed:** yes, yes with a wrong turn, or no.
- **Time:** from the end of the task text to the end point, in minutes and seconds.
- **Errors:** each wrong click that took them to the wrong page, each form message they hit (for example "Enter the recipient's name."), and anything they typed in the wrong field.
- **Hesitation points:** each place they stopped for more than about 5 seconds, scrolled up and down looking for something, or said "where is..." or "what does this mean". Write the page and what they were looking for.
- **Ease score:** after each task, ask "How easy was that, from 1 (very hard) to 5 (very easy)?"
- **Their words:** short quotes that explain a problem.

After all tasks, ask:

1. "What was the hardest part?"
2. "Was anything missing that you expected to find?"
3. "Is there anything you would do in the mobile app instead? Why?"

## Note sheet

Copy this table once per member.

Member: ______ Date: ______ Device and browser: ______ Tested on: prototype / staging

| # | Completed (yes / wrong turn / no) | Time (m:ss) | Errors (what and where) | Hesitation points (page, what they looked for) | Ease (1 to 5) | Quotes |
| --- | --- | --- | --- | --- | --- | --- |
| 1a | | | | | | |
| 1b | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |
| 6 | | | | | | |

Hardest part:

Missing:

Would rather use the app for:

## After the round

1. Put all note sheets in one table, one row per task, with: members who completed it, median time, total errors, and the hesitation points that came up more than once.
2. Write each problem as one line: the page, what members did, and what they expected. For example: "Booking page: 3 of 5 looked for the delivery date above the addresses."
3. Rate each problem:
   - **High:** a member could not finish, or did the wrong thing to an order.
   - **Medium:** members finished but with a wrong turn or a long pause.
   - **Low:** a comment or small slowdown.
4. Add the results to `docs/PLAN.md`:
   - In the Phase 9 table, set row 9.4 notes to include "Usability round N (date, number of members, prototype or site): passed / failed", with the median times.
   - Add each High and Medium problem as a row under "Findings to report to the owner" or as a new work item, with the page and the evidence (how many members, which task).
   - Add one line to the progress log with the date and the summary.
5. Fix High problems before release. Decide on Medium ones. Test again with new members after a fix that changes a page layout.

Do not put member names, emails or phone numbers in `docs/PLAN.md` or any committed file. Use "Member 1" to "Member 5".
