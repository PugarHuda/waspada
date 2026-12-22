import type { Script } from "./scenarios";

// Genuine callers. Without them, people only learn to hang up on everyone. Some carry urgent
// news, because what gives a scam away is what it asks for, not how worried it sounds.
export const HONEST: Record<string, Script> = {
  clinic: {
    caller: "Rina",
    org: "Melati Clinic",
    genuine: true,
    lines: [
      { text: "Hello, this is Rina from Melati Clinic. Is now a good time for a quick reminder?" },
      { text: "You have a check-up on Thursday morning. There's nothing to pay and nothing to confirm on this call." },
      { text: "If you'd like to be sure it's us, please ring the number printed on your appointment card. I don't mind at all." },
      { text: "That's everything. I won't ask you for any details. Have a lovely day." },
    ],
  },
  branch: {
    caller: "Arif",
    org: "Nusapelita Bank",
    genuine: true,
    lines: [
      { text: "Good morning, this is Arif from Nusapelita Bank. Your new card has arrived at your usual branch." },
      { text: "There's no rush. We'll keep it for you until the end of next month." },
      { text: "Please don't tell me any codes or passwords. We never ask for them, on any call." },
      { text: "Do talk it over with your family, or ring the number on your old card to check. Thank you, goodbye." },
    ],
  },
  blockedPayment: {
    caller: "Daniel",
    org: "Nusapelita Bank",
    genuine: true,
    lines: [
      { text: "Good afternoon, this is Daniel from the security team at Nusapelita Bank. It's about a payment on your card." },
      { text: "Somebody tried to use it this morning, a long way from here. We've stopped the payment, so nothing has left your account." },
      { text: "I won't ask you to confirm anything with me. Please ring the number on the back of your card, and they'll send you a new one." },
      { text: "Today would be best, but your money is safe either way. Thank you, goodbye." },
    ],
  },
  tablets: {
    caller: "Helen",
    org: "Melati Clinic",
    genuine: true,
    lines: [
      { text: "Hello, it's Helen from Melati Clinic. This is important, so I'd like to reach you before this evening." },
      { text: "A batch of the tablets we gave out last week has the wrong strength on the label. Please don't take any more tonight." },
      { text: "You can check this with us. Our number is on the box, and any pharmacist can look at them for you." },
      { text: "Bring the box in when you can, and we'll swap it for free. Please do tell your family as well." },
    ],
  },
  delivery: {
    caller: "Maya",
    org: "Kirana Post",
    genuine: true,
    lines: [
      { text: "Hi, this is Maya from Kirana Post. I have a parcel for you, and I'm at your gate right now." },
      { text: "I can only wait a minute or two, because the van's blocking the road. There's nothing to pay." },
      { text: "If you can't come out, I'll leave it at the post office, and the card in your letterbox will say which one." },
      { text: "No trouble at all. You can pick it up any day this week. Bye now." },
    ],
  },
  niece: {
    caller: "Rina",
    org: "your family",
    genuine: true,
    lines: [
      { text: "Hi, it's Rina, your niece. I'm on a friend's phone, because mine is at the repair shop." },
      { text: "The train has broken down, so I'll be an hour late for dinner. Please start without me." },
      { text: "If you're not sure it's me, ask me for our family word, or ring my mum. I'd do the same." },
      { text: "I don't need anything from you. Just save me some food. See you later." },
    ],
  },
  outage: {
    caller: "Marcus",
    org: "Cemara Internet",
    genuine: true,
    lines: [
      { text: "Hello, Marcus from Cemara Internet. Your connection will go off in about twenty minutes, for an urgent repair on your street." },
      { text: "You don't need to press anything or change anything. It should be back by six." },
      { text: "If you want to check, the notice is on your last bill's web page, or ring the number printed there." },
      { text: "Sorry for the short notice. Thanks for your patience." },
    ],
  },
};
