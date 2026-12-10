// Every rule that turns a reading into this piece of music, in one list.
//
// Two kinds of rule are in here and they are not the same kind of thing. A rule
// marked "reading" takes a number the station measured and does arithmetic on
// it: the number is a fact, the range it is squeezed into is a choice, and the
// choice is stated. A rule marked "choice" is a musical decision with a reason
// and no physical claim behind it. Saying which is which is the point of the
// page, so each row carries its own honesty label.

import { musicFor, regionPhrase, REGION_SCALES } from './cosmos.js';

const SCALE_NOTES = {
  peaceful: 'C D E G A C D E',
  mysterious: 'C D E♭ G A B♭ C D♯',
  cosmic: 'C E G B D F♯ A C',
  ethereal: 'C F G C D G A D',
};

const num = (value) => value.toLocaleString('en-US');
const range = (from, to, unit) => `${num(from)} to ${num(to)}${unit ? ` ${unit}` : ''}`;

/**
 * The full rulebook for one reading.
 *
 * Every row: the reading it uses, that reading's value now, the mapping, what
 * came out of it for this piece, why the rule exists, and whether the rule is
 * arithmetic on a measured number ("reading") or a musical decision ("choice").
 */
export function musicRules(iss, solarEvents = null) {
  const asked = Number.isFinite(solarEvents);
  const music = musicFor(iss, asked ? solarEvents : 0);
  const altitude = Number.isFinite(iss.altitude) ? iss.altitude : 418;
  const velocity = Number.isFinite(iss.velocity) ? iss.velocity : 27600;
  const notes = Math.max(1, Math.round(music.noteDensity * 12));
  const lightWord =
    iss.visibility === 'daylight' ? 'in daylight' : iss.visibility === 'eclipsed' ? 'in the dark' : 'light not reported';

  return [
    {
      rule: 'Height sets the octave',
      input: 'Height',
      value: `${altitude.toFixed(1)} km`,
      mapping: `${range(400, 430, 'km')} across ${range(3, 5, 'octaves')}, and the root moves in whole semitones only`,
      now: `octave ${music.baseOctave.toFixed(2)}, root ${noteName(music.notes[0])}`,
      why:
        'The height is the station\'s own measured altitude. Nothing about 421 km sounds like any particular note, so the band the station actually lives in is stretched over two octaves: the piece drifts as the orbit breathes instead of leaping.',
      basis: 'reading',
    },
    {
      rule: 'Speed sets the tempo',
      input: 'Speed',
      value: `${Math.round(velocity).toLocaleString('en-US')} km/h`,
      mapping: `${range(27400, 27800, 'km/h')} across ${range(56, 68, 'bpm')}`,
      now: `${music.tempo} bpm`,
      why:
        'A faster station reads as a faster piece. The speed barely moves over a lap, so the tempo barely moves either: the tempo is a slow drift, not a beat that jumps.',
      basis: 'reading',
    },
    {
      rule: 'Speed sets how many notes',
      input: 'Speed',
      value: `${Math.round(velocity).toLocaleString('en-US')} km/h`,
      mapping: `the same ${range(27400, 27800, 'km/h')} across ${range(0.3, 0.8, 'notes per beat')}`,
      now: `${notes} notes in half a minute`,
      why:
        'Two pieces from two different speeds should not only differ in tempo, they should differ in how busy they are. The melody is drawn at random from the scale, so the count is what you hear as density.',
      basis: 'reading',
    },
    {
      rule: 'Light sets the chord',
      input: 'Light',
      value: lightWord,
      mapping: 'daylight adds the seventh to the chord; dark leaves it out; anything else keeps the third and fifth',
      now:
        music.brightness > 0.7
          ? 'the seventh is in, so the chord is open and bright'
          : music.brightness < 0.5
            ? 'the seventh is out, so the chord is plain'
            : 'third and fifth only',
      why:
        'The station\'s own light is a real fact from its reading, and the seventh is the note that makes a chord feel open rather than closed. Daylit passes get it, night passes do not.',
      basis: 'reading',
    },
    {
      rule: 'Place sets the scale',
      input: 'Place',
      value: regionPhrase(music.region),
      mapping: 'each part of the world maps to one of four scales',
      now: `the ${music.scaleType} scale (${SCALE_NOTES[music.scaleType]})`,
      why:
        'This is the least scientific rule on the page and it says so: the four scales are moods I chose, one per kind of place, so a lap has four different colours in it. The place is measured; the mood is mine.',
      basis: 'choice',
    },
    {
      rule: 'Space weather sets the texture',
      input: 'Space weather',
      value: asked ? `${solarEvents} ${solarEvents === 1 ? 'notice' : 'notices'} in the last few days` : 'not asked',
      mapping: `${range(0, 10, 'notices')} across ${range(0.2, 0.9, 'texture')}`,
      now:
        !asked
          ? 'treated as quiet, because NASA did not answer'
          : music.complexity > 0.5
            ? 'a thicker harmony with sparkles above it'
            : 'a thin, plain texture',
      why:
        'Space weather is the only input on this page that is not about where the station is. When the Sun has been busy, the piece gets sparkles high above the chord; when it has been quiet, nothing is added.',
      basis: 'reading',
    },
    {
      rule: 'Texture sets the loudness',
      input: 'Space weather',
      value: asked ? `${solarEvents} ${solarEvents === 1 ? 'notice' : 'notices'}` : 'not asked',
      mapping: `texture across ${range(58, 88, 'of 127')}, then the whole piece is lifted to about -14 LUFS with the peak near 0.8`,
      now: `level ${music.volume} of 127 before the lift`,
      why:
        'Measured, not guessed: at the old level the piece sat near -27 LUFS and was almost inaudible on a phone speaker. The lift and the 2.4 kHz presence band are design choices made for a phone in a room, and they are the same for every piece so they never change what the reading sounds like.',
      basis: 'choice',
    },
    {
      rule: 'The same reading makes the same piece',
      input: 'The whole reading',
      value: 'seven numbers and a word',
      mapping: 'the random choices are seeded from the octave, tempo and root',
      now: 'this moment always sounds exactly like this',
      why:
        'A shared link has to sound like the moment it names, and a piece you liked has to be findable again. Nothing is recorded: the seed is computed from the numbers already in the link.',
      basis: 'reading',
    },
    {
      rule: 'A whole orbit is eight of these',
      input: 'The same reading, carried round the lap',
      value: 'one lap, worked out from this position',
      mapping: 'the lap is cut into eight chapters, each with its own place, light and latitude, six seconds each',
      now: 'eight chapters, forty-eight seconds',
      why:
        'The whole-orbit piece is not a second set of rules: it is the same rules run eight times round the lap the reading implies. That is why the key changes when the station crosses into a new part of the world.',
      basis: 'reading',
    },
  ];
}

/** MIDI number to the note name everyone reads. */
export function noteName(midi) {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** The scale table, for the rulebook's one table. */
export function scaleTable() {
  return Object.entries(REGION_SCALES).map(([place, scale]) => ({ place, scale }));
}
