# Changelog

What changed on the page, newest day first. One line per commit, written for
someone who visited the day before.

## 2027-01-02

- The card's fourth fact is no longer labelled "Sun" while counting something else. It says "Space weather", and the count fits on one line instead of breaking across three under a label that did not name it.

- The line under the facts says what a notice is and who posts them, so "86 notices" is a number with a meaning rather than a number with a source.

- The facts stop gluing NASA's "five miles a second" to the reading's own speed with an "about" between them. They are 600 km/h apart, and each now carries the name of whoever says it.

- The headline's second line follows the clock: "all morning", "all afternoon", "all evening", "all night". It said "all night" at nine in the morning. A moment in a link uses the hour it was taken, in the past tense.

- The clock and the length on a pass line come from the same rounded minute, so "7:54 to 8:00 PM, 6 min 40 s long" cannot happen: the line reads "7:54 to 8:01 PM, 7 min long" and adds up.

- The picture takes its clock and its length from that same rounding, so a picture on a phone outside agrees with the line it was made from.

- The time above 30° is counted in whole minutes, the way the picture counts it, instead of "about 3 min 30 s" after the word "about".

- The artwork no longer shows a title made of the caption's own opening words: the caption alone, in NASA's words, then where and when it was taken.

## 2027-01-01

- The pass block says how much of the pass is worth standing outside for: "About 4 min of it is above 30°", from the track the chart is drawn from, weighted by the time between samples rather than by how many samples there are.

- The chart draws that line: a dashed ring at 30° up, so the number in the sentence has a place on the drawing, and the caption says which ring it is.

- The picture says it too. A picture taken outside is where that number is worth most.

- The time above a height lives with the pass data, where the track is made, rather than in the block that draws it.

- The drawing's description counts the same time the sentence does, for a reader who cannot see the chart.

- A check holds the thirty-degree ring at the radius the projection gives it.

- The picture's own tests hold the thirty-degree line too.

## 2026-12-31

- The pass block draws the pass across the sky: a chart looking straight up, the horizon as the ring, north up and east right, the pass drawn from the samples the finder recorded, and a dot where it is highest. The sentence above it says the same thing in words, and the drawing carries that sentence as its own description for a reader who cannot see it.

- A pass now carries the way it crosses the sky, from the horizon up and back, in a dozen or so points: the two ends alone could not be drawn as a curve.

- The chart shows which way the pass travels: an arrowhead at the end it sets at, so the line is a direction and not only a shape.

- The chart is a signpost, so it is small: at 220 pixels it pushed the city line and the controls off the first screen of the block, and it is 176 now.

- The chart's compass letters are drawn at a size that survives being shrunk: the drawing is made at 220 and shown at 176, so a 12 became a 9.6.

- The chart's caption explains the arrow too, not only the dot.

- The chart's projection is one function, with the four directions tested: north at the top, east on the right, overhead in the middle, and an elevation off the scale held at the edge.

- A check holds the arrow on the chart, and one holds the drawing and its description.

- The readme's file table says the block draws the sky.

## 2026-12-30

- A pass now records where it comes up and where it goes down, from the same samples that give its peak: the highest point alone does not tell a reader standing outside which way to face at the start.

- The block says which way the pass comes up and goes down: "It comes up in the north-north-east and goes down in the north-east."

- The picture says the same thing, and how long the pass lasts. A picture taken outside is where the duration and the direction matter most.

- The picture says "highest in the east", the way the block says it, not "to the east": one phrase for one fact, on the page and off it.

- The picture's facts line is measured and set smaller until it fits beside the map. The duration made it long enough to run into the map at a fixed size.

- The picture says highest once, not twice in one line: "highest at 10:07 PM in the east", not "highest at 10:07 PM · highest in the east".

- A pass that lasts whole minutes says "7 min", not "7 min 0 s".

- The picture's new lines are held by its own tests.

## 2026-12-29

- The kept diary can be saved as one text file. The pages live in this browser and nowhere else, which is the promise and the catch: clearing browser data loses them. "Save the pages as a file" writes them out here, newest first, with the day each was written, and nothing is uploaded to make it.

- The diary file names the day it was made, like the postcard and the pass picture: `voices-of-cosmos-diary-2026-12-29.txt`.

- Saving the diary says so, under the button that saved it, rather than leaving the visitor to wonder where the file went.

- The saved word is announced. The note is a live region that is empty when there is nothing to say, not a hidden element: a hidden one is out of the accessibility tree, so text appearing in it is never read out.

- The diary note says where a saved file is made, next to the button that saves it: "a file you save is made here rather than on a server".

- A kept moment offers no save-a-file button for a diary it is not showing.

- The readme says how the kept diary gets out of the browser.

## 2026-12-28

- The strip counts the days to a pass the way the block says them: "6 days away", not "in 6 days". The same count sat in two phrases on one screen.

- The picture's day to come back on names its year when the year changes. A pass on 1 January is worked out again on 31 December, and "Fri 1 January" alone on a kept picture leaves the reader to work out which one.

- The passes listed and the passes counted have to add up: the working-out says how many are visible, the list shows three and a line says how many more, and a check now requires the three numbers to agree.

- The date a come-back line names takes the clock as an argument, so the rule that puts a year on it can be tested without waiting for a year to turn. Two tests cover it, one on each side of the boundary.

- The live region is the answer, not the whole block. Announcing the section read out the working-out, the place controls and the basis note as well, every time a city changed.

- A check holds the year on a kept moment's stamp: a moment kept in 2025 and opened in 2026 says 2025.

- The picture's come-back year rule is held by its own test.

- The readme says why the browser check pins the page's clock: a stub element set with a fixed epoch drifts out of its scenario as the calendar moves.

## 2026-12-27

- The browser check pins the page's clock. The stub element set has a fixed epoch, so its passes move as the calendar moves: on 27 December the same stub that had nothing visible from Bengaluru had a pass in the window, and two checks that depend on that scenario went red with the page unchanged. The clock is set a day after the element set was written down, which is the situation the stub describes.

