// The knowledge layer: what can be decided, what each choice does, and what suits
// which commercial objective. Small, hand-written and fully readable on purpose.
// fit:    how well a choice serves each objective, -2 to 2.
// traits: what a choice says about taste, -1 to 1, in the order of TRAITS.

export const OBJECTIVES = [
  { id: 'leads', name: 'Win enquiries', who: 'A local agency that lives on valuations',
    line: 'Turn a visitor into a qualified conversation.' },
  { id: 'prestige', name: 'Show prestige', who: 'A luxury agency with few, exceptional houses',
    line: 'Make one house feel worth a flight.' },
  { id: 'discovery', name: 'Help people search', who: 'A marketplace with thousands of homes',
    line: 'Get from a vague wish to a shortlist, quickly.' }
];

export const TRAITS = ['pace', 'density', 'push', 'formality'];
export const TRAIT_WORDS = {
  pace: ['slow and atmospheric', 'quick and direct'],
  density: ['plenty of empty space', 'a lot of information at once'],
  push: ['letting people come to you', 'asking for contact early'],
  formality: ['everyday and plain', 'formal and composed']
};

export const DIMENSIONS = [
  { id: 'opening', name: 'Opening', ask: 'What should people meet first?', options: [
    { id: 'search', name: 'Search first', does: 'A search box over the picture', traits: [1, .5, 0, -.3], fit: { leads: 0, prestige: -2, discovery: 2 } },
    { id: 'portrait', name: 'One house, full picture', does: 'A single house and its name, nothing to fill in', traits: [-1, -1, -.5, .6], fit: { leads: -1, prestige: 2, discovery: -2 } },
    { id: 'pitch', name: 'Promise and a button', does: 'What the agency does for you, beside one clear action', traits: [.3, 0, 1, 0], fit: { leads: 2, prestige: -1, discovery: -1 } },
    { id: 'map', name: 'Map first', does: 'Homes placed on a map with a result count', traits: [.8, 1, -.3, -.4], fit: { leads: -1, prestige: -2, discovery: 1 } }
  ] },
  { id: 'type', name: 'Typography', ask: 'Which voice fits?', options: [
    { id: 'didone', name: 'High-contrast serif', does: 'Thin and thick strokes, like a fashion title', traits: [-.6, -.3, -.2, 1], fit: { leads: 0, prestige: 2, discovery: -1 } },
    { id: 'grotesk', name: 'Plain sans', does: 'Even strokes that stay readable when small', traits: [.5, .3, .2, -.5], fit: { leads: 1.5, prestige: 0, discovery: 2 } },
    { id: 'condensed', name: 'Tall condensed', does: 'Narrow, loud letters, like a poster', traits: [.3, .4, .5, .1], fit: { leads: 1, prestige: 0, discovery: 0 } }
  ] },
  { id: 'colour', name: 'Colour', ask: 'What should the page feel like before you read it?', options: [
    { id: 'gallery', name: 'Gallery white', does: 'White walls, black text, the pictures do the rest', traits: [.1, 0, 0, 0], fit: { leads: 0, prestige: 1, discovery: 1.5 } },
    { id: 'plaster', name: 'Pink plaster', does: 'A warm wall colour taken from the houses', traits: [-.4, -.2, -.1, .3], fit: { leads: 0, prestige: 1, discovery: -1 } },
    { id: 'night', name: 'Night green', does: 'Dark green ground with pale text', traits: [-.7, -.4, -.2, .9], fit: { leads: -1, prestige: 2, discovery: -2 } },
    { id: 'signal', name: 'White and cobalt', does: 'White page, one strong colour for every action', traits: [.7, .4, .6, -.6], fit: { leads: 2, prestige: -2, discovery: 1 } }
  ] },
  { id: 'nav', name: 'Navigation', ask: 'How should people get around?', options: [
    { id: 'quiet', name: 'Name and a menu', does: 'Only the name shows; links sit behind a menu', traits: [-.6, -1, -.6, .6], fit: { leads: -1, prestige: 1, discovery: -2 } },
    { id: 'full', name: 'Every link visible', does: 'Buy, rent, sell, areas and saved homes in view', traits: [.6, .6, 0, -.2], fit: { leads: 0, prestige: 0, discovery: 2 } },
    { id: 'call', name: 'Phone number in the bar', does: 'Two links and a number you can call', traits: [.4, 0, 1, -.2], fit: { leads: 2, prestige: -1, discovery: -1 } }
  ] },
  { id: 'listings', name: 'Homes', ask: 'How many homes at once?', options: [
    { id: 'single', name: 'One at a time', does: 'One wide picture per home', traits: [-1, -1, -.3, .6], fit: { leads: -1, prestige: 2, discovery: -2 } },
    { id: 'pairs', name: 'Two, uneven', does: 'A large home beside a smaller one', traits: [-.3, -.4, 0, .4], fit: { leads: .5, prestige: 1, discovery: -1 } },
    { id: 'grid', name: 'Even grid', does: 'Six homes, all the same size', traits: [.5, .5, .1, -.3], fit: { leads: 1, prestige: -1, discovery: 1 } },
    { id: 'rows', name: 'Comparison list', does: 'One line per home, columns that line up', traits: [1, 1, 0, -.7], fit: { leads: -1, prestige: -2, discovery: 2 } }
  ] },
  { id: 'facts', name: 'Facts shown', ask: 'What should a home tell you before you open it?', options: [
    { id: 'name', name: 'Name and place', does: 'No price, no figures', traits: [-.8, -1, -.2, .9], fit: { leads: -1, prestige: 2, discovery: -2 } },
    { id: 'essentials', name: 'Price, beds, area', does: 'Three figures and nothing else', traits: [.3, .1, .2, -.1], fit: { leads: 2, prestige: 0, discovery: 1 } },
    { id: 'full', name: 'Full figures', does: 'Adds price per m², energy rating and days listed', traits: [.8, 1, 0, -.6], fit: { leads: 0, prestige: -2, discovery: 2 } }
  ] },
  { id: 'contact', name: 'Contact', ask: 'When should the site ask for something?', options: [
    { id: 'quiet', name: 'A line at the end', does: 'One sentence inviting people to write', traits: [-.7, -.6, -1, .6], fit: { leads: -2, prestige: 2, discovery: 0 } },
    { id: 'qualify', name: 'Three quick questions', does: 'Selling or buying, when, and where', traits: [0, .3, .7, 0], fit: { leads: 2, prestige: -1, discovery: -1 } },
    { id: 'bar', name: 'Always-there bar', does: 'Call, message or book, fixed at the bottom', traits: [.5, .1, 1, -.4], fit: { leads: 1, prestige: -2, discovery: -1 } },
    { id: 'alert', name: 'Save this search', does: 'An email when a matching home appears', traits: [.4, .3, .1, -.3], fit: { leads: 0, prestige: -1, discovery: 2 } }
  ] },
  { id: 'motion', name: 'Motion', ask: 'How much should move?', options: [
    { id: 'still', name: 'Nothing moves', does: 'Pages answer at once', traits: [.5, 0, 0, 0], fit: { leads: 1, prestige: 0, discovery: 2 } },
    { id: 'drift', name: 'Slow drift', does: 'The main picture moves closer, very slowly', traits: [-.8, -.2, -.1, .6], fit: { leads: 0, prestige: 2, discovery: -1 } },
    { id: 'fade', name: 'Pictures change', does: 'The main picture fades to the next room', traits: [-.3, .1, .1, .3], fit: { leads: 0, prestige: 1, discovery: -1 } }
  ] }
];

