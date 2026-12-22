# Waspada

*Waspada* is Indonesian for "stay alert". A pretend caller rings someone you love, inside a web page. The family watches live from their own screens, sees each trick as it lands, whispers what to do, and can cut the line. Some callers are honest, so nobody just learns to hang up on everyone.

No phone number is ever dialled. The bank, the courier, the clinic and the code are all made up.

## See it in a minute

**Live app:** https://quirky-porpoise-190.convex.site

1. Open [the judges page](https://quirky-porpoise-190.convex.site/#/judges) and press **Start the call** with your sound on.
2. Whisper to Grandma Sari. She does what you tell her, and a good answer is highlighted. Say nothing, and she reads out the code.
3. Open the same link in a second window. Whispers, tricks and **Cut the line** reach both at once.
4. Answer the questions at the end. They are 40 of the 100 points.

## How it works

| Part | What it does | Where |
|---|---|---|
| Convex | Holds the call, pushes every line and whisper to every screen, schedules the caller's turns, limits use per family, deletes drills after a day | `convex/calls.ts`, `convex/coach.ts`, `convex/model.ts` |
| Firecrawl | Reads the US FTC phone-scam page daily, then each new warning in full | `convex/alerts.ts` |
| Mastra + AssemblyAI LLM Gateway | One agent turns a warning into a new drill; another reacts to what the person just said | `convex/stories.ts`, `convex/caller.ts` |
| AssemblyAI text-to-speech | Gives each caller and Grandma Sari a natural voice. A line is spoken once, kept in Convex storage and played on every screen | `convex/speech.ts`, `src/useCallSound.ts` |
| AssemblyAI streaming | Turns spoken replies into text, using a one-minute token | `convex/speech.ts`, `src/voice.ts` |

The AI never runs the drill. The order of the tricks, the score and the check for a leaked code are plain code (`drill/`). Every AI line is checked before use: real organisations, links, numbers, payments and passwords are refused, and a written line takes its place.

**The score** is 60 points for the call and 40 for the questions after it: was the caller genuine, and what was each line doing? The labels stay hidden until the questions are answered, and a trick someone misses comes up again on their next call.

**Three ways to lose.** Callers may be after a code, a transfer or control of the screen. Honest callers share the same names, companies and pretend screens, and some bring urgent news. What gives a scam away is what it asks for.

**Coaching score.** Each whisper is judged by what the caller had just done, and by whether the family answered in time (`drill/coaching.ts`).

**Taking turns.** After a call, anyone watching can take the next one, so the helper and the helped swap places. The voices are stock library voices; nobody's own voice is ever cloned.

**Why coaching?** In [a study of 144 adults over 50](https://arxiv.org/abs/2601.12324), people who practised by helping someone else spotted fraud cues better straight afterwards than people who only watched. It used text chats rather than calls, and the difference had faded a month later, so practise more than once.

**Does Waspada itself help?** We don't know yet, so [the test](https://quirky-porpoise-190.convex.site/#/test) measures it: six short calls, two drills, then six new ones, in random order. Averages stay hidden until five people have finished. It has no comparison group, so it can only give a first sign (`convex/study.ts`).

## Run it

```bash
npm install
npx convex dev      # first terminal
npm run dev         # second terminal
npm test
```

It works without API keys, on the written script, with typed replies and the browser's own voice. `.env.example` lists the optional keys; set them with `npx convex env set NAME`.

## Privacy

Drills need no account and are deleted after 24 hours. The test keeps scores only, with no name attached. Long numbers other than the practice code are masked before they are saved. Replies go to AssemblyAI when its key is set, as audio only while the microphone is on. The caller's lines go there to be voiced, and the recordings are deleted after a day too.