- The landing script refuses to commit nothing. Twice a changelog edit failed on a bad anchor, the script ran anyway and an empty commit went out with a green gate; it now stops with "nothing to commit" unless the push is a deliberate deploy retry.

- The pass picture's date carries its year, because a picture is kept and read a year later.

- The picture's coordinates say which side of the equator and of the meridian the pass is on: "13.0° N, 77.6° E", like the card's stamp, not a bare pair of numbers.

- The list says how many visible passes it is not showing, as a line under the rows: "and 3 more in the next ten days." The working-out counted seven visible passes and the list showed four, on one screen.

- The picture button sits with the pass it saves. Under three other passes it read as though it saved the list.

- A pass in another year says which year, on the strip and in the block. On 27 December a pass on 4 January read as next week.

- A kept moment from another year says which year it was kept. The card's stamp is the one that can be read a year later.

## 2026-12-26

- The strip's pass line is the way to the pass block. It names the next pass at the top of the page and the block that answers it sits below the card, the facts and the photographs on a phone, so the line is a link now: a tap or a keyboard press scrolls there and puts the focus on the block. It is a link when it has a pass in it, and when no pass is visible too, because "none you could see" is still a question the block answers.

- The strip's pass line is only a link while it has a pass in it. In a kept moment the line is empty, and an empty span with a role and a tab stop is a link a keyboard reader lands on and hears nothing from.

- A pass past the ten-day window names the day to come back on, like one inside it. The case that needed it most was the one without it: the look-ahead sentence told the reader to come back nearer the day and left them to work out which day.

- The look-ahead window is written in words, like the ten-day one: "in the next forty days either", not "40 days".

- The page's description mentions the third thing it does: working out when you can see the station from where you are. The description had two of the three.

- The pass picture carries the day worth working it out again on. A picture is kept and read on another day, and the advice to come back nearer the day was only on the page it was made from.

- The picture's honesty block ends where it ended, with room for a third line. A third line landed 22 pixels above the line below it, close enough to read as one paragraph.

## 2026-12-25

- The readme says what the browser check now covers: the city link end to end, and the rule that a device location never reaches a link.

- The day worth coming back on is one function with its own tests: three days out it says which day, two days out it says nothing, and the boundary is a named number rather than a comparison buried in the drawing code.

- The crew line says "altogether" rather than "in all", which read like a total pulled from a table.

- The working-out says where a place comes from when it came from a link: the city is "in the link, not in this browser", rather than leaving the note claiming every city is kept in the browser.

- The crew line ends its first sentence before it counts the people in space: "7 people are on the station right now. 10 people are in space in all" was run together as "right now 10 people".

- Every pass in the list says how long it lasts, like the one above it. The block claims the rows are the same shape so they can be compared, and a row without the duration could not be compared on the thing that decides whether it is worth going out for.

- The lap names its oceans with an article and ends its list with "and": "crosses the Atlantic Ocean, the Indian Ocean, Asia and the Pacific Ocean", not a comma-separated field of names.

- The length compares to a football field by four feet, which is what 356 against 360 is. It said "one yard short", which is four feet.

- The readme describes the link that comes back to a city, and the rule that a device location is never in one.

## 2026-12-24

- A link never carries the coordinates of a device location. A place read from the device is where the person was standing, and a link is public, so the link names the nearest big city from the public list instead, and the control says which city before it is pressed: "Copy a link to Bengaluru, the nearest city". The clipboard, the address bar and the field a browser falls back to all carry the same city link, and the note says whose city it is and how far.

- The strip follows a place that was never stored. Using a location without keeping it left the block on "your location" and the strip on "Bengaluru (default city)", two places on one screen.

- The block does not call a device place the city the page starts with. "your location is the city this page starts with" was the default-city note, shown because nothing was stored.

- A link can name the city the passes are for: `#where=Delhi%2C%20IN@28.614,77.209,216`. The fragment never reaches a server, so the link is the record, and the block says plainly that the place came from the link and that nothing about it is saved.

- The strip names the city a link named instead of calling it "default city" over a block working out passes for it.

- A fresh reading leaves a city link in the address bar. The live card used to strip the whole fragment after its first fetch, which threw away the link the visitor had arrived with.

- A distant pass says which day is worth coming back on: "A pass this far out can still move. Come back on Wed 30 December and it is worked out again from whatever orbit is published then." Under three days it stays quiet.

- The pass block hands over a link that comes back to this place, and puts the same fragment in the address bar so a bookmark made then is the same link. When the browser will not copy it, the link goes into a field that selects itself.

- The location note arrives with the button it explains. It used to sit under the block from the first paint, explaining a "Use my location" button hidden inside a shut form.

- The ground below is in the dark, the way the card's LIGHT row says it, not "in night".

- The music heading says what it plays without praising it: "Listen to my position, turned into music".

- The working-out says ten days in the same words as the answer, and counts no visible passes as "none of them", not "0 of them".

## 2026-12-23

- The pass dates are written the way the page writes dates: "Sun 3 January, 7:53 PM" rather than "Sun, Jan 3, 7:53 PM" from the reader's locale. Only the clock follows the reader now.

- A pass that starts and ends in the same half of the day says it once: "7:53 to 8:00 PM", not "7:53 PM to 8:00 PM", and both halves when a pass crosses noon.

- The strip counts the days to a pass the way the pass block counts them. The same pass a week out was "in 6 days" on the strip, from rounded hours, and "7 days away" in the block, from the calendar.

- The strip names the day a pass falls on, not just the weekday: "Wed 30 December, 6:33 AM, in 7 days". A weekday alone six days out reads as this Wednesday.

- A failed city lookup says which city the block is still showing: "Could not find a place called zzzzqqq. Still showing Bengaluru."

- The photograph fills the screen with its name and credit. Opened big it showed the picture and a Close button, and the title and photographer stayed behind on the page the sheet was covering.

- The page uses one apostrophe: sixty-nine straight ones sat beside curly ones in sentences a line apart.

