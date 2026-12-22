# Hackathon log

- **Project:** Waspada
- **Event:** Build Break
- **What it does:** Families practise scam calls together: a pretend scammer calls one person on a web page while the others watch live, see each trick named, and can cut the line.
- **Live app:** https://quirky-porpoise-190.convex.site
- **Repo:** https://github.com/PugarHuda/waspada
- **Frontend:** Convex static hosting
- **Convex deployment:** https://quirky-porpoise-190.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/presence, @convex-dev/rate-limiter
- **Partner stack:** convex, firecrawl, mastra, assemblyai
- **Convex features:** schema, indexes, realtime queries, mutations, actions, internal functions, scheduled functions, crons
- **Auth:** none
- **AI models:** qwen3.5-4b-32k-fast (AssemblyAI LLM Gateway), assemblyai-stt-3-7-realtime-agent
- **Started:** 2026-12-22T05:17:10Z
- **Last updated:** 2026-12-22T05:47:17Z

## Partner evidence

- **Convex:** live call state, scheduled caller turns, presence, rate limits, daily cleanup (`convex/schema.ts`, `convex/rooms.ts`, `convex/crons.ts`, `convex/convex.config.ts`)
- **Firecrawl:** reads the FTC phone-scam page daily for current warnings (`convex/alerts.ts`, `convex/alertParser.ts`)
- **Mastra:** agent that adds a live reaction to the caller's written line (`convex/caller.ts`)
- **AssemblyAI:** streaming speech-to-text for spoken replies, and the LLM Gateway behind the Mastra agent (`convex/voice.ts`, `src/voice.ts`, `convex/caller.ts`)

## Log

### 2026-12-22 - working tree
Built the whole drill. One person takes the call, the family joins with a
five-letter code, and anyone watching can cut the line for everyone. The phone
cord on screen tightens as the caller pushes and snaps if the practice code gets
out, including when it is spoken as words or split over two replies
(`convex/engine.ts`, `convex/rooms.ts`, `src/Cord.tsx`).

At first the AI reworded each scam line, and a small model changed the trick's
meaning. Now it writes only a short reaction, plain code drops anything that asks
or instructs, and the written line always follows
(`convex/caller.ts`, `convex/engine.ts`).

Checked on a Convex dev deployment: a recorded voice reading the code came back
from AssemblyAI as the right six digits, Firecrawl returned four current FTC
warnings, and stopping the call in one browser ended it in another.

Deployed to Convex static hosting. On the live site, Chrome with a recording as
its microphone ran a spoken drill end to end, and numbers other than the
practice code were masked in the transcript.

### 2026-12-22 - interface pass
The home page now shows a rotary wall phone, off the hook, and its cord runs on
into the live call. While a call is live the family sees the current trick named
with a one-line answer to it, and the page warms in colour as the caller pushes.
Scores are read off the rotary dial. On phones, "Cut the line" and "Hang up"
stay under the thumb, and the family link opens the phone's own share sheet
(`src/Phone.tsx`, `src/Cord.tsx`, `src/App.tsx`, `src/styles.css`).
