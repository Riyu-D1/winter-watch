# Winter Watch — demo script (3–5 minutes)

Open the demo street ahead of time: `https://<your-app>/s/ELM-DEMO/coordinator`. Everything on Elm Street is fictional sample data and is labelled as such.

## 0:00 — The problem (30 seconds)

"During a cold snap or power cut, the people most at risk are often the ones nobody has heard from. Older neighbours, people living alone, someone whose heating has failed. A group chat gets noisy fast, and it is hard to know who has actually been checked on. Winter Watch is a simple way for one street to answer three questions: who is safe, who needs help, and who has not checked in yet."

## 0:30 — Start a power cut alert (30 seconds)

1. On the coordinator dashboard, point out the counters: 4 safe, 3 need help, 5 not checked in.
2. Click **Start power cut** in the Street alert panel. The active alert changes to "Power cut alert for Elm Street (demo)".

"This appears at the top of every neighbour's check-in page. The coordinator can switch it to cold snap or snow, or end it when things are back to normal."

## 1:00 — A resident asks for help (45 seconds)

1. Open `/s/ELM-DEMO` on a phone, or in a second browser window beside the coordinator screen.
2. Choose a household that has not checked in yet, for example **22 Elm Street**.
3. Tap the large **I need help** button.
4. Tick **Heating** and **A lift**, add a short note such as "No heating since this morning."
5. Tap **Send my request for help**. Show the confirmation and the "Your last answer" summary.

## 1:45 — It appears live on the coordinator's map (45 seconds)

Without refreshing the coordinator dashboard, point out that the home has moved from grey to red on the map, the "Need help" counter has gone up, and the request has moved to the top of the household list. Click the home to open its note.

"Residents can also tap I'm safe, or come back later and change their answer. Only the latest check-in counts. No account, no phone number."

If you are running without Supabase, keep both windows in the same browser profile: demo mode saves to the browser and syncs tabs with BroadcastChannel.

## 2:30 — Who has not checked in? (45 seconds)

1. Scroll the household list. Point out **Doreen Price** and **Tom & Jean Ellis**: both have the amber **Priority: check first** badge and are listed above other households that have not checked in.
2. Toggle **Mark priority** on another home to show how a coordinator flags someone who may need checking first.
3. Use **Assign volunteer** on a household to show the coordinator can send a named volunteer.

"Needs help always comes first. Then come priority households nobody has heard from, because those are the people we most want to knock for next."

## 3:15 — A volunteer takes the visit (45 seconds)

1. Switch to the **Volunteer** tab, or open `/s/ELM-DEMO/volunteer`.
2. Find **Priya Shah** or the request you just created. Type a volunteer name and click **I'll visit**.
3. The card shows "Volunteer on the way". Add an optional note such as "Knocked and checked the heating" and click **Mark visited**.
4. Switch back to the coordinator tab: the visit note is now shown on that household, updated live.

## 4:00 — Close: who it helps (30–45 seconds)

"Winter Watch helps three groups. Residents get two clear choices on any phone, in large text. Coordinators get one live picture of the street, so nobody is quietly missed. Volunteers get a short, ordered list of neighbours to check on. It is not an emergency service: in a life-threatening emergency, people should always call 999. It is the layer of neighbourly care around that."

If time allows, show `/prepare` and mention the practical cold snap checklist and the **Reset demo** button for running the demo again.

## Reset between demos

On `/s/ELM-DEMO/coordinator`, click **Reset demo** and confirm. The 12 fictional households, their statuses and the paired visits return to the starting state, and the alert is cleared. The button is only shown on the demo street.