- The link preview wears the name the page wears: "voices of cosmos", lower case like the wordmark, not "Voices of Cosmos".

- The pass picture writes its date the way the page does: "Wednesday 30 December".

- The pass picture names the day the orbit was written down rather than how many hours ago: a picture is saved and read tomorrow, when "20 hours ago" is wrong.

## 2026-12-22

- The pass block names the city once. "Over Bengaluru." was hidden by the wrong condition the day before: it went away when a pass was found, which is the one case where the sentence above gives times and not a place, and stayed when nothing was visible, where it was the third mention of the city in four lines.

- The pass block scopes its "none" to the window it searched: "26 passes cross Bengaluru in the next ten days. None of them can be seen: each falls in daylight, or while the station is in the Earth's shadow." One sentence ran straight into "The first one you could see is Sun, Jan 3", so "none" could be read as the whole answer and the next line as a contradiction.

- The postcard writes its date the way the page does: "on 22 December 2026", not "on December 22, 2026" from the reader's locale.

- The postcard names where the space weather came from: "42 space weather notices from NOAA", the same as the card, because the picture travels without the page around it.

- The postcard's numbers line fits the card. Adding "from NOAA" pushed it past the edge and under the map, so the line is measured against the column and set smaller until it fits; no value can run off the picture now.

- The postcard does not call the numbers the station's own. They come from a tracking service and from NOAA: the footer of the picture says "one reading of the station, made into music and a diary entry".

- The library counts its photographs instead of typing the number: "Five photographs" was written into the sentence and would be wrong the day a sixth is added.

- The map explains its shading: the legend named the station's dot and the sun's star and said nothing about the shaded part of the world, which is night on the ground and a third of the picture on a phone.

- The footer stops ending a sentence in a possessive: "NASA's runs on a shared demo key" is "That feed runs on a shared demo key".

- The page for a cut link has a preview of its own: a cut link is the thing that gets pasted into a chat, and it was the one page on the site with no title, no picture and nothing but an address.

## 2026-12-21

- "Worth knowing about the station" is two groups now: what is worked out from this reading, and NASA's own figures, each under its own label. It was one running list with "worked out from this reading" in the middle of it, so the label sat over whatever came next - and what came next was sometimes NASA's numbers. The note at the bottom says where NASA's come from, and that the rest are worked out above.

- The crew list stopped saying it counted the days, seven times. Every row ended "counted from the launch date"; that is said once under the list now, with the reason the count is this page's rather than the file's: the file's own day counts are not reliable.

- The crew list writes its clock the way the card does: "Read at 8:18 PM", not "8:18 pm". Two clocks on one page in two cases read as two different times.

- The expedition line names the list before it leans on it: "Expedition 75, dated 25 July 2026 in the people-in-space list", rather than a relative clause pointing at a list the reader had not met.

- The Moon-and-back line is worked out here, not quoted. It said the station covers "about the distance from Earth to the Moon and back" in a day and carried NASA's name; fifteen and a half laps of 42,712 km is about 660,000 km against 769,000 for the round trip. It says the distance and sits with the other numbers worked out from the reading.

- The orbit player stops repeating the paragraph above it. Pressing "Play the whole lap" printed the region list and the daylight share again, word for word, around the fact that matters when the sound starts: the whole lap in 48 seconds.

- The diary hint says what a tap will actually do. With more than one page kept it said "tap to turn the page · page 1 of 3" from the first line, and four taps in a row turned lines while the hint said page. It says which line you are on, offers the page turn only on the last line of a page, and keeps the count beside it.

- The pass block stopped saying the city three times in four lines. With nothing visible in the window the sentence above already names it, so "Over Bengaluru." was the third mention; the line stays for the case it is for, when a pass is found and the sentence above gives times instead of a place.

- The card writes its date the way the rest of the page does: "on 20 December", not "on December 20" from the reader's locale, against a library that says 9 September 2026.

- The diary's date line follows the page too: "Monday, 21 December 2026".

- The photograph's credit stopped saying NASA twice: "NASA/Jessica Meir · the original at NASA", where the link used to read "at NASA" and leave a reader to guess it went anywhere.

## 2026-12-20

- The map's legend says where the pale star is: "the point the sun is straight overhead", not "the sun, straight overhead". On a map of the whole world a star could be read as the sun being overhead at the station, which is the one thing the line under it says is not the case.

- The orbit strip says out loud what it is showing. Its description was set on a plain element, where nothing reads it, and the section around it carried a fixed label, so a screen reader heard "One orbit of the station" and never the part that changes. The strip is a picture with a name now, and the name is the sentence printed under it: "One orbit of the station, 93 minutes. In the Earth's shadow until the lap ends, in 12 min."

- One number, one name. The player said "36 solar events are adding sparkles" about the same count the card calls space weather notices and the diary calls notices. It says space weather notices in all three places now, so a reader comparing them is not left wondering whether two numbers are being talked about.

- "Forget the pages kept here" stands down if you leave it alone. It has always asked twice, but once armed it stayed armed: a visitor who tapped it by accident and then went on reading came back to a button one tap from deleting the diary. It now returns to its own words after eight seconds, or the moment you tap anywhere else.

- The diary says when it has ended. On the last line the hint still said "tap for the next line · line 5 of 5", and the next tap went quietly back to line one: a line promising a turn that could not happen. It now says "line 5 of 5 · the last line, tap to start again", and on a diary with several pages "page 3 of 3, the last line · tap to start again".

- The card's Sun tile says what it is counting: "36 space weather notices from NOAA" instead of "36 notices from NOAA". A count with no noun left the visitor to guess, and this is the one number on the card that is NOAA's rather than NASA's, so the source stays in the line. The music mapping says it the same way.

- "The nearest city on the list" is now "the nearest big city". The list was two thousand cities over three hundred thousand people, cut down so the page stays small - a fact about the file, not about the place, and nothing on the page ever said which list it meant.

