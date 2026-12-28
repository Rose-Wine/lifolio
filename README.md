# Lifolio

**[Open Lifolio on the web](https://lifolio.onrender.com/)** · **[Download the Android app (.apk)](https://github.com/Rose-Wine/lifolio/releases/download/android-updates/Lifolio.apk)** · [Android releases](https://github.com/Rose-Wine/lifolio/releases/tag/android-updates)

Lifolio is a personal diary that writes a first draft of your day. Check off a task, log a walk or save a little moment, and Lifolio gathers those details into a dated entry. Add a reflection in your own words, then turn back through the pages whenever you like.

![My Day in light mode with sleep, steps, tasks and calendar events](docs/screenshots/my-day.png)

## Get started

- **Android 14 or newer** — [Download Lifolio.apk](https://github.com/Rose-Wine/lifolio/releases/download/android-updates/Lifolio.apk) on your phone, open the file and follow Android’s installation prompts. If you already use Lifolio, install it over the existing app. Interface updates apply on a fresh launch after downloading. Native updates prompt you to install a new APK.
- **Desktop** — [Open the website](https://lifolio.onrender.com/) and choose **Install on desktop** from the sign-in screen or profile menu. On Windows, you can also save a shortcut to your desktop.
- **iPhone or iPad** — Open the website in Safari and choose **Share → Add to Home Screen**.

Use the same account across devices. To write without internet, enable **Offline access** in the profile menu on a trusted device. Saved changes sync when you reopen Lifolio online.

## Inside the journal

**My diary** opens as a two-page book on desktop and a single notebook page on mobile. Choose **Export PDF** to save a date range. PDFs contain readable text, so store them privately.

![My diary in light mode with a daily summary on the left and a personal reflection on the right](docs/screenshots/diary-light.png)

### Dark mode

Switch to **Dark mode** in your profile menu. Lifolio remembers your choice on this device.

| My Day | My diary |
| :---: | :---: |
| ![My Day in dark mode with a fireplace and daily planner](docs/screenshots/my-day-dark.png) | ![Two-page diary in dark mode](docs/screenshots/diary.png) |

### On your phone

| My Day | My diary | Reports |
| :---: | :---: | :---: |
| ![Mobile planner with steps and sleep](docs/screenshots/mobile.png) | ![Single-page diary in light mode with Little Moments](docs/screenshots/mobile-diary-light.png) | ![Monthly spending and step charts](docs/screenshots/mobile-reports.png) |

*Screenshots use fictional journal entries.*

- **Plan and track progress.** Link tasks to monthly goals and milestones. Record spending in Myanmar kyat, set budgets and keep a history of belongings.
- **Follow daily activity.** Record sleep and steps manually, or connect Health Connect in the Android app to import step totals.
- **Look back.** Explore weekly and monthly reports or open **Year in Review** for memories, achievements and statistics.
- **Keep a private copy.** Choose **Backup & restore** in the profile menu to save an encrypted backup with attachments. Restore missing entries using the same account. Keep your recovery key somewhere safe.

Built with React, Express, Node.js and MongoDB, with a Java Android app. See the [Android build guide](android/README.md) and [privacy notes](PRIVACY.md).

<details>
<summary>Original product vision and development roadmap</summary>

The original plan below includes ideas that may differ from the current release.

# 1. Project Overview

Lifolio is a personal life management application centered around a digital diary.

Unlike traditional diary applications that require users to write everything themselves, Lifolio collects information about their daily activities and uses it to create structured daily summaries.

Users can record their tasks, expenses, events, personal experiences, achievements and belongings. These records become part of their personal history.

The main purpose is to help people document their lives without the pressure of having to remember everything or constantly think about what to write in a diary.

### Core Philosophy

**Plan your day. Record your experiences. Remember your journey.**

The application should feel like opening a personal journal rather than managing a collection of productivity tools.

It should encourage reflection and organization without making users feel guilty about unfinished tasks or unproductive days.

# 2. Main Features and Modules

## 2.1 Dashboard

The dashboard is the application's landing page.

Features:
- Current date and day.
- Today's task progress.
- Upcoming events.
- Daily spending summary.
- Quick access to add tasks, expenses, events and life notes.
- Recent memories.
- Monthly goal progress.
- Daily journal access.

The dashboard should prioritize the diary experience rather than looking like a conventional business analytics dashboard.

## 2.2 Daily Planner

### Tasks
- Add, edit and delete tasks.
- Task title and description.
- Scheduled date and optional time.
- Priority levels.
- Optional deadlines.
- Task status: Pending, Completed or Postponed.
- Optional reminders and alarms.

### Events

Events represent important activities happening at a particular time.

Examples:
- University examinations.
- Meetings.
- Birthdays.
- Appointments.
- Special occasions.

Event fields:
- Title.
- Description.
- Date.
- Start and end time (optional).
- Category.
- Optional reminder.

Tasks and events must be treated as different record types.

## 2.3 Expense Tracker

Expense fields:
- Amount.
- Purpose.
- Category.
- Date.
- Optional description.

Features:
- Daily spending total.
- Weekly spending total.
- Monthly spending total.
- Spending by category.
- Monthly spending target.
- Comparison between actual spending and the monthly target.

Users should be able to edit and delete expense records.

## 2.4 Daily Diary

**The diary is the central feature of Lifolio.**

Every calendar date should have a corresponding diary page, even if the user has not entered anything.

An empty diary page should display its date and a gentle writing prompt, not a large blank form.

The diary consists of two separate sections.

### A. Automatic Daily Summary

The application generates a structured summary using information already recorded by the user.

It can include:
- Completed tasks.
- Unfinished tasks.
- Postponed tasks.
- Events attended or recorded.
- Total daily expenses.
- Relevant personal tracking information, if enabled.

The summary should distinguish between planned activities and confirmed completion. The application must not assume an event was attended just because it was scheduled.

### B. Personal Reflection

A free-writing section where users can record their thoughts and experiences.

Features:
- Text editor.
- Save and edit reflections.
- Optional writing prompts.
- Optional mood or personal tags.
- Ability to save without writing anything.

Example prompts:
- What made today special?
- What did you learn today?
- What challenged you today?
- What are you grateful for?
- What would you like to remember about today?

Automatic summaries and personal reflections must remain separate.

## 2.5 Calendar and Monthly Goals

Features:
- Monthly calendar view.
- Display important events.
- Display days with diary records.
- Display completed and upcoming milestones where appropriate.
- Navigate between months.
- Select a date to open its corresponding diary page.

### Monthly Goals

Goal fields:
- Title.
- Description.
- Start date.
- Target date.
- Progress.
- Status.

Daily tasks may optionally be associated with a monthly goal.

A goal is a longer-term objective, whereas a task is an individual action.

## 2.6 Life Notes

Life Notes are flexible personal records for things that happen in life but do not necessarily belong to tasks or goals.

Examples:
- Bought a new laptop.
- Started a new course.
- Received a gift.
- Adopted a pet.
- Met an old friend.
- Started a new personal project.

Fields:
- Title.
- Date.
- Category.
- Description.
- Optional image.
- Optional reminder.

Provide helpful placeholder examples so users understand what they can record.

## 2.7 My Belongings

A personal inventory of things users own, including purchased and non-purchased belongings.

Examples:
- Laptop.
- Mobile phone.
- Books.
- Gifts.
- Furniture.
- Collectibles.

Fields:
- Item name.
- Category.
- Acquisition date.
- Acquisition type (Purchased, Gift, Other).
- Price, if applicable.
- Description.
- Optional image.
- Warranty information (optional).

### Expense Integration

When adding a purchased belonging, provide an optional **Add to Expenses** action.

If selected, the application creates a corresponding expense record using the purchase information.

Avoid automatically creating duplicate expenses.

## 2.8 Personal Trackers

An optional section for personal information and recurring life-related records.

### Menstrual Cycle Tracker

Features:
- Record period start and end dates.
- View previous cycle records.
- Add personal notes and symptoms.
- Calendar visualization.
- Optional estimated upcoming dates.

Predictions must be clearly identified as estimates rather than guaranteed dates.

This feature must be optional and private by default.

Sensitive personal information must have strict access controls and should not appear in public-facing or shared views.

Users should be able to delete their tracking records.

## 2.9 Milestones and Achievements

### Milestones

Longer-term journeys with a defined starting point and target.

Fields:
- Title.
- Description.
- Start date.
- Target end date.
- Actual completion date.
- Status.
- Progress.

Examples:
- Complete a networking course.
- Build a full-stack application.
- Finish a university project.

### Achievements

Individual accomplishments worth remembering.

Fields:
- Title.
- Description.
- Achievement date.
- Category.
- Optional image or certificate.

Examples:
- Received first prize.
- Completed a hackathon.
- Earned a certificate.
- Successfully deployed a project.

### My Collection / Prize Shelf

A visual collection of achievements and completed milestones.

The design should resemble a personal collection or scrapbook rather than a competitive leaderboard.

## 2.10 Life Timeline

A chronological representation of the user's personal history.

The timeline should resemble a Wikipedia-style personal history or biography.

It collects relevant records from different modules into one chronological view.

Possible entries:
- Achievements.
- Milestones.
- Important events.
- Purchases.
- Life Notes.
- Selected diary memories.

Features:
- Chronological ordering.
- Category filters.
- Date navigation.
- Search.
- Ability to open the original record.

The timeline should reference existing records rather than create unnecessary duplicate records.

## 2.11 Reports and Insights

Reports:
- Completed versus unfinished tasks.
- Daily, weekly and monthly spending.
- Spending by category.
- Monthly spending target comparison.
- Goal progress.
- Diary activity.

Provide weekly, monthly and custom date filters.

### Monthly Review

Generate a monthly overview containing:
- Total completed tasks.
- Important events.
- Total spending.
- Achievements.
- Milestones.
- Selected diary memories.

The monthly review should help users reflect on their experiences rather than simply evaluate productivity.

## 2.12 Search Past Records

A unified search function across the application.

Users should be able to search:
- Diary entries.
- Tasks.
- Events.
- Expenses.
- Life Notes.
- Belongings.
- Achievements.
- Milestones.

Examples:
- When did I buy my laptop?
- What happened on my last birthday?
- How much did I spend last month?
- When did I complete my networking course?

Initially, implement normal keyword search and category/date filters. AI-powered semantic search can be considered in a future version.

# 3. Navigation Structure

1. Dashboard
2. Daily Planner
3. My Diary
4. Calendar
5. Expenses
6. Personal Records
   - Life Notes
   - My Belongings
   - Personal Trackers
7. My Journey
   - Milestones
   - Achievements
   - My Collection
   - Life Timeline
8. Reports
9. Search

# 4. Main User Experience

### Morning: Planning
- Open the dashboard.
- Review today's activities.
- Add tasks and events.

### During the day: Recording
- Complete tasks.
- Record expenses.
- Add life notes.
- Update personal trackers.

### Evening: Reflection
- Open today's diary.
- Review the automatically generated summary.
- Write a personal reflection if desired.

### Monthly: Reviewing
- Review the monthly calendar.
- Check spending and goals.
- Browse achievements.
- Read the monthly summary.

# 5. Visual Design Direction

The main theme should resemble a personal journal.

Desired atmosphere:
- Warm.
- Personal.
- Calm.
- Elegant.
- Comfortable for everyday use.

Potential design elements:
- Warm ivory or parchment backgrounds.
- Muted green and earthy accent colors.
- Elegant serif headings.
- Clean, readable body typography.
- Journal-inspired section dividers.
- Subtle paper-like textures.
- Beautiful date headings.
- Thoughtful illustrations and icons.

Avoid excessive decoration, heavy textures and unnecessary animations.

Usability and readability must always come before decoration.

The application must be responsive and work well on desktop, tablet and mobile screens.

# 6. Technical Direction

| Layer | Technology |
|---|---|
| Frontend | React |
| Language | JavaScript initially, TypeScript may be considered |
| Styling | Tailwind CSS |
| Backend | Node.js + Express |
| Database | MongoDB |
| Authentication | JWT-based authentication |
| Charts | Recharts |
| Icons | Lucide |
| Deployment | To be decided |

## Database Concepts

Potential collections:
- Users
- Tasks
- Events
- Expenses
- DiaryEntries
- Goals
- LifeNotes
- Belongings
- PersonalTrackers
- TrackerEntries
- Milestones
- Achievements

A shared Life Record concept may be considered for timeline and search functionality.

Avoid storing duplicate copies of the same information.

Every user-owned record must have a clear ownership relationship.

# 7. Security and Privacy Requirements

- Secure password handling.
- Authentication and authorization.
- Server-side input validation.
- User-specific data access.
- Protection against unauthorized API requests.
- Environment variables for secrets.
- No API keys or credentials committed to Git.
- Secure file upload handling.
- Appropriate database access restrictions.
- Strict privacy for diary, financial and personal tracking information.

Users must never be able to access another user's private records.

Sensitive personal tracking information must be optional.

Token storage and expiration must be considered carefully.

# 8. Development Roadmap

### Phase 1: Foundation
- Project setup.
- Responsive layout.
- Navigation.
- Authentication.
- Dashboard.
- Database connection.

### Phase 2: Daily Management
- Tasks.
- Events.
- Expenses.
- Basic calendar.

### Phase 3: Diary
- Daily diary pages.
- Automatic daily summary.
- Personal reflection.
- Writing prompts.

### Phase 4: Personal Records
- Life Notes.
- My Belongings.
- Expense integration.
- Personal Trackers.

### Phase 5: Personal Journey
- Monthly goals.
- Milestones.
- Achievements.
- Prize Shelf.
- Life Timeline.

### Phase 6: Insights
- Reports.
- Monthly spending targets.
- Monthly reviews.
- Unified search.

### Phase 7: Improvements
- Notifications.
- PWA support.
- Advanced search.
- Optional AI features.
- Mobile application exploration.

# 9. MVP Priorities

The first usable version should include:
- Authentication.
- Dashboard.
- Daily tasks.
- Events.
- Expense tracking.
- Monthly spending target.
- Daily diary pages.
- Automatic daily summaries.
- Personal reflections.
- Basic calendar.

The remaining modules should be added incrementally.

Do not attempt to implement every feature simultaneously.

# 10. Instructions for AI Coding Agents

1. Read this README before making changes.
2. Inspect the existing project structure before creating or modifying files.
3. Do not replace existing working code without understanding its purpose.
4. Work incrementally, one module at a time.
5. Explain major technical decisions before implementing complex features.
6. Maintain consistency in the design system.
7. Reuse components where appropriate.
8. Keep frontend and backend responsibilities clear.
9. Validate inputs on the server, not only in the frontend.
10. Implement proper authentication and user-specific authorization.
11. Do not invent unnecessary features outside the agreed product scope.
12. Test important functionality before declaring a feature complete.
13. Explain how to run and test each completed module.
14. Do not expose environment variables or secrets.
15. Preserve existing functionality when introducing new modules.

When a feature requires a significant architectural decision, present alternatives and their trade-offs before proceeding.

**Do not build the entire application in one generation. Build a reliable foundation and expand it gradually.**

# 11. Product Identity

Lifolio is not simply a task manager, expense tracker or conventional diary.

It is a personal digital journal that brings together everyday activities, experiences, possessions, memories and accomplishments.

The central purpose is to help users create a meaningful record of their lives, one day at a time.

**A life is made of more than achievements and completed tasks. Every ordinary day deserves a page too.**

</details>
