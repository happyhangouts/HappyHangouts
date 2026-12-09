# HappyHangouts social media agents

Every Sunday at 09:47 IST a team of agents plans the coming week's Instagram and YouTube Shorts content, writes it, checks it and queues it in **Admin → Social Studio**. Nothing is posted until an admin approves it.

| Agent | What it does |
|---|---|
| Analyst | Pulls likes, comments, saves and reach for published posts and tells the strategist what worked. Plain code, no AI cost. |
| Strategist | Plans the week (default 4 Instagram + 3 Shorts) across 5 pillars, avoids repeating recent topics and covers every open request from the Social Studio. |
| Copywriter / art director | Writes the hook, caption, hashtags, carousel slides, reel/Short script and shot list, Shorts title, description and tags, plus an image prompt. |
| Brand & safety reviewer | Strict check: no dating or escort connotation, no invented testimonials or stats, only real product facts, platform limits. Fixes what it can and flags the rest as "needs attention". |
| Visual | Generates a cover image (no text, no identifiable faces) and stores it in Firebase Storage. |

The brand rules every agent follows live in `brand.ts`. Edit that file when positioning, offers or rules change.

## Setup (one time)

1. **Firebase service account**: Firebase console → Project settings → Service accounts → Generate new private key.
2. **GitHub** (repo → Settings → Secrets and variables → Actions), add secrets:
   - `GEMINI_API_KEY`
   - `FIREBASE_SERVICE_ACCOUNT`: the whole JSON file contents
   - optional `IG_USER_ID`, `IG_ACCESS_TOKEN`, so the analyst can read post metrics
3. **Netlify** (Site configuration → Environment variables), add:
   - `FIREBASE_SERVICE_ACCOUNT`: same JSON
   - optional `IG_USER_ID`, `IG_ACCESS_TOKEN`: turns on "Publish to Instagram" for approved single-image posts
   - optional `GITHUB_DISPATCH_TOKEN`: a fine-grained GitHub token with *Actions: read and write* on this repo; turns on "Run agents now"
4. Trigger the first run: GitHub → Actions → *Social media agents* → Run workflow.

Optional GitHub variables: `SOCIAL_IG_PER_WEEK`, `SOCIAL_SHORTS_PER_WEEK`, `SOCIAL_TEXT_MODEL` (default `gemini-2.5-flash`), `SOCIAL_IMAGE_MODEL` (default `gemini-2.5-flash-image`).

## Weekly routine (about 20 minutes)

1. Sunday: open Admin → Social Studio → *To review*. Read the yellow "needs attention" cards first.
2. Edit, approve or reject. Rejected topics aren't repeated.
3. Single-image Instagram posts: *Publish to Instagram* (if connected). Reels, carousels and Shorts: use the script and shot list to shoot or design them (Canva / CapCut), post from the app, then *Mark as posted*. Paste the Instagram media ID so the analyst can learn from it.
4. Anytime: add a request ("push photographers as partners") and the next run plans for it.

## Local run

```bash
npm run social:run -- --dry-run --ig 2 --shorts 1
```

`--dry-run` needs only `GEMINI_API_KEY` and prints drafts without saving or generating images.

## Limits

- Videos are not generated. Reels and Shorts come as scripts and shot lists, ready to shoot.
- Instagram auto-publish covers single images only. Carousels need every slide designed, and reels need a video file.
- YouTube upload is manual.