- The strip says which city it is talking about, and that the visitor did not pick it: "25 passes over Bengaluru (default city) in the next ten days, none you could see." It named a city a visitor in Lucknow has nothing to do with, and nothing said why. The pass block below says it once more next to the control that changes it: "Bengaluru is the city this page starts with. Change it if you are somewhere else."

- The line under the orbit says when the lap ends, not only that it does: "In the Earth's shadow until the lap ends, in 13 min". It said "until the lap ends" and stopped, which is a fact the visitor cannot use - the strip is the one thing on the page that knows how far through the lap the station is, and it was keeping it to itself.

- "How this is worked out" says which day the orbit was written down: "an element set written down on 18 December 2026, 33 hours ago", where it used to say only how long ago, counted from the moment the page loaded. The day is the thing a reader can check against the published element set, and it does not change when the block is rebuilt. The note also says plainly that a reboost is the bigger reason a date weeks out moves.

- The date past the ten-day window now says why it can move. It named a minute and a height as if they were settled; a pass a fortnight out is tentative for a reason the coarser search has nothing to do with - the orbit it is worked out from was written down on a given day, and the station is reboosted now and then, which moves every pass after it. It says which day that orbit was written down, how old it is, and to check again nearer the day. No error figure, because there is not one to quote.

- The line under a photograph carries that photograph's own altitude, converted from the miles NASA published in its caption: 423 km under the Pacific frame, 430 under the noctilucent clouds, 415 under the orbital sunset. It said "about 400 km up" for all five, which is 248 miles, and sat under captions that said 263, 267 and 258 - two numbers for one thing, disagreeing, on the same screen. (This went out inside the commit that stopped the frame going blank.)

- The page for a link that does not exist now works from the deep paths it was built for. Its stylesheet, its icon and its way back were written relative to the address, so a mangled link two folders deep asked for the stylesheet two folders deep, got this same page back, and showed it unstyled: white background, system font, and a link that returned to the same dead address. All three are written from the site root now, checked at /moment/xyz, where the stylesheet is a 404 relative to the page and a 200 from the root.

- Choosing a photograph is now said out loud, not only shown. The title, the caption and the picture all changed in silence for anyone using a screen reader. One line, read and not shown, says which photograph is in the frame: "Photograph 3 of 5: Noctilucent clouds pictured above far western Kazakhstan, taken 6 July 2026."

- The photographs in the strip are buttons again. Each one carried `role="listitem"` so the row could be a list, and that took the button role away with it: a screen reader announced "list item" and never said the photograph could be pressed. The row is a real list of real buttons now, and each still says which photograph it is.

- Tapping a photograph in the strip no longer empties the frame. Changing an image's source clears it until the new file arrives, so the frame went blank for most of a second - longer on a phone, where the file is bigger than the thumb that was tapped - and the words under it had already changed. The next photograph is now fetched out of sight and the frame keeps the one it has until the swap costs nothing. A tap that lands while the last one is still loading wins, and a photograph that never arrives still changes the frame rather than leaving the old one there for ever.

- The strip at the top says the count and stops: "26 passes over Bengaluru in the next ten days, none you could see." It used to carry the whole explanation for a week with no visible pass, and the pass block further down carried the same sentence word for word - one fact, said twice, with the strip's copy reading like a paragraph. The reason ("each one falls in daylight, or while the station is in the Earth's shadow") belongs where the detail is, and it is said once there now.

- "When can I see it?" now answers past its own window. When none of the passes in the next ten days can be seen, the block looks further ahead and names the first one that can: "The first one you could see is Sun, Jan 3, 7:53 PM to 8:00 PM, 15 days away. 78.7° high, highest in the south-east." It says the time is rougher than one this week, because the look ahead runs in one-minute steps rather than twenty-second ones. The search runs after the page is drawn, and not at all in a kept moment, where the block is hidden.

- "Read at 9:37 PM on December 19, your time · 6 s ago" broke after the number on a phone, leaving "s ago" alone on the next line - two halves of one fact, reading like a stray unit. The age is one piece now, and the dot travels with it, so the line breaks before "time" instead.

- The hidden-element sweep now proves it can still see. Before it trusts a clean result it plants a hidden element that is on screen - and has to beat the page's own `[hidden] { display: none !important }` rule to do it - then requires the sweep to name it. A sweep that quietly stopped measuring would have passed over the exact bug it was written for. It also counts a hidden element inside a hidden parent as gone, which is what a visitor sees, rather than naming every child of a closed panel.

## 2026-12-18

- The tab, the bookmark and the search result say what the page answers: "Where is the space station right now · voices of cosmos". They said "voices of cosmos", which is the name already written at the top of the page and not the question anyone typed. A kept moment still names its place: "Over Asia, kept · voices of cosmos".

- On a phone, a kept moment now puts the reading straight after the orbit strip, before the players: it is the thing someone sent you, and it was below the diary, the listen block and the orbit block, 1421 pixels down. Measured now at 707 with the players at 1916. On a laptop nothing moves: the reading keeps its own column, and the page puts it back if the window changes width.

- The diary is in the handwriting it was always meant to be in. The font file has been shipped since the beginning and never applied: the rule that declares it named its family with a variable, which is not something that rule allows, so the browser dropped it and the diary fell back to whatever the reader's system calls "cursive" - a serif, on most of them. Fixed, and the file now starts loading with the page instead of after the stylesheet.

- The site stopped shipping a font it never used: 22 KB of Lora italic and its licence sat in the published folder with nothing referring to them. The page's type system is a grotesk, a monospace and the handwriting, and Lora was none of them.

- The diary says how long the entry is: "tap for the next line · line 1 of 5". With one page there was no way to know how many taps the page would take before it ended, which matters most in a kept moment, where there is only ever one page.

- A link that arrives mangled now lands on the site's own page instead of GitHub's 404: the same wordmark, one line saying there is no page at that address, and a way back to the station. It is the other half of the cut-link message: one covers a moment cut short inside the link, this one covers a link cut short before it.

- A kept moment says where it lives: "The moment is in the link itself, and this is the only copy of it." There is no server holding one, so a reader who wants to keep the moment needs to know that the link is the whole of it.