// How sure we are of a rule. Shown next to every recommendation.
export const BASIS = {
  measured: 'Measured in a published study',
  advice: 'Published expert advice',
  observed: 'Seen on a live site we looked at',
  judgement: 'Our design judgement'
};

export const SOURCES = {
  nav: { label: 'Nielsen Norman Group, 2016, 179 participants', url: 'https://www.nngroup.com/articles/hamburger-menus/' },
  forms: { label: 'Nielsen Norman Group, 2016', url: 'https://www.nngroup.com/articles/web-form-design/' },
  tables: { label: 'Nielsen Norman Group, 2024', url: 'https://www.nngroup.com/articles/comparison-tables/' },
  lists: { label: 'Nielsen Norman Group, 2025', url: 'https://www.nngroup.com/videos/card-view-vs-list-view/' },
  zillow: { label: 'zillow.com, 20 December 2026', url: 'https://www.zillow.com/' },
  modern: { label: 'themodernhouse.com, 20 December 2026', url: 'https://www.themodernhouse.com/' },
  purple: { label: 'purplebricks.co.uk, 20 December 2026', url: 'https://www.purplebricks.co.uk/' },
  rightmove: { label: 'rightmove.co.uk, 20 December 2026', url: 'https://www.rightmove.co.uk/' },
  avanlieu: { label: 'avanlieu.com, our own project', url: 'https://avanlieu.com/' }
};

