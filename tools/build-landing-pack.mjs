// The project pack a coding agent wrote for Visual Consensus's own landing page.
// It is the worked example for "Use with your agent": every option names a check that the
// real page can be tested against.
import fs from 'node:fs';
const o = (id, name, does, traits, fit, check, tests, slots) => ({ id, name, does, traits, fit: { try: fit[0], agent: fit[1], enquire: fit[2] }, check, tests, apply: { slots } });
const frame = (cls = '') => `<div class="frame ${cls}"><i class="f-bar"></i><i class="f-pic"></i><i class="f-l"></i><i class="f-l s"></i></div>`;
const J = text => ({ text, basis: 'judgement', evidence: [], challenged_by: [] });
const pack = {
  format: 'visual-consensus/pack', version: '0.2', id: 'vc-landing', revision: 1, name: 'Visual Consensus landing page',
  summary: 'The first screen and the order of the page you are looking at. Written by a coding agent as a worked example.', brand: 'Visual Consensus', renderer: 'template',
  objectives: [
    { id: 'try', name: 'Get people to try it', who: 'A visitor who has never heard of the product', line: 'Make trying it the obvious next step.' },
    { id: 'agent', name: 'Reach people who build with agents', who: 'A developer who already uses a coding agent', line: 'Show how it fits the tools they have.' },
    { id: 'enquire', name: 'Win paid enquiries', who: 'A freelancer or founder with a website to settle', line: 'Make the service and the way to ask for it clear.' }],
  traits: ['directness', 'proof', 'density'],
  trait_words: { directness: ['an idea first', 'a plain promise first'], proof: ['being told', 'being shown'], density: ['one thing per screen', 'everything in view'] },
  basis: { measured: 'Measured in a published study', research: 'Published research', standard: 'Published standard', advice: 'Published expert advice', observed: 'Seen on a live site we looked at', judgement: 'Our design judgement' },
  dimensions: [
    { id: 'headline', name: 'Headline', ask: 'What should the first line say?', scope: 'First screen', options: [
      o('show', 'Show your AI what you mean', 'A plain promise about what the visitor can do', [.8, .3, 0], [2, 1, 1], 'The main heading reads “Show your AI what you mean”.', [{ selector: 'main h1', text: 'Show your AI what you mean' }], { headline: 'Show your AI what you mean' }),
      o('agree', 'Design by agreement, not assumption', 'The idea behind the product, as a principle', [-.8, -.3, 0], [0, 0, 1.5], 'The main heading reads “Design by agreement, not assumption”.', [{ selector: 'main h1', text: 'Design by agreement, not assumption' }], { headline: 'Design by agreement, not assumption' }),
      o('stop', 'Stop correcting your AI’s design guesses', 'Names the frustration first', [.5, -.2, .2], [1, 2, 0], 'The main heading reads “Stop correcting your AI’s design guesses”.', [{ selector: 'main h1', text: 'Stop correcting your AI’s design guesses' }], { headline: 'Stop correcting your AI’s design guesses' })] },
    { id: 'proof', name: 'Proof on the first screen', ask: 'How should the first screen show what the product does?', scope: 'First screen, beside the headline', options: [
      o('split', 'One frame, two readings', 'A slider reveals two designs built from the same prompt', [.2, .9, -.3], [2, 1, 1], 'The first screen holds one frame with a slider between two live designs.', [{ selector: '.hero .split input[type=range]', exists: true }, { selector: '.hero .split .layer', count: { is: 2 } }], { proof: `<div class="one">${frame('a')}<i class="seam"></i><span class="tag">Drag to compare</span></div>` }),
      o('pair', 'Two designs side by side', 'Both designs visible at once, smaller', [.1, .6, .7], [1, 1.5, 0], 'The first screen shows two designs next to each other.', [{ selector: '.hero .pair .proof', count: { is: 2 } }], { proof: `<div class="two">${frame('a')}${frame('b')}</div>` }),
      o('words', 'Words only', 'No design on the first screen; the copy carries it', [-.3, -.9, -.6], [-2, 0, 1], 'The first screen contains no design preview.', [{ selector: '.hero .proof', exists: false }], { proof: '' })] },
    { id: 'action', name: 'Next step', ask: 'What should the visitor be asked to do?', scope: 'Buttons under the headline', options: [
      o('two', 'Try it, or use it with your agent', 'Two buttons: the playground and the agent guide', [.3, .4, .2], [2, 2, 0], 'Exactly two buttons under the headline: one opens the playground, one the agent guide.', [{ selector: '.hero .cta .btn', count: { is: 2 } }, { selector: '.hero .cta a[href="play/"]', exists: true }, { selector: '.hero .cta a[href="agent/"]', exists: true }], { action: '<a href="#" class="b">Try a design</a><a href="#" class="b alt">Use with your agent</a>' }),
      o('one', 'Try it', 'A single button to the playground', [.8, .5, -.6], [1.5, -1, -1], 'Exactly one button under the headline, opening the playground.', [{ selector: '.hero .cta .btn', count: { is: 1 } }, { selector: '.hero .cta a[href="play/"]', exists: true }], { action: '<a href="#" class="b">Try a design</a>' }),
      o('ask', 'Try it, or talk to us', 'The playground, and a way to ask about a project', [.4, 0, .1], [0, -1, 2], 'Two buttons under the headline: one opens the playground, one starts an email.', [{ selector: '.hero .cta .btn', count: { is: 2 } }, { selector: '.hero .cta a[href^="mailto:"]', exists: true }], { action: '<a href="#" class="b">Try a design</a><a href="#" class="b alt">Ask about your website</a>' })] },
    { id: 'atlas', name: 'The Atlas on this page', ask: 'How much of the Atlas should the landing page show?', scope: 'Below the method', options: [
      o('live', 'A live view of it', 'A dark section drawing the real index, with its counts', [0, .9, .4], [1, 2, 1], 'The page has a section that draws the Atlas index and states its counts.', [{ selector: '.night canvas', exists: true }, { selector: '#atlas-facts', exists: true }], { atlas: '<section class="atl"><b>The Living Atlas</b><i class="stars"></i></section>' }),
      o('line', 'One line and a link', 'A sentence about the sources, linking to the Atlas', [.2, -.2, -.5], [1, 0, 0], 'The page links to the Atlas from its body, without drawing it.', [{ selector: 'main a[href="atlas/"]', exists: true }, { selector: '.night canvas', exists: false }], { atlas: '<p class="ln">Every suggestion cites its sources. <u>See the Atlas</u></p>' }),
      o('none', 'Only in the menu', 'The Atlas is reachable from the top bar only', [.4, -.7, -.8], [0, -1, 0], 'The body of the page does not mention the Atlas; the top bar links to it.', [{ selector: '.bar a[href="atlas/"]', exists: true }, { selector: 'main a[href="atlas/"]', exists: false }], { atlas: '' })] },
    { id: 'offer', name: 'The paid service', ask: 'Where should the paid service appear?', scope: 'End of the page', options: [
      o('end', 'Its own section, with the email', 'What you receive, and how to ask, at the end of the page', [.2, 0, .5], [0, 0, 2], 'The page ends with the offer and a visible email address.', [{ selector: 'main a[href^="mailto:"]', exists: true }, { selector: 'main .ask', exists: true }], { offer: '<section class="off"><b>A design agreement for your website</b><p>What you receive, and how to ask.</p><u>Email us about it</u></section>' }),
      o('link', 'A link to the method page', 'One line that points to the full offer', [.1, 0, -.4], [1, 1.5, -1], 'The page links to the offer on the method page and shows no email address.', [{ selector: 'main a[href="method/#offer"]', exists: true }, { selector: 'main a[href^="mailto:"]', exists: false }], { offer: '<p class="ln">We also prepare agreements for client websites. <u>What the offer covers</u></p>' })] },
  ],
  controls: [
    { id: 'space', name: 'Spacing', low: 'Tighter', high: 'Airier', css_var: '--sp', min: .6, max: 1.6, step: .05, default: 1, targets: ['headline', 'proof', 'atlas', 'offer'] },
    { id: 'scale', name: 'Headline size', low: 'Smaller', high: 'Larger', css_var: '--ts', min: .7, max: 1.3, step: .05, default: 1, targets: ['headline'] }],
  reasons: {
    try: { headline: J('A first-time visitor needs to know what they can do here before they care why.'), proof: J('The product’s claim is that showing beats describing. The first screen should do that, not say it.'), action: J('Two kinds of visitor arrive: people with a website and people with an agent. Each gets one obvious door.'), atlas: J('A live view shows the sources exist and are current, which a sentence cannot.'), offer: J('Someone who tried it and liked it should find the paid route without hunting.') },
    agent: { headline: J('Developers recognise the correction loop immediately. Naming it earns the next ten seconds.'), proof: J('Two designs side by side read like a diff, which is how this audience compares things.'), action: J('The agent guide is the page this audience came for; it should be one click from the top.'), atlas: J('This audience checks sources. Showing the index is more convincing than describing it.'), offer: J('The service is secondary for someone who wants the tool. A link keeps it findable.') },
    enquire: { headline: J('A buyer of a service is buying a way of working. The principle says what that is.'), proof: J('One strong demonstration is enough; the rest of the screen should stay calm.'), action: J('For someone with a project, the most useful second door is a conversation.'), atlas: J('Evidence of care about sources supports a paid service.'), offer: J('The page exists to produce enquiries, so the offer and the address belong on it.') } },
  evidence: {},
  clashes: [{ id: 'words-one', when: { proof: 'words', action: 'one' }, text: 'There is no design on the first screen and only one button. A visitor has nothing to look at and one thing to click.', fix: { proof: 'split' } },
    { id: 'ask-link', when: { action: 'ask', offer: 'link' }, text: 'A button invites people to ask about their website, but the page never says what they would be asking for.', fix: { offer: 'end' } }],
  critical: { try: ['proof', 'action'], agent: ['action', 'headline'], enquire: ['offer', 'action'] },
  must_work: { try: ['The slider works with a mouse, a finger and the arrow keys.', 'The page is usable at 375 pixels wide.', 'Nothing moves for people who ask for reduced motion.'], agent: ['Every link to the agent guide resolves.', 'The page is usable at 375 pixels wide.'], enquire: ['The email link opens a message with a subject already filled in.', 'The page is usable at 375 pixels wide.'] },
  tokens: {},
  template: {
    html: `<header class="bar"><b>Visual Consensus</b><span>Playground  Atlas  Method</span></header>
<section class="hero"><div class="copy" data-vc="headline"><h1><vc-slot name="headline"></vc-slot></h1><p>Choose between real designs, sign what you agreed, and check the build against it.</p><div class="cta" data-vc="action"><vc-slot name="action"></vc-slot></div></div><div class="prf" data-vc="proof"><vc-slot name="proof"></vc-slot></div></section>
<section class="steps"><div><b>Agree</b><i></i><i class="s"></i></div><div><b>Know</b><i></i><i class="s"></i></div><div><b>Fix</b><i></i><i class="s"></i></div></section>
<div data-vc="atlas"><vc-slot name="atlas"></vc-slot></div><div data-vc="offer"><vc-slot name="offer"></vc-slot></div>`,
    css: `.p{--sp:1;--ts:1;background:linear-gradient(#DCE9FA,#F7FAFE 60%);color:#171B40;font:400 1.9cqi/1.45 'Anek Latin',system-ui,sans-serif;min-height:100%}.p *{margin:0}
.bar{display:flex;justify-content:space-between;padding:1.4em 3em;color:#1B1B7A;white-space:pre}
.hero{display:grid;grid-template-columns:1fr 1.15fr;gap:calc(3em*var(--sp));align-items:center;padding:calc(3em*var(--sp)) 3em calc(4em*var(--sp))}
.hero:has(.prf:empty){grid-template-columns:1fr}
h1{font-size:calc(4.6em*var(--ts));line-height:.98;font-weight:300;letter-spacing:-.03em;color:#1B1B7A;text-wrap:balance}
.copy p{margin-top:1.4em;font-size:1.2em;max-width:26em}.cta{display:flex;flex-wrap:wrap;gap:.8em;margin-top:1.8em}
.b{background:#1B1B7A;color:#fff;padding:.8em 1.6em;border-radius:9em;font-weight:600;text-decoration:none}.b.alt{background:#fff;color:#1B1B7A}
.frame{background:#fff;border-radius:1em;box-shadow:0 1.6em 4em -1.6em rgb(27 27 122/.4);padding:1em;display:grid;gap:.7em}.frame i{display:block;border-radius:.4em;background:#E3EAF7}
.f-bar{height:1.2em;width:40%}.frame .f-pic{height:13em;background:linear-gradient(135deg,#9DB7E8,#DCE9FA)}.frame.b i.f-pic{background:linear-gradient(135deg,#F3D9A1,#FBF1DC)}.f-l{height:1em}.f-l.s{width:60%}
.one{position:relative}.one .seam{position:absolute;left:50%;top:0;bottom:0;width:.25em;background:#fff;box-shadow:0 0 0 1px rgb(27 27 122/.2)}.tag{position:absolute;left:1.6em;bottom:1.6em;background:#fff;color:#1B1B7A;border-radius:9em;padding:.2em .9em;font-weight:600;font-size:.9em}
.two{display:grid;grid-template-columns:1fr 1fr;gap:1.2em}.two .f-pic{height:9em}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:3em;padding:calc(2em*var(--sp)) 3em calc(4em*var(--sp))}.steps b{color:#1B1B7A;font-size:1.3em}.steps i{display:block;height:.8em;border-radius:.4em;background:#D5DFF2;margin-top:.8em}.steps i.s{width:70%}
.atl{margin:0 3em calc(4em*var(--sp));background:#0B1030;color:#fff;border-radius:2em;padding:calc(3em*var(--sp)) 3em;display:flex;justify-content:space-between;align-items:center;font-size:1.5em;font-weight:300}
.stars{width:9em;height:6em;border-radius:1em;background:radial-gradient(circle at 30% 40%,#FFE566 0 .18em,#0000 .2em),radial-gradient(circle at 62% 28%,#FFE566 0 .14em,#0000 .16em),radial-gradient(circle at 74% 66%,#C8D4FF 0 .12em,#0000 .14em),radial-gradient(circle at 42% 74%,#C8D4FF 0 .12em,#0000 .14em),#141B4D}
.ln{padding:0 3em calc(3em*var(--sp));font-size:1.15em}.ln u,.off u{color:#1B1B7A;font-weight:600}
.off{padding:0 3em calc(4em*var(--sp));display:grid;gap:.6em}.off b{font-size:2.2em;font-weight:300;color:#1B1B7A}.off u{font-size:1.4em}
@container (max-width:430px){.p{font-size:3.2cqi}.hero,.steps{grid-template-columns:1fr;padding-inline:1.4em}.bar{padding:1.2em 1.4em}.bar span{display:none}.atl{margin-inline:1.4em}.ln,.off{padding-inline:1.4em}h1{font-size:calc(3.2em*var(--ts))}}`,
    slots: {} },
};
fs.writeFileSync(new URL('../agent/examples/landing.pack.json', import.meta.url), JSON.stringify(pack, null, 1) + '\n');
console.log('landing pack written');