- The players say out loud what they are doing. Their state line lived in a block that is not a live region, so a screen reader that pressed Play heard nothing change; it is announced now, for the moment and for the lap.

## 2026-12-17

- A kept moment says what it is before anything else loads. On a phone the reading column comes after the diary and the players, so the one sentence saying "nothing here is live" sat a screen and a half down, and a cold visitor's first screen looked live: the headline, the strip, a button offering right now. The banner is now the first thing under the wordmark on a phone, above the headline, where a shared link is opened. On a laptop it stays at the top of the reading column. The page's own ask button goes in a kept moment, so there is one way back to now instead of two.

- The card in a kept moment no longer counts. It said "Read at 05:30 PM on December 15, your time · 61 s ago", and four seconds later "· 65 s ago": a live counter on the page that says nothing here is live, and two jobs in one line. The age is gone in a kept moment; the line says when it was read and stops there.

- The footer begins "The numbers come from Where the ISS at?" instead of "Live numbers from". It was describing the sources, but on a page whose banner says nothing here is live, the first word was doing the opposite.

- The headline in a kept moment is about then: "There was a small house above your head. It had been moving all night." Same voice, same rhythm, and the present-tense claim is gone, which mattered most because it is the largest type on a page that says nothing here is live.

- In a kept moment the sound comes before the diary: someone who sends a link wants you to hear the piece, so its block sits above the page the station wrote. On the live page the diary stays first, because that page is about what the station wrote today.

- The kept line reads "Kept at 5:30 PM", not "05:30 PM". The leading zero belongs on a clock face, not in a sentence, and it was the first number a reader meets on a shared link.

- The diary hint under a single page says "tap for the next line · the only page so far", because with one page a tap moves to the next line, not to another page. It was promising a turn that could not happen, in a kept moment where there is only ever one page.

- The browser check now reads the files a shared link offers, not just the buttons: it presses "Save it as a picture" on a kept moment and checks the PNG that arrives (1.0 MB, a real PNG header), then presses "Save it as a .wav" inside the player and checks the sound that arrives (5.5 MB, RIFF/WAVE). Both are caught in the page rather than written to disk, so the check stays offline.

- The picture and the sound a moment saves are named after the moment, not after the day you saved them: a kept moment from the 15th now downloads as voices-of-cosmos-2025-12-15.png and space-music-2025-12-15.wav. The date in the name is the only thing in the file that says which moment it is.

- The postcard says which clock its time is on: "read at 5:30 PM GMT+5:30 on December 15, 2025". A bare "5:30 PM" on a picture someone sent you is a time in a place you cannot know, and the postcard is the part of this page that travels furthest from it.

## 2026-12-16

- The check now measures every element the page marks hidden instead of trusting the attribute: at phone and laptop width, on the live page and in a kept moment, and again after the crew list is opened and shut. It names what it finds, with the box it occupies and the words it is showing. With the rule that makes hiding work taken out, it finds the dead ask button and a second one beside it ("Live from the station", 345 by 17) that nobody had noticed.

- A moment link that arrived cut short now says so. Chat apps break long links, and half a moment used to fall back to the live reading without a word, so the person who opened it saw a card labelled "Right now" and had no way to tell that the moment they were sent was gone. One line above the card now says it was cut short, that this is the station right now, and that the card below will make a fresh link.

- When a browser will not let the page copy the link, the link arrives in a field that selects itself with one tap, and a line says why it is there. It used to be dumped as a paragraph of URL, which on a phone means long-pressing and dragging handles over a wall of text. The button also stops claiming it copied when it did not.

- A kept moment now shows the diary page that moment writes, under "What the ISS wrote about this moment", instead of whatever page the visitor's own diary happened to be on. It also stops writing the sender's reading into the visitor's diary: opening someone's link used to add a page for today, so a link someone sent you quietly filled your diary. The privacy line and the forget button stay with the visitor's own diary, where they belong.

- The orbit strip at the top of a kept moment is now that moment's lap, with the head where the station was, and no countdown. It used to be tonight's lap with a live "sunlight starts in 2 min" under it and the next visible pass named, which is the one thing a page that says "nothing here is live" should not be doing.

- The pass finder stays out of a kept moment too. It counts down to a pass from a city the visitor picked, which is about tonight, and it was sitting under a page that says nothing here is live. Same rule as the crew list, said in the same place.

- The Sun row on the card says "1 notice from NOAA" instead of "1 notice". It is the only number on the card that is not NASA's own, and a count with no noun and no source is the kind of number a reader has to take on trust. The rulebook row says the same thing.

- The line under the map in a kept moment says the star is where the Sun was overhead at that moment, not "right now". The map's own tooltip drops the tense altogether, since a map is drawn for one timestamp and cannot know which.

- The kept line says whose clock the time is on: "Kept at 05:30 PM on December 15, your time." A moment over the Pacific read in India was showing the reader's own clock with nothing saying so, which reads as a time over the Pacific.

- "Ask for right now" on a kept moment now puts the reader at the reading it fetched, not back at the top of the page. The button that was pressed disappears when the moment is replaced, so a keyboard or a screen reader was left on nothing; focus now lands on the place name of the new reading.

## 2026-12-15

- The page is checked the way a visitor meets it before anything is published. A browser opens the page, presses "Copy a link to this moment", and opens the link it made in a browser that has never been to the page; the check then requires the kept banner, the same reading in the same place, and a listen control that makes sound and plays the same piece. It fails on any page error, on a live camera inside a kept moment, and on a crew list claiming to be about now. The station and NASA are stubbed, so a quiet feed cannot make it fail. This is the check that was missing when every unit test was green and every shared link was dead.

- Nothing publishes until those checks pass. The Pages workflow runs the unit tests and then that browser round trip, and only a page that passes both is uploaded.

- The page no longer ships its own test file. What publishes is a staged copy of the page with the checks left out, and the browser check serves that same copy, so the thing that was checked and the thing that was uploaded are the same.

