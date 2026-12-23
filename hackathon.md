# Hackathon log

- **Project:** Waspada
- **Event:** Build Break
- **What it does:** Families practise scam calls together: a pretend caller rings one person on a web page while the others watch live, see each trick named, whisper what to do, and can cut the line. A relative can also play the caller. Some callers are genuine.
- **Live app:** https://quirky-porpoise-190.convex.site
- **Repo:** https://github.com/PugarHuda/waspada
- **Frontend:** Convex static hosting
- **Convex deployment:** https://quirky-porpoise-190.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/presence, @convex-dev/rate-limiter, @convex-dev/workflow
- **Partner stack:** convex, firecrawl, mastra, assemblyai, sentry
- **Convex features:** schema, indexes, realtime queries, mutations, actions, internal functions, scheduled functions, crons, file storage
- **Auth:** none
- **AI models:** qwen3.5-4b-32k-fast and gemma-4-31b (AssemblyAI LLM Gateway), assemblyai-stt-3-7-realtime-agent, assemblyai-tts-1-1
- **Started:** 2026-12-22T05:17:10Z
- **Last updated:** 2026-12-23T07:36:42Z

## Partner evidence

- **Convex:** live call state, family whispers, scheduled caller turns, presence, rate limits per family, daily cleanup, and a durable workflow that reads, writes, judges and saves each new drill (`convex/schema.ts`, `convex/calls.ts`, `convex/coach.ts`, `convex/model.ts`, `convex/rooms.ts`, `convex/crons.ts`, `convex/convex.config.ts`)
- **Firecrawl:** reads the FTC and FBI warning pages daily, then each new warning in full to write a drill from (`convex/alerts.ts`, `convex/stories.ts`)
- **Mastra:** one agent writes a drill from an official warning, a scorer refuses drafts that make no sense, another agent reacts live to what the person said, and a second scorer measures those reactions (`convex/stories.ts`, `drill/draft.ts`, `convex/caller.ts`, `convex/evals.ts`)
- **AssemblyAI:** text-to-speech for the caller's voice, streaming speech-to-text for spoken replies with the caller, company and family word as key terms, and the LLM Gateway behind both Mastra agents (`convex/speech.ts`, `src/voice.ts`, `convex/caller.ts`)
- **Sentry:** reports page faults, with the address, clicks and user removed because a room's code is in its address (`src/faults.ts`)

## Where the rules live

The AI never decides who wins. Plain code in `drill/`, shared by the server and
the page, does: `engine.ts` spots a leaked code, even in words or split over two
replies, and filters what the AI may say. `scoring.ts` sets the score and the
line to replay. `callback.ts` decides who answers when someone rings back.
`coaching.ts` scores the family's whispers. `npm test` covers them.

## Log

### 2026-12-22 - working tree
Built the whole drill. One person takes the call, the family joins with a
five-letter code, and anyone watching can cut the line for everyone. The phone
cord on screen tightens as the caller pushes and snaps if the practice code gets
out, including when it is spoken as words or split over two replies
(`drill/engine.ts`, `convex/rooms.ts`, `src/Cord.tsx`).

At first the AI reworded each scam line, and a small model changed the trick's
meaning. Now it writes only a short reaction, plain code drops anything that asks
or instructs, and the written line always follows
(`convex/caller.ts`, `drill/engine.ts`).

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

### 2026-12-22 - the family coaches
Watching became helping. The family can whisper five fixed hints to the person
on the phone, and in the demo Grandma Sari does what she is told
(`convex/coach.ts`, `src/Drill.tsx`).

Some callers are now genuine, at least one in every four calls. After each call
the person says whether it was real and names what a few lines were doing, for 40
of the 100 points. The first version of those questions only appeared for scams,
which gave the answer away, so honest calls now get them too
(`drill/scenarios.ts`, `drill/scoring.ts`, `src/Ending.tsx`).

Firecrawl now reads each new FTC warning in full and a Mastra agent writes a
drill from it, one line per trick. Early drafts named a real agency and asked for
money, so plain code refuses those lines, asks once more, then uses a written
line. A warning that yields too few good lines makes no drill
(`convex/stories.ts`, `drill/engine.ts`).

Voice and AI use are limited per family as well as overall. The backend was
split so each file covers one job.

### 2026-12-22 - natural voices and taking turns
The caller had the browser's robotic voice. Now AssemblyAI text-to-speech gives
every caller, and Grandma Sari, a voice of their own. Each line is spoken once,
kept in Convex file storage and reused, so all screens hear the same recording.
The recording's length sets the pace, so nobody talks over anyone. In a browser
run, eight lines played in turn with about a second between speakers
(`convex/speech.ts`, `src/voice.ts`, `src/useCallSound.ts`).

Anyone watching can take the next call. The first version left them stuck as a
watcher, because the room updated before their new key was saved
(`convex/coach.ts`, `src/NextSteps.tsx`, `src/Drill.tsx`).

A trick someone misses is asked about again on their next call. The end screen
can share the score and add monthly reminders to a calendar, and the phone now
rings (`drill/scoring.ts`, `src/NextSteps.tsx`).

