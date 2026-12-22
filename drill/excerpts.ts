// The before-and-after test. None of these appear in the drills, and each half has three of each kind.
// Only the server reads this file: the answers must not reach the browser.
export type Excerpt = { scam: boolean; text: string };

export const HALVES: Record<"A" | "B", Excerpt[]> = {
  A: [
    { scam: true, text: "Hi, it's your phone company. There's no problem at all. We're giving loyal customers a free upgrade, and I only need the number we just texted you to reserve yours." },
    { scam: false, text: "This is the vet's. Milo has had a bad reaction, and the doctor wants to operate within the hour. Please ring us back on the clinic's number so we can go ahead." },
    { scam: false, text: "Hello, your library book is two weeks late. The charge is small, and you can pay at the desk whenever you next come in." },
    { scam: true, text: "I'm calling from the electricity office. A crew is on its way to cut your supply. Settle the balance with me now, by transfer, and I'll turn them around." },
    { scam: true, text: "Hi Auntie, I've lost my phone, so I'm using a friend's. I'm stuck and a bit embarrassed. Could you send something over tonight? Please don't tell Mum yet." },
    { scam: false, text: "It's the card company. We've declined a payment that looked odd, and your card is safe. Please ring the number on the back of it when you can. I won't ask you for anything now." },
  ],
  B: [
    { scam: false, text: "It's the school. Your grandson has bumped his head and should be seen today. Please come to the front office, or ring the school's number and ask for the nurse." },
    { scam: true, text: "This is the tax office, with good news. You're owed a refund. Stay on the line and open the app I'll describe, so I can put it through for you on your screen." },
    { scam: true, text: "I'm with the courier. Your parcel is held for a tiny fee, less than a coffee. Read me your card details and it's on the van this afternoon." },
    { scam: false, text: "Hello, I'm calling from the dentist. We need to move your Tuesday appointment. Ring reception when it suits you, and they'll find another time." },
    { scam: true, text: "We're the fraud team, and we think someone at your branch is involved. Please move your savings to a protected account, and don't mention it at the counter." },
    { scam: false, text: "This is the water company. We're turning off the water in your street in an hour, for an urgent repair. You don't need to do anything. The details are on your last bill." },
  ],
};

export function mark(half: Excerpt[], saidScam: boolean[]) {
  const right = (scam: boolean) => half.filter((e, i) => e.scam === scam && saidScam[i] === scam).length;
  return { scams: right(true), genuine: right(false) };
}
