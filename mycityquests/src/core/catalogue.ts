import type { AreaId, Quest } from './types';

export const AREAS: Record<AreaId, { name: string; blurb: string }> = {
  quayside: { name: 'Quayside', blurb: 'Bridges, chares and the river front.' },
  centre: { name: 'City centre', blurb: 'Grainger Town, the market and the cathedral.' },
  ouseburn: { name: 'Ouseburn', blurb: 'Street art and old industry along the burn.' },
  jesmond: { name: 'Jesmond', blurb: 'A wooded valley with a mill and a waterfall.' },
  moor: { name: 'Town Moor', blurb: 'Big skies and open grass by the city.' },
  gateshead: { name: 'Gateshead', blurb: 'The south bank, and the Angel beyond it.' },
  coast: { name: 'The coast', blurb: 'Tynemouth, Cullercoats and the sea.' },
};

const all: Quest['formats'] = ['solo', 'pair', 'squad'];
const cityWalk = 'Stay on public paths and take care crossing roads.';
const checkHours = 'Opening hours change. Check before you go.';

// DRAFT CONTENT. Someone who knows the city must walk each quest and check access,
// opening times and safety notes before real people are sent there. See docs/PRD.md.
export const QUESTS: Quest[] = [
  {
    id: 'vampire-rabbit', title: 'Find the Vampire Rabbit', area: 'centre', place: 'Behind St Nicholas Cathedral', mapQuery: 'Vampire Rabbit, Newcastle upon Tyne',
    summary: 'A red-clawed creature guards a doorway behind the cathedral. Go and look it in the eye.',
    steps: ['Start at the front of St Nicholas Cathedral.', 'Walk round to the lane behind it.', 'Find the ornate doorway and look up.'],
    cadence: 'daily', formats: all, interests: ['hidden', 'history'], minutes: 20, xp: 40,
    access: 'Pavements throughout, some uneven stone.', safety: cityWalk,
  },
  {
    id: 'grey-street-curve', title: 'Look up on Grey Street', area: 'centre', place: "Grey's Monument",
    summary: 'Walk the city’s famous curve slowly and notice what everyone hurries past.',
    steps: ["Start at Grey's Monument.", 'Walk down Grey Street past the Theatre Royal.', 'Spot three details above shop-front height.'],
    cadence: 'daily', formats: all, interests: ['history', 'views'], minutes: 25, xp: 40,
    access: 'Wide pavements on a steady downhill slope.', safety: cityWalk,
  },
  {
    id: 'central-arcade', title: 'Tiles of the Central Arcade', area: 'centre', place: 'Central Arcade',
    summary: 'Step out of the rain and into an Edwardian arcade lined with patterned tiles.',
    steps: ['Go in from Grainger Street, Market Street or Grey Street.', 'Follow the tiles all the way through.', 'Leave by a different door.'],
    cadence: 'daily', formats: all, interests: ['art', 'history'], minutes: 15, xp: 35,
    access: 'Level indoor floor.', safety: 'This is a working shopping arcade, so leave space for others.', when: checkHours,
  },
  {
    id: 'grainger-weigh-house', title: 'Brew in the Grainger Market', area: 'centre', place: 'Grainger Market',
    summary: 'Find the old Weigh House, then pick somewhere you have never tried for a brew or a bite.',
    steps: ['Find the Weigh House inside the market.', 'Walk every alley once before choosing.', 'Try one stall that is new to you.'],
    cadence: 'daily', days: [1, 2, 3, 4, 5, 6], formats: all, interests: ['food', 'history'], minutes: 40, xp: 50,
    access: 'Level indoor floor. It gets busy at lunchtime.', safety: 'Buying something is optional. Check allergens with the stall.', when: `Not Sundays. ${checkHours}`,
  },
  {
    id: 'three-chares', title: 'Three chares', area: 'quayside', place: 'Quayside, near the Guildhall', mapQuery: 'The Guildhall, Newcastle upon Tyne',
    summary: 'Chares are the narrow old lanes that run up from the river. Find three by name.',
    steps: ['Start by the Guildhall.', 'Follow the river front east and read the street signs.', 'Find three lanes with "Chare" in the name.'],
    cadence: 'daily', formats: all, interests: ['hidden', 'history'], minutes: 30, xp: 45,
    access: 'The river front is level. Some lanes are steep or stepped, and you can read the signs from the bottom.', safety: 'Best in daylight. Keep back from the water’s edge.',
  },
  {
    id: 'blinking-eye', title: 'Cross the Blinking Eye', area: 'gateshead', place: 'Gateshead Millennium Bridge',
    summary: 'Walk over the Millennium Bridge and back, and pick your favourite view from the middle.',
    steps: ['Cross from the Newcastle side.', 'Stop halfway and look both ways up the river.', 'Come back and see if your favourite changed.'],
    cadence: 'daily', formats: all, interests: ['views'], minutes: 20, xp: 40,
    access: 'Step-free, with a gentle slope.', safety: 'Cyclists share the bridge. Follow the barriers if it is about to open.',
  },
  {
    id: 'ouseburn-murals', title: 'Ouseburn mural hunt', area: 'ouseburn', place: 'Lower Ouseburn Valley', mapQuery: 'Ouseburn Valley, Newcastle upon Tyne',
    summary: 'The walls here change all the time. Find five pieces of street art and choose a winner.',
    steps: ['Start under Byker Bridge.', 'Follow the burn down towards the Tyne.', 'Find five murals and agree on the best one.'],
    cadence: 'daily', formats: all, interests: ['art', 'hidden'], minutes: 45, xp: 55,
    access: 'Cobbles and slopes in places.', safety: 'Best in daylight. Keep to the paths beside the water.',
  },
  {
    id: 'leazes-lake', title: 'One lap of Leazes lake', area: 'moor', place: 'Leazes Park',
    summary: 'One slow lap of the park lake in the shadow of the football ground.',
    steps: ['Go in by the park gates.', 'Walk one full lap of the lake.', 'Count the different kinds of birds you see.'],
    cadence: 'daily', formats: all, interests: ['outdoors'], minutes: 25, xp: 40,
    access: 'Mostly level surfaced paths.', safety: 'Go in daylight. Keep back from the water’s edge.',
  },
  {
    id: 'lit-and-phil', title: 'An hour at the Lit & Phil', area: 'centre', place: 'Westgate Road', mapQuery: 'Literary and Philosophical Society, Newcastle upon Tyne',
    summary: 'Climb the stairs to a grand old independent library and read a page from a book you would never pick.',
    steps: ['Go in from Westgate Road.', 'Say hello at the desk.', 'Pick a shelf at random and read one page.'],
    cadence: 'daily', days: [1, 2, 3, 4, 5], formats: ['solo', 'pair'], interests: ['history', 'hidden'], minutes: 40, xp: 45, capacity: 12,
    access: 'There are stairs. Contact the library about step-free access.', safety: 'It is a quiet space, so keep chat low.', when: `Weekdays. ${checkHours}`,
  },
  {
    id: 'seven-bridges', title: 'Seven bridges', area: 'quayside', place: 'Newcastle Quayside',
    summary: 'Seven bridges join Newcastle and Gateshead. Walk the river until you have seen every one.',
    steps: ['Start at the Millennium Bridge.', 'Follow the river west, naming each bridge as you go.', 'Finish within sight of the Redheugh Bridge.'],
    cadence: 'weekly', formats: all, interests: ['views', 'history'], minutes: 75, xp: 110,
    access: 'Mostly level paths, about 2 km each way.', safety: 'Best in daylight. Keep back from the water’s edge.',
  },
  {
    id: 'castle-to-river', title: 'From the Keep to the river', area: 'quayside', place: 'Newcastle Castle and Black Gate', mapQuery: 'Newcastle Castle, Newcastle upon Tyne',
    summary: 'Start at the castle that gave the city its name, then drop down the old stairs to the Tyne.',
    steps: ['Find the Black Gate and the Castle Keep.', 'Take the Castle Stairs down to the river.', 'Look back up from the bottom.'],
    cadence: 'weekly', formats: all, interests: ['history', 'hidden'], minutes: 45, xp: 90,
    access: 'Steep stone steps. Dean Street and Side are the step-free way down, on a steep slope.', safety: 'The steps are slippery when wet. Go in daylight.',
  },
  {
    id: 'jesmond-dene', title: 'Waterfall in the Dene', area: 'jesmond', place: 'Jesmond Dene',
    summary: 'A waterfall and a ruined mill, a short way from the city centre.',
    steps: ['Enter the Dene and find the burn.', 'Follow it upstream to the old mill.', 'Stand and listen to the waterfall for a full minute.'],
    cadence: 'weekly', formats: all, interests: ['outdoors', 'views'], minutes: 70, xp: 100,
    access: 'Main paths are surfaced. Some routes have steps and steep banks.', safety: 'Paths can be muddy. Go in daylight and stay out of the water.',
  },
  {
    id: 'cow-hill', title: 'Top of Cow Hill', area: 'moor', place: 'Town Moor',
    summary: 'Climb the small hill on the Town Moor for one of the widest skylines in the city.',
    steps: ['Join a path across the Town Moor.', 'Climb Cow Hill.', 'Pick out three landmarks from the top.'],
    cadence: 'weekly', formats: all, interests: ['outdoors', 'views'], minutes: 60, xp: 100,
    access: 'Grass and an unsurfaced slope.', safety: 'Cattle graze here for part of the year. Give them plenty of room and keep dogs on leads. Go in daylight.',
  },
  {
    id: 'turbinia', title: 'Meet Turbinia', area: 'centre', place: 'Discovery Museum',
    summary: 'See the Tyneside-built ship that was once the fastest in the world, indoors and up close.',
    steps: ['Head to the Discovery Museum.', 'Walk the full length of Turbinia.', 'Find one other thing invented or built on Tyneside.'],
    cadence: 'weekly', formats: all, interests: ['history'], minutes: 60, xp: 90,
    access: 'Contact the museum for access details.', safety: 'Follow the museum’s guidance.', when: checkHours,
  },
  {
    id: 'hancock-wall', title: "Hadrian's Wall in miniature", area: 'moor', place: 'Great North Museum: Hancock',
    summary: 'Follow the whole Wall indoors on a scale model, then find a creature you can’t name.',
    steps: ["Find the model of Hadrian's Wall.", 'Trace it from one end to the other.', 'Find an animal you have never heard of.'],
    cadence: 'weekly', formats: all, interests: ['history'], minutes: 60, xp: 90,
    access: 'Contact the museum for access details.', safety: 'Follow the museum’s guidance.', when: checkHours,
  },
  {
    id: 'baltic-view', title: 'One artwork, five minutes', area: 'gateshead', place: 'Baltic Centre for Contemporary Art',
    summary: 'Most people give an artwork seconds. Choose one at Baltic and give it five minutes.',
    steps: ['Walk through a whole exhibition once.', 'Go back to one piece and stay five minutes.', 'Find a window with a view of the Tyne.'],
    cadence: 'weekly', formats: all, interests: ['art', 'views'], minutes: 60, xp: 90,
    access: 'Contact the gallery for access details.', safety: 'Follow the gallery’s guidance.', when: `Closed some weekdays. ${checkHours}`,
  },
  {
    id: 'angel-of-the-north', title: 'Under the wings', area: 'gateshead', place: 'Angel of the North',
    summary: 'Everyone has seen it from a car. Go and stand at its feet.',
    steps: ['Get there by bus or car.', 'Walk all the way round the base.', 'Find the angle where it looks biggest.'],
    cadence: 'weekly', formats: all, interests: ['art', 'views'], minutes: 60, xp: 110,
    access: 'A short sloping path from the car park, with grass around the base.', safety: 'It is exposed and windy. Go in daylight.',
  },
  {
    id: 'tynemouth-market', title: 'Tynemouth Market rummage', area: 'coast', place: 'Tynemouth Metro station',
    summary: 'A weekend market inside a Victorian station. Find the oddest thing on sale.',
    steps: ['Take the Metro to Tynemouth.', 'Walk every row of stalls.', 'Agree on the oddest thing you saw.'],
    cadence: 'weekly', formats: all, interests: ['food', 'hidden'], minutes: 90, xp: 120,
    access: 'Level platforms. It gets busy.', safety: 'It is a working station, so stay behind the platform line.', when: `Weekends only. ${checkHours}`,
  },
  {
    id: 'coast-walk', title: 'Tynemouth to Cullercoats', area: 'coast', place: 'Tynemouth Longsands',
    summary: 'Follow the sea from one bay to the next, then take the Metro home.',
    steps: ['Start above Longsands beach.', 'Walk north along the front to Cullercoats Bay.', 'Get the Metro back from Cullercoats.'],
    cadence: 'weekly', formats: all, interests: ['outdoors', 'views'], minutes: 90, xp: 120,
    access: 'Surfaced promenade, with steps or ramps down to the beach.', safety: 'Check the weather and the tide, and stay off the rocks.',
  },
];
