# Waspada

*Waspada* is Indonesian for "stay alert". A pretend caller rings someone you love, inside a web page. The family watches live from their own screens, sees each trick as it lands, whispers what to do, and can cut the line. Some callers are honest, so nobody just learns to hang up on everyone.

![Grandma Sari on a live practice call. The current trick is named, and the family can whisper to her.](docs/live-call.png)

No phone number is ever dialled. The bank, the courier, the clinic and the code are all made up.

## See it in a minute

**Live app:** https://quirky-porpoise-190.convex.site  
**Recording:** [one minute, with sound](https://quirky-porpoise-190.convex.site/demo.mp4)

1. Open [the judges page](https://quirky-porpoise-190.convex.site/#/judges) and press **Start the call** with your sound on.
2. Whisper to Grandma Sari. She does what you tell her, and a good answer is highlighted. Tell her to ring them back, and the real bank picks up. Say nothing, and she reads out the code.
3. Open the same link in a second window. Whispers, tricks and **Cut the line** reach both at once.
4. Answer the questions at the end. They are 40 of the 100 points.

## How it works

| Part | What it does | Where |
|---|---|---|
| Convex | Holds the call, pushes every line and whisper to every screen, schedules the caller's turns, limits use per family, deletes drills after a day. A durable workflow reads, writes, judges and saves each new drill | `convex/calls.ts`, `convex/coach.ts`, `convex/model.ts`, `convex/alerts.ts` |
| Firecrawl | Reads the US FTC and FBI scam warnings daily, then each new warning in full. Warnings that couldn't be a phone call are skipped | `convex/alerts.ts` |
| Mastra + AssemblyAI LLM Gateway | One agent turns a warning into a new drill, a scorer refuses it if it makes no sense, and another agent reacts to what the person just said. A second scorer measures those reactions: `npx convex run evals:reactions` | `convex/stories.ts`, `drill/draft.ts`, `convex/caller.ts`, `convex/evals.ts` |
| AssemblyAI text-to-speech | Gives each caller and Grandma Sari a natural voice. A line is spoken once, kept in Convex storage and played on every screen | `convex/speech.ts`, `src/useCallSound.ts` |
| AssemblyAI streaming | Turns spoken replies into text, using a one-minute token. The caller, the company and the family word are sent as key terms. You can talk over the caller to cut them off | `convex/speech.ts`, `src/voice.ts`, `src/echo.ts` |
| Sentry | Reports page faults, without the address, clicks or user | `src/faults.ts` |

The AI never runs the drill. The order of the tricks, the score and the check for a leaked code are plain code (`drill/`). Every AI line is checked before use: real organisations, links, numbers, payments and passwords are refused, and a written line takes its place. The line that asks for the code, the transfer or the screen is never written by AI.

**The score** is 60 points for the call and 40 for the questions after it: was the caller genuine, and what was each line doing? The labels stay hidden until the questions are answered, and a trick someone misses comes up again on their next call in the same browser, even months later.

**Ringing back.** The best way to check a caller is to hang up and ring a number you already have, so the drill lets you. Pick one of three numbers and hear who answers. The number that rang you can be faked, and the first one in a web search can belong to a scammer (`drill/callback.ts`).

**The family word.** Each family gets a pretend word. Ask a "relative" for it: a real one knows it, and a scammer tries to get it out of you.

**Caught off guard.** Agree to be rung in the next ten minutes or hour, then get on with something else. The page rings at a random moment. It has to stay open, because no real phone number is ever used.

**Playing the caller.** Someone watching can press **I'll play the caller**. They are dealt a scammer or an honest caller at random and choose which written line comes next. Nobody can type their own words into a caller's mouth (`src/Caller.tsx`).

**The timeline.** After the questions you see when each trick landed, when the family stepped in, and the best moment to have hung up. It also counts the seconds you stayed after the first trick, and compares them with your last call.

**Trying again.** If a trick got past you, you can go back to that exact line and answer it differently. That second go is never scored.

**Between calls.** [Today's call](https://quirky-porpoise-190.convex.site/#/today) is one short recorded call a day. [The card](https://quirky-porpoise-190.convex.site/#/card) is for the fridge, and leaves the family word off on purpose. Calendar reminders come after a day, a week, a month and three months.

**Silence.** If you say nothing, the caller asks if you're there, then carries on, as a real one would.

**Three ways to lose.** Callers may be after a code, a transfer or control of the screen. Honest callers share the same names, companies and pretend screens, and some bring urgent news. What gives a scam away is what it asks for.

**Coaching score.** Each whisper is judged by what the caller had just done, and by whether the family answered in time (`drill/coaching.ts`).

**Taking turns.** After a call, anyone watching can take the next one, so the helper and the helped swap places. The voices are stock library voices; nobody's own voice is ever cloned.

**Why coaching?** In [a study of 144 adults over 50](https://arxiv.org/abs/2601.12324), people who practised by helping someone else spotted fraud cues better straight afterwards than people who only watched. It used text chats rather than calls, and the difference had faded a month later, so practise more than once.

**Close relatives.** [ScamPilot](https://arxiv.org/abs/2601.22426), a research system, also has you advise the target of a simulated scam. In its 150-person study, giving advice and answering multiple-choice questions together raised scam recognition by 8%. Waspada pairs the same two things. It wasn't our idea first. What it adds is a spoken call, a real relative on the phone instead of a simulated one, a whole family helping at once, and swapping places. Its focus on ringing back and family words follows [a 2026 study of AI voice scams](https://www.helpnetsecurity.com/2026/07/17/research-ai-voice-phishing/), where people could not reliably tell an AI voice from a human one.

**Does Waspada itself help?** We don't know yet, so [the test](https://quirky-porpoise-190.convex.site/#/test) measures it: six short recorded calls, two drills, then six new ones, in random order. Averages stay hidden until five people have finished. It has no comparison group, so it can only give a first sign (`convex/study.ts`).

## Run it

```bash
npm install
npx convex dev      # first terminal
npm run dev         # second terminal
npm test
```

It works without API keys, on the written script, with typed replies and the browser's own voice. `.env.example` lists the optional keys; set them with `npx convex env set NAME`.

## Privacy

Drills need no account and are deleted after 24 hours. Your last score and the tricks you missed stay in your own browser, and one press forgets them. The test keeps scores only, with no name attached. Long numbers other than the practice code are masked before they are saved. Replies go to AssemblyAI when its key is set, as audio only while the microphone is on. The caller's lines go there to be voiced, and the recordings are deleted after a day too. If the page breaks, Sentry gets the error itself, without the page address, your clicks or your name.

## License

[MIT](LICENSE)