- The ask button no longer sits under the pass line saying "Asking the station..." after the station has answered. It was hidden with an attribute the page's own stylesheet overrode, so hidden meant nothing on the elements that set their own display: every visitor got a dead pill where a button used to be. Hidden now means hidden everywhere, which also closes the gap a kept moment left where the crew list goes.

- The card says what it actually does instead of inviting a tap that is not there: it asks the station again every forty-five seconds, and the dot keeps moving between answers. A kept moment says the opposite, because nothing in it is asking.

- The browser check looks at what a person can see, not only at what is in the page: the ask button has to be gone once the reading is there, and a kept moment has to leave no gap where the crew list was. The first one fails on the old stylesheet, which is how the dead pill was found.

## 2026-12-14

- Shared moments work again. Opening a kept link threw and rendered nothing at all, so every "Copy a link to this moment" link the page had ever handed out was dead; the saved path returned a different shape than the page read, and the exception took the rest of the page with it.

- A kept moment no longer carries today's crew list. Everything else in it is the moment someone kept; a list of who is up there now was the one thing that was not.

- The share preview is the card the page draws: 1200 by 630, with the reading on it, so a link pasted into a chat looks like the page instead of a blank frame.

- The page can be kept on a home screen: a manifest, a name, the sky's own colours, and an icon drawn from the same sky rather than a screenshot.

- When the station is not answering, the card says which feed failed, what is missing because of it, and offers to ask again, instead of an empty card.

- The crew list says where each of them is from, beside the days each has been up there.

- The diary says it keeps one page a day, and that clearing browser data takes it away. Said next to the pages, not in a footer.

- The robot check is named before it happens to someone: if NASA's image search refuses, the block says so in a sentence rather than going quiet.

- The diary sheet is a dialog now: the keyboard goes into it, the rest of the page goes quiet for a screen reader, and Escape closes it.

- The photographs are fetched at the size they are shown rather than the size they were saved, which takes a phone's library from about 1.4 MB to about a third of that.

## 2026-12-13

- Two status lines said two things at once. The light line under the orbit strip now says which fact it is about ("sunlight starts in 43 min", "in the Earth's shadow until the lap ends"), and the pass line gives the count: 26 passes cross the city in ten days and none can be seen, because each one falls in daylight or while the station is in shadow.

- The page says why it needs JavaScript, the footer points at the code, the player stops saying "playing" when the piece has ended, the lap says when it is over, the line on the map says what it is, the crew list can be read again without reloading, arrow keys walk the photograph strip, and there is a way past the front of the page for keyboard readers.

## 2026-12-12

- The diary says which page you are on, tells a screen reader when it turns, and can be forgotten with one button that asks once.
- The crew list says how long each of them has been up there, which expedition it is, and who it leaves out.
- The pass block shows the next few passes, not just the one, and says which way to face.
- The orbit says what it will cross before you press play, and the waveform holds still for anyone who asked for less motion.
- The page says what it actually keeps, beside the thing that keeps it.

## 2026-12-11 (late)

- The station's own camera is on the card now, live from NASA, in a slot that is the same size whether the player has arrived or not, so nothing on the page jumps. On a laptop it starts by itself, muted; on a phone on mobile data nothing loads until it is tapped. Above the picture, before anyone can mistake it for a broken page, it says that the view goes dark whenever the station is over the night side, about half of every ninety minutes, because that is what a camera on the outside of a spacecraft sees. If the player will not start or NASA moves the stream, the slot says so and the photograph below it stays where it is. The map keeps updating every forty-five seconds throughout; nothing on the page ever asks to be refreshed.

## 2026-12-11 (night)

- The saved postcard looks like a card from this project now. Three depths of stars instead of one flat scatter, a warm glow placed where the Sun is actually overhead on the ground below at that moment, a vignette so the words sit in the calm part and the corners fall away, and a hairline frame so it reads as an object rather than a screenshot. The position and the reading time it already carried are still there, in the same line.

- The pass block has real buttons: "Save this pass as a picture" is the filled one, full width on a phone and 52 pixels tall, with "Find it" and "Use my location" as glass beside it. And a regression I caused and then caught: when the buttons went glass I replaced a block of the stylesheet that also held the primary and quiet rules, so for about ten minutes the live page had three glass buttons of equal weight and nothing read as the main action. Restored, and checked on the pass button and on the card's own.

- The NASA photographs left the card and became a library of their own, headed "Some artworks I (ISS) have clicked.": the frame you pick shown large with the crew's own words, the day it was taken and NASA's credit at a readable size, and the rest of the five-frame set as a strip underneath. Tapping a frame changes the big one; tapping the big one opens it full screen. It is under the reading, in its own block, because the live camera is what the card is for now.

- The camera's slot has a photograph under it now: one the crew actually took, with the label and the play mark over it. The player sits on top of that, so a blocked, slow or bot-checked player leaves a real picture of the station's view rather than a black rectangle, and the sentence above it already explains why the view can be dark.

- The diary is a priority block now, not a footnote under the reading. It sits in the left column under the ask button, headed "Look what the ISS wrote in its diary today!", and its page is glass: the sky reads through it and the writing is white on the film. Measured against the pixels actually behind the writing, at both widths: 9.33 to 9.55 to 1 at the worst point of the text, 16 to 17 for the heading, against a 4.5 line. The full page inside the Read tab is still paper: the block is what he meets first, and the paper is the artifact behind it.

- The buttons are glass now: a thin pane over the sky with a light edge, a sheen along the top, and a shadow that lifts them off the page. They lift a little on hover, press down when tapped, and hold still for anyone who asked for less motion. Nothing about them depends on hover: the edge, the radius and the fill already say they are controls, and the primary is the only filled one on the card. Measured against the actual pixels behind the labels: 4.74, 4.95 and 5.10 to 1, all above the 4.5 line for their size.

- On a laptop the page is two columns instead of a phone column with two empty margins: the words on the left, held in place while the reading scrolls past them on the right, then the diary and the tabs across the full width underneath. Nothing was added to fill the space; the width is used for what was already on the page. On a phone nothing changes at all: the wrapper the words sit in disappears there, so the page lays out exactly as it did.

