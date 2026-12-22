# Waspada

*Waspada* is Indonesian for "stay alert". A pretend scammer calls someone you love, inside a web page. The family watches live from their own screens, sees each trick as it lands, and can cut the line.

No phone number is ever dialled. The bank, the courier and the code are all made up.

## See it in a minute

**Live app:** https://quirky-porpoise-190.convex.site

Open [the judges page](https://quirky-porpoise-190.convex.site/#/judges) and press **Start the call**. Open the same link in a second window and press **Cut the line** in either one: the call ends on both.

## How it works

| Part | What it does | Where |
|---|---|---|
| Convex | Holds the call, pushes every line to every screen, schedules the caller's turns, deletes drills after a day | `convex/rooms.ts` |
| Mastra + AssemblyAI LLM Gateway | An agent adds a short live reaction to what the person just said | `convex/caller.ts` |
| AssemblyAI streaming | Turns spoken replies into text, using a one-minute token | `convex/voice.ts`, `src/voice.ts` |
| Firecrawl | Reads the US FTC phone-scam page daily for current warnings | `convex/alerts.ts` |

The AI never runs the drill. The tricks, the score and the check for a leaked code are plain code in `convex/engine.ts`. A reaction that asks, instructs or mentions money or numbers is dropped, and if the AI is slow or down the written line arrives without it.

## Run it

```bash
npm install
npx convex dev      # first terminal
npm run dev         # second terminal
npm test
```

It works without API keys, on the written script with typed replies. `.env.example` lists the optional keys; set them with `npx convex env set NAME`.

## Privacy

Drills need no account and are deleted after 24 hours. Long numbers other than the practice code are masked before they are saved. Replies go to AssemblyAI when its key is set, as audio only while the microphone is on.