export const REASONS = {
  leads: {
    opening: ['Visitors should know what the agency does for them, and what to do next, before they browse.', 'judgement'],
    type: ['Forms, prices and phone numbers are small text. Even strokes keep them readable.', 'judgement'],
    colour: ['One strong colour, used only for actions, makes the next step easy to find.', 'judgement'],
    nav: ['Keeps the most valuable action in view. Purplebricks puts “Book free house valuation” in its top bar.', 'observed', 'purple'],
    listings: ['Enough homes to prove the agency is active without turning the page into a catalogue.', 'judgement'],
    facts: ['People can rule themselves in or out before they get in touch, so fewer enquiries are wasted.', 'judgement'],
    contact: ['Few questions, each one useful to the agent. Nielsen Norman Group’s advice is to cut every field you can.', 'advice', 'forms'],
    motion: ['Movement competes with the form for attention.', 'judgement']
  },
  prestige: {
    opening: ['One picture and nothing to fill in makes the house the subject. Avanlieu’s homepage opens on one full-screen house.', 'observed', 'avanlieu'],
    type: ['Thin and thick strokes carry the fashion and art-book associations a luxury house trades on.', 'judgement'],
    colour: ['A dark ground makes photography glow and slows the page down.', 'judgement'],
    nav: ['Keeps the picture clear, at a known cost. In a desktop usability study, hidden menus were used in 27% of cases and visible ones in 48%.', 'judgement', 'nav'],
    listings: ['Scarcity is the message. One house at a time makes each feel chosen.', 'judgement'],
    facts: ['Leaving out the price invites a conversation, and may lose buyers who won’t ask. The Modern House does show its prices.', 'judgement', 'modern'],
    contact: ['A discreet invitation fits a client who expects to be the one who calls.', 'judgement'],
    motion: ['A slow approach feels like arriving. It must stop for people who ask for less motion.', 'judgement']
  },
  discovery: {
    opening: ['People arrive with a place in mind. Zillow’s homepage opens with a search box.', 'observed', 'zillow'],
    type: ['Dense results need letters that hold up at small sizes.', 'judgement'],
    colour: ['A quiet page lets many different photographs sit side by side.', 'judgement'],
    nav: ['Visible links get used more. In a desktop usability study, visible menus were used in 48% of cases and hidden ones in 27%.', 'measured', 'nav'],
    listings: ['Lists sort easily and take less space than cards, which suits someone working through many homes.', 'advice', 'lists'],
    facts: ['Comparison breaks down when details are missing or inconsistent, so every home shows the same set.', 'advice', 'tables'],
    contact: ['Most visitors aren’t ready to call. Rightmove’s homepage invites them to save homes and create alerts.', 'observed', 'rightmove'],
    motion: ['Someone scanning fifty homes shouldn’t wait for an animation.', 'judgement']
  }
};

// Choices that argue with each other, whatever the objective. must: it can't be built, so it can't be kept.
export const CLASHES = [
  { id: 'map-single', when: { opening: 'map', listings: 'single' }, text: 'A map is useful when there are many homes on it. Showing one at a time leaves it with a single pin.', fix: { listings: 'grid' } },
  { id: 'search-single', when: { opening: 'search', listings: 'single' }, text: 'You open with a search, then show one home. People will wonder where the other results went.', fix: { listings: 'grid' } },
  { id: 'rows-name', when: { listings: 'rows', facts: 'name' }, text: 'A comparison list with only names has nothing to compare.', fix: { facts: 'essentials' } },
  { id: 'didone-full', when: { type: 'didone', facts: 'full' }, text: 'The thin strokes of this serif vanish at the small sizes full figures need. We hit this on Avanlieu.', fix: { facts: 'essentials' } },
  { id: 'call-bar', when: { nav: 'call', contact: 'bar' }, text: 'The phone number is in the top bar and again in the bottom bar. One of them is noise.', fix: { contact: 'qualify' } },
  { id: 'map-drift', must: true, when: { opening: 'map', motion: 'drift' }, text: 'You open with a map, so there is no main picture to move.', fix: { motion: 'still' } },
  { id: 'map-fade', must: true, when: { opening: 'map', motion: 'fade' }, text: 'You open with a map, so there is no main picture to change.', fix: { motion: 'still' } },
  { id: 'portrait-alert', when: { opening: 'portrait', contact: 'alert' }, text: 'People are asked to save a search they were never offered.', fix: { contact: 'quiet' } }
];

// The decisions that settle whether the objective is met at all.
export const CRITICAL = {
  leads: ['opening', 'contact', 'facts'], prestige: ['opening', 'listings', 'colour'], discovery: ['opening', 'listings', 'facts', 'nav']
};

export const MUST_WORK = {
  leads: ['The enquiry form sends, and confirms that it sent.', 'Phone numbers open the dialler on a phone.', 'Every field has a label and a clear error message.'],
  prestige: ['Pictures keep their proportions on every screen and load in a light version on phones.', 'Text over pictures stays readable.', 'The whole site can be used without animation.'],
  discovery: ['Search, filters and sorting keep their state when someone goes back.', 'An empty result says how to widen the search.', 'Every home has its own address that can be shared.']
};

export const dim = id => DIMENSIONS.find(d => d.id === id);
export const opt = (d, o) => dim(d).options.find(x => x.id === o);
export function recommended(objective) {
  return Object.fromEntries(DIMENSIONS.map(d => [d.id,
    d.options.reduce((a, b) => b.fit[objective] > a.fit[objective] ? b : a).id]));
}