- The camera's sentence now agrees with the card instead of guessing. It used to say the view goes dark on the night side while the card, four lines later, said the ground below was in daylight. Now it reads the same light the card reads: in sunlight it says a dark frame means NASA's camera is not running; in the Earth's shadow it says the view can be dark until the station comes back into the sun; and with no light reading it says either cause without choosing. Also, the ambient control is "Follow the station for a minute" now, because it moves the dot and draws the line it walked, and it is not the cameras.

- The live camera is the card's picture now, and the NASA photograph has moved below the numbers into the place an extra belongs: still full width on a phone, a wide strip rather than a headline image, still tappable to open full screen, still carrying the day it was taken and NASA's credit. Where the station is, what it is seeing right now, what it saw on the day the photograph was taken, in that order.

- The page has a sky now, instead of a gradient: three fields of stars at different distances, the far ones small and faint and slow, the near ones larger, brighter and quicker, so there is something in front of something. Nothing twinkles. The drift follows the station's own speed, so a faster station is a faster sky, and a warm glow sits where the Sun is actually overhead on the ground below, from the same reading the card shows. It is painted on a layer pinned to the window, which also ends the seam that used to cut across the page a screenful down. The stars fade out behind the column the words sit in, and every line of text was measured against the actual pixels behind it: the worst case is 4.95 to 1, most are between 6.5 and 17 to 1.

## 2026-12-11 (evening)

- The map and the photograph stopped competing for the width of the card. They sit one under the other, each at the full width of the card, in the order they answer a question: the map says where the station is, the photograph says what it saw. The map is twice the size it was; the photograph is 4:3 on a phone and 16:9 on a laptop. The caption, the credit and the note that it is not live all sit directly under the picture now, instead of in a narrow column beside a small map, which is what left the empty space.

- Both of them open. Tap the map or the photograph and it fills the screen; tap outside it, or press Escape, and it goes back. The photographs are 1280 pixels wide now instead of 640, so the enlarged one is still sharp, and the map is drawn from vector shapes, so it is sharp at any size. The enlarged picture keeps its caption and credit under it, because a picture gets passed around without the page it came from.

## 2026-12-11 (early)

## 2026-12-11 (morning)

- The pass countdown is one phrase and it stays one phrase: "in 12 h 30 min" either fits on the line or moves to the next line whole, so a unit is never left stranded at the end of a line.

- Two things on the page now move for a reason. When the station has moved somewhere else, the name of the place settles into view once instead of swapping silently. And the next visible pass counts itself down: "Sat 4:45 AM, in 12 h 33 min", a minute at a time, until it is close enough to say "in a minute", then "now". Both stop when there is nothing to say: a pass more than a day away is named by its day, and a place that has not changed does not move.

- The page has one type scale now: seven sizes, from a label to the headline, and nothing on it uses a size that is not one of those. Before this there were seventeen, most of them a hundredth of a rem apart, which is why the page read as a dashboard rather than as a page. The spacing follows one rhythm as well, and the blocks group themselves: the masthead sits with the headline, the headline with its lede, and the breaks between sections are the only large gaps on the page.

- The card now carries a photograph the crew actually took from the station, beside the map: the picture, NASA's own caption, the day it was taken, and who took it. Another one is one tap away. It is not a live picture and it says so - the newest photograph NASA lists can be months old - and the caption keeps the crew's words rather than replacing them with mine. The search runs against NASA's image library, which also holds crew portraits, insignia and launch shots; those are filtered out before anything reaches the page, so only views of Earth from orbit get through.

- The next pass can be kept as a picture. "Save this pass as a picture" draws a 1200 by 630 card: the city it is for in the largest type on the image, the day and the window, how high it gets and at what minute, which way to face, and the city marked on its own corner of the world. The line underneath says it is a prediction and how old the orbit behind it is, because a picture outlives the page it came from and will still be passed around when the pass is long gone. The city is on the image for the same reason: a pass is only visible from somewhere.

- The backup feeds are treated as backups. An element set is held for ten minutes from the station's own feed and two hours from Celestrak, which is as often as Celestrak publishes one; two callers at once share one request; and a source that answers with an error or an empty body is left alone for half an hour instead of being asked again on every refresh. A set that will not propagate now sends the chain on to the next source rather than ending it.

- The dot sits on the real ground now, when NASA has a picture of it: a daily true-colour image of the whole world, placed where those latitudes belong on the map, with the drawn coastlines kept as a faint outline. One line says which day the picture is from, because it is never live, and if no image loads the map stays the clean drawing it was.

- The numbers now come through a chain instead of one feed. Position: the station's own feed, then the orbit data that feed publishes propagated here with SGP4, then Celestrak's copy of the same data propagated the same way. When a later link answers, the card says so and how old the orbit data is, and works the station's light out from it rather than guessing. Space weather asks NOAA's Space Weather Prediction Center first, because it needs no key, and falls back to NASA's DONKI feed.

- The card says which city the station is near, with the distance: "Near Bengaluru, 67 km away." Over open water it says so and gives the nearest city and how far: "Open water: the nearest city on the list is Honolulu, 2,519 km away." The names come from GeoNames, cut to the two thousand cities over three hundred thousand people, so the page says "the nearest city on the list" rather than pretending to know every village.

- Every rule that turns the reading into the piece is on the page now, under Listen: nine rules, each one showing the reading it uses, that reading's value right now, the mapping, what came out of it, and why it exists. Each is labelled either "from the reading" or "a choice", because the numbers are measured and the music is not. One rule was removed while writing this: a small brightness lift for high latitudes that had no reason behind it.

- The wait for the station is a card holding its shape instead of a bare line: the map, the placeholders where the numbers will land, and a sentence saying what it is waiting for and that nothing is guessed. If the station does not answer, the card says which feed failed and offers to ask again, instead of showing nothing.

- "Watch it live" is back as its own thing to press, next to the map that already moves on its own. A minute of it closes in on the map, asks the station every three seconds, counts the seconds and the kilometres, and leaves the line it drew. "Back to the whole world" puts the map back.