### 2026-12-22 - harder to guess, easier to help
One visitor played the demo without whispering once, and the code got out. Now
the demo lights up a good whisper after each trick, and if nobody helps, the end
screen offers another go (`src/Controls.tsx`, `src/Ending.tsx`).

Two callers were always honest, so their names gave the answer away. Names are
now dealt at random, scammers and honest callers share companies, and there are
six honest calls, some with urgent news. Scams can also want a transfer or
control of the screen (`drill/scams.ts`, `drill/honest.ts`, `convex/calls.ts`).

The family gets a coaching score for the right whisper at the right time
(`drill/coaching.ts`). A new test measures people before and after practising,
and shows no averages until five have finished (`convex/study.ts`,
`src/Study.tsx`).

Browser runs found two faults: hanging up before the caller spoke scored 100, and
on phones the highlighted whisper sat behind the red button. Both are fixed. The
drill's rules moved to `drill/`, shared by the server and the page.

### 2026-12-23 - ringing back
"Hang up and ring back" was only ever advice. Now it can be done: the person
picks one of three numbers and hears who answers. Their own number always tells
the truth. The number that rang them, or the first one in a web search, may not.
In the demo, Grandma Sari does it when told to, and the real bank says nobody
rang (`drill/callback.ts`, `convex/model.ts`, `convex/demo.ts`).

Each family has a pretend word. A real relative knows it, and a scammer tries to
be told it. There is now an honest relative on a strange phone as well, so a
worried niece isn't always a scam (`drill/engine.ts`, `drill/honest.ts`).

Reading the FTC drills in full showed they were poor: a "law office" that said it
was in trouble itself, and always the same code. A larger model now writes the
whole call as one person, picks what the caller is after, and never writes the
line that asks for it. A second agent refuses drafts that make no sense. Warnings
about QR codes and text messages are skipped (`convex/stories.ts`,
`drill/draft.ts`, `convex/alerts.ts`).

Callers now fill a silence instead of waiting for ever, and people can talk over
them. In a muted browser run, a recorded "No, stop right there" cut the caller
off 3.9 seconds into a 7-second line (`convex/calls.ts`, `src/voice.ts`,
`src/echo.ts`).

Two faults fixed: saying "I've sent it" didn't count as sending it, and missed
tricks were forgotten along with the drill after a day, so the monthly reminder
led to a fresh start. They now stay in the person's own browser
(`src/memory.ts`).

The before-and-after test is now heard, not read, because the skill is for phone
calls. Nobody had finished the earlier version, so no results were lost
(`convex/study.ts`, `src/Study.tsx`). The README now credits ScamPilot, a study
that had the idea of advising a scam's target first.

Recording a demo on a laptop-sized screen showed that the caller's newest words were
below the fold. The cord now sits between the two names on short screens, so the
words, the trick and the whispers fit together (`src/styles.css`). The recording is
an unedited run on the live site, with captions added (`public/demo.mp4`).

Losing is when people learn most, so they can now go back to the exact line that
worked and answer it again. That try is never scored (`convex/calls.ts`,
`convex/model.ts`). Playing every path in hidden browsers turned up two more
faults: on a laptop, Hang up was below the fold, and a microphone token could keep
a session open for three hours. The button now stays in view, and sessions stop
after seven minutes (`src/styles.css`, `convex/speech.ts`).

### 2026-12-23 - caught off guard
Real scams don't wait until someone is ready. A person can now agree to be rung
at a random moment in the next ten minutes or hour, and the page rings
(`convex/calls.ts`, `src/Surprise.tsx`). Each call ends with a timeline of the
tricks, the family's whispers, and the best moment to have hung up
(`src/Timeline.tsx`). Any trick that got past someone can be tried again, not only
a lost call. There is also one short call a day and a card for the fridge, which
leaves the family word off on purpose (`src/Today.tsx`).

Drills now come from FBI warnings too. Writing one is a durable workflow with
three tries. The scorer was tested on two bad drafts written by hand: one that
muddled three stories got 0, and one that didn't match its warning got 0.75. Both
are below the pass mark (`convex/alerts.ts`, `convex/stories.ts`).

Twenty things people really say were put to the live-reaction agent. It said "I
am not an AI", and when asked "What should I do?" the scammer answered "hang up
and call the official bank number". That is the right advice from the wrong
person, so code now refuses any advice, promise or invented reason. In the last
run twelve reactions were used, scoring 0.88 out of 1 for picking up what was
said, and eight were refused, some of them harmless. The written line plays
instead (`convex/evals.ts`, `drill/engine.ts`).

### 2026-12-23 - playing the scammer
A relative can now play the caller. They are dealt a scammer or an honest caller
at random, pick from written lines, and an AI voice says them. Nobody can type
their own words, so a stranger with a room code can't either
(`convex/calls.ts`, `drill/scoring.ts`, `src/Caller.tsx`).

Each scam call now shows how many seconds someone stayed after the first trick,
next to their last call: one number that practice should shrink. Today's call is
now heard, not read (`convex/model.ts`, `src/Today.tsx`).