- The second dot on the map was the sun, and nothing said so. It is a pale star now, never a dot: the station is the only warm round thing on the map. Tap it, or hover, and it says "the sun, overhead here", and one line under the map names both.

- The whole-orbit piece has a picture that runs with it: the lap drawn on the world, warm where the station is in daylight, pale where it is in the shadow, with the dot moved by the sound rather than the clock. Every change in the music is a diamond on the track before the dot reaches it, the next one glows, and when the dot arrives a few words say why - a new region, daylight, or the latitude turning. Pausing the sound stops the dot. The track is worked out from the reading, and the page says so.

- The map keeps moving on its own now. The station does not stop between readings, so the dot is carried forward along its own track, and it leaves a short trail of where it has been since you opened the page. "Watch it move for a minute" is gone because there is nothing left to start.

- The three action buttons are one card with three tabs now - Read, Listen, Orbit - so the page asks one question at a time and the live reading above never moves out from under you. A tab that is still making sound shows a small dot, and opening one player stops the other instead of playing both at once.

- One orbit is now the spine of the page: a strip between the opening lines and the reading, warm where the station is in sunlight and dim where it is in the Earth's shadow, a head that is where the station is at this second, the next visible pass marked on it, and a line under it saying what the head is standing in and when that changes.
- A line of the diary sits under the reading, on ruled paper, in the handwriting face. Tap it and it turns to the next line, then the next page.

- The page is live at first paint: it asks the station as soon as it opens, and refreshes every forty-five seconds with the numbers rolling to the new value. The ask button is gone once the reading is on screen; it comes back as "Try again" only if the station does not answer.
- The sun line no longer claims the station is in shadow when only the ground is dark: it says what the ground is doing, keeps the station's own light from its reading, and when the two look like a contradiction it says which is which.

- The whole-orbit player can be paused and resumed: the button says Pause the orbit, then Resume the orbit, the clock and the playhead stop where the sound stopped, and the note says "paused at 0:12 of 0:48". Stopping is its own control now. The thirty-second piece behaves the same way.

## 2026-12-10 (evening, third round from Arav - the page learns to move)

- The height and speed travel from the old reading to the new one instead of jumping, so watching the station shows the change.
- The diary page is laid down like paper: it arrives a little turned and settles flat, once, and the text never moves again after that.
- The orbit has a picture: a strip of bands, one per chapter, pale where the station is in the Earth's shadow, with a playhead that crosses it in step with the music.
- The map has corner marks like an instrument, the figures are set in a face where every digit is the same width, and a ring fires once on the dot when a new reading lands. Next to the timestamp, the reading says how old it is, counting.
- All of it honours the system's reduce-motion setting: with that on, every change lands at once and nothing travels.

- New block: "When can I see it?" - the next pass you can actually see, worked out from the last published element set with SGP4. Bengaluru by default, any city you name, or your location if you allow it. Says how high it gets, how long it lasts, how old the orbit data is, and how many passes it looked at.
- The diary accumulates: one page a day, kept in the browser, scrollable back through the days. The page says plainly that the pages live in this browser only.
- The facts pane folds away behind one line, and the city box only appears when you ask to change the city, so the page is shorter than it was.
- The piece is set to carry on a phone speaker: measured -14.8 to -14.0 LUFS with the peak near 0.8, plus a lift at 2.4 kHz where the melody lives, because a phone speaker has almost no bottom end. Under the meter, one line says why a passage is soft - night side, quiet space weather, near the slow end of its speed.
- New action: "Hear a whole orbit" - one 92-minute lap compressed to 48 seconds, eight chapters, each in the key of the part of the world the station is crossing, brighter in daylight than in eclipse.
- The diary is set in Kalam instead of Caveat: same paper, sturdier strokes, and it holds up at phone size. Caveat read thin and small there.
- The piece is loud now: measured at about -27 LUFS before, about -17 LUFS after, peak 0.65 with room to spare. A level meter runs while it plays, and a browser that refuses the first tap gets a Tap to play button instead of silence.
- (afternoon, from Arav's feedback)

- The diary now looks like a diary: a page of ruled paper with the entry written in a handwriting face, dated and headed with the place it was written over.
- A facts pane: how long one lap takes and how many laps a day (worked out from the reading), plus NASA figures with the source named.
- Watching the station now actually looks like watching: the map closes in on the region, the dot glides between readings instead of jumping every three seconds, and it leaves a line behind.
- The sound now starts on a phone: the audio context is resumed inside the tap that asks for it, the piece is louder through a gentle limiter, and if a browser still refuses the page says so instead of sitting there silently. A counter shows the seconds playing.
- (earlier today)

- The answer now comes with a map: the station's dot on real coastlines, so "over Asia" has a picture next to it.
- The map now shades the half of the planet that is in the dark, with the Sun marked where it is overhead, and a line under the map says how high the Sun is over the station.
- The music holds up: the pad now sustains instead of sinking away, so the piece has a bed under it for the full thirty seconds. The waveform on the postcard shows the difference.
- The link now has a preview picture: paste it in a chat and you get a postcard of a real reading. Opening a kept moment renames the tab after the place.
- When NASA's shared demo key is out of requests, the card says "feed out of requests" and why, instead of showing "no word yet" for both a quiet Sun and a broken feed.
- "How these numbers became music" opens a five row table of the actual readings and what each one decided, so the music is not a black box.
- "Save it as a picture" draws a postcard of the moment (map, numbers, one diary line, the shape of the piece) and downloads it as a PNG. No account, nothing uploaded.
- Every reading now says when it was taken, and "Copy a link to this moment" puts the whole reading in a link. Whoever opens it sees the same place and hears the same piece, with no account and nothing stored on a server.
- "Watch it move for a minute": the page re-asks the station every three seconds and the dot crosses the map.
- "Over the Atlantic Ocean" instead of "Over Africa" when the station is over water: the page checks the coastlines before it names the place.
