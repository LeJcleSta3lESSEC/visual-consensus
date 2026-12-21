# Builds packs/shop.json. The pack is plain data; this script only keeps its HTML and CSS readable.
import json, io
I = 'assets/img/shop/'
img = lambda n, alt: f'<img src="{I}{n}.svg" alt="{alt}">'
F, S, D, R = img('chair-front', 'The chair from the front'), img('chair-side', 'The chair from the side'), img('chair-detail', 'The woven paper-cord seat, close up'), img('chair-room', 'The chair in a room, beside a window and a lamp')
html = '''<header class="nv" data-vc="nav"><b class="logo">Halden</b><vc-slot name="navlinks"></vc-slot><a href="#" class="bag" data-act="toggle" data-target="cart">Bag <span data-cart-count>0</span></a></header>
<div class="pd"><section class="gal" data-vc="gallery" aria-label="Pictures"><vc-slot name="gallery"></vc-slot></section>
<section class="info" data-vc="info"><h1 class="ttl" data-vc="type">Fold lounge chair</h1><p class="sub">Designed by the Halden studio. Made to order in oak, walnut or black ash.</p>
<div class="pricebox" data-vc="action"><p class="price">€1,480 <small>in <span data-echo="finish">oak</span>, tax included</small></p>
<div class="opts" role="group" aria-label="Finish"><button data-act="choose" data-group="finish" data-label="oak" aria-pressed="true">Oak</button><button data-act="choose" data-group="finish" data-label="walnut" aria-pressed="false">Walnut</button><button data-act="choose" data-group="finish" data-label="black ash" aria-pressed="false">Black ash</button></div>
<vc-slot name="buy"></vc-slot><div class="dlv" data-vc="delivery"><vc-slot name="delivery"></vc-slot></div></div>
<div class="story"><em>A chair that gives a little when you sit.</em>The seat is woven paper cord over a steam-bent frame. It takes two people a day and a half to make one.</div>
<table class="specs"><tbody><tr><th scope="row">Width</th><td>68 cm</td></tr><tr><th scope="row">Depth</th><td>74 cm</td></tr><tr><th scope="row">Height</th><td>76 cm</td></tr><tr><th scope="row">Seat height</th><td>38 cm</td></tr><tr><th scope="row">Weight</th><td>9.5 kg</td></tr><tr><th scope="row">Frame</th><td>Solid wood, oiled</td></tr><tr><th scope="row">Seat</th><td>Woven paper cord</td></tr></tbody></table></section></div>
<vc-slot name="sticky"></vc-slot>
<aside class="cart" data-panel="cart" hidden aria-label="Bag"><h2>Your bag</h2><p class="row"><span>Fold lounge chair × <span data-cart-count>0</span></span><span>€1,480 each</span></p><p class="row"><span>Delivery</span><span>€60</span></p><button data-act="checkout">Go to checkout</button><button class="x" data-act="toggle" data-target="cart">Keep looking</button></aside>'''
css = '''.p{--sp:1;--dn:1;--ts:1;--ap:1;background:var(--g);color:var(--t);font:400 1.95cqi/1.45 'Hanken Grotesk',sans-serif;display:flex;flex-direction:column}
.p *{margin:0}
.nv{display:flex;align-items:center;gap:2em;padding:0 2.4em;height:calc(4.6em*var(--sp));position:relative;flex:none}
.logo{font:600 1.6em/1 var(--fd),serif;letter-spacing:.02em;margin-right:auto}
.links{display:flex;gap:1.8em;font-weight:500}.links a,.bag{color:inherit;text-decoration:none}
.bag{font-weight:600}.bag span{display:inline-block;min-width:1.6em;text-align:center;background:var(--a);color:var(--oa);border-radius:9em;margin-left:.3em}
.menu{font:inherit;font-weight:500;background:none;border:0;color:inherit;padding:0}
.menu-panel{position:absolute;right:2.4em;top:100%;background:var(--g);box-shadow:0 .4em 1.6em rgb(0 0 0/.18);display:grid;padding:.6em 0;z-index:4}.menu-panel a{padding:.5em 1.4em;color:inherit;text-decoration:none}
.pd{display:grid;grid-template-columns:1.25fr 1fr;gap:calc(2.6em*var(--sp));padding:calc(1.2em*var(--sp)) 2.4em calc(3em*var(--sp));align-items:start}
.gal img{display:block;width:100%;object-fit:cover}
.g1 img{aspect-ratio:calc(1.1*var(--dn))}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:calc(.8em*var(--sp))}.grid img{aspect-ratio:calc(1*var(--dn))}
.big{position:relative}.big img{aspect-ratio:calc(1.2*var(--dn))}.big img+img{position:absolute;inset:0;height:100%;opacity:0}
[data-chosen-view="2"] .big img:nth-child(2),[data-chosen-view="3"] .big img:nth-child(3){opacity:1}
.thumbs{display:flex;gap:.8em;margin-top:.8em}.thumbs button{padding:0;border:.18em solid transparent;background:none;width:5.6em}.thumbs button[aria-pressed=true]{border-color:var(--t)}.thumbs img{aspect-ratio:1}
.info{display:flex;flex-direction:column;gap:calc(1.5em*var(--sp))}
.ttl{font:400 calc(3.6em*var(--ts))/1 var(--fd),serif;letter-spacing:-.02em;order:0;text-wrap:balance}
[data-type=sans] .ttl{font-weight:650;letter-spacing:-.035em;font-size:calc(3.2em*var(--ts))}[data-type=condensed] .ttl{font-weight:800;font-size:calc(5em*var(--ts));line-height:.86}
.sub{order:0;opacity:.85;margin-top:calc(-.9em*var(--sp))}
.pricebox{order:2;display:grid;gap:1em}.price{font-size:1.7em;font-weight:600;font-variant-numeric:tabular-nums}.price small{font-size:.55em;font-weight:400;opacity:.85;display:block}
.story{order:3;font-size:1.1em;line-height:1.5}.story em{font-family:var(--fd),serif;font-style:normal;font-size:1.3em;line-height:1.2;display:block;margin-bottom:.4em}
.specs{order:4;border-collapse:collapse;width:100%;font-size:.95em}.specs th,.specs td{text-align:left;padding:.5em 0;border-top:1px solid color-mix(in srgb,var(--t) 22%,var(--g));font-weight:400}.specs th{opacity:.8;width:42%}
[data-info=price] .pricebox{order:1}[data-info=price] .story{order:2}[data-info=price] .specs{order:3}
[data-info=story] .story{order:1}[data-info=story] .pricebox{order:2}[data-info=story] .specs{order:3}
[data-info=specs] .specs{order:1}[data-info=specs] .pricebox{order:2}[data-info=specs] .story{order:3}
.opts{display:flex;gap:.6em;flex-wrap:wrap}.opts button{font:inherit;padding:.4em .9em;border:1px solid color-mix(in srgb,var(--t) 40%,var(--g));background:none;color:inherit}.opts button[aria-pressed=true]{background:var(--t);color:var(--g)}
.buy-btn{font:inherit;font-weight:650;border:0;background:var(--a);color:var(--oa);padding:calc(.9em*var(--ap)) calc(1.6em*var(--ap));font-size:calc(1em*(.7 + .3*var(--ap)));justify-self:start}
.buy-link{color:inherit;font-weight:600;text-underline-offset:.25em;justify-self:start;font-size:calc(1em*(.7 + .3*var(--ap)))}
.dl{list-style:none;padding:0;display:grid;gap:.3em;font-size:.95em}.dl li::before{content:'– '}
.dl-fold summary{font-weight:600}.dl-fold p{margin-top:.5em;font-size:.95em}.dl-link{color:inherit;font-size:.95em}
.sticky{position:sticky;bottom:0;margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:1em;padding:.8em 2.4em;background:var(--g);border-top:1px solid color-mix(in srgb,var(--t) 22%,var(--g));font-weight:600;z-index:3}
.cart{position:absolute;right:1.2em;top:4.8em;z-index:5;width:22em;max-width:calc(100% - 2.4em);background:var(--g);color:var(--t);box-shadow:0 .6em 2.4em rgb(0 0 0/.28);padding:1.4em;display:grid;gap:.8em}
.cart h2{font:600 1.2em/1.2 'Hanken Grotesk',sans-serif}.cart .row{display:flex;justify-content:space-between;gap:1em}.cart button{font:inherit;font-weight:650;border:0;background:var(--a);color:var(--oa);padding:.8em}.cart .x{background:none;color:inherit;font-weight:400;text-decoration:underline;padding:0;justify-self:start}
:is(a,button,summary):focus-visible{outline:.2em solid var(--a);outline-offset:.15em}
@container (max-width:430px){.p{font-size:3.3cqi}.nv{padding:0 1.2em;gap:1.2em}.links{display:none}.pd{grid-template-columns:1fr;padding:calc(.8em*var(--sp)) 1.2em calc(2em*var(--sp));gap:calc(1.4em*var(--sp))}.sticky{padding:.7em 1.2em}.ttl{font-size:calc(2.8em*var(--ts))}[data-type=condensed] .ttl{font-size:calc(3.8em*var(--ts))}}'''
def o(id, name, does, traits, fit, check, tests, apply): return dict(id=id, name=name, does=does, traits=traits, fit=dict(zip(['purchase','desire','certainty'], fit)), check=check, tests=tests, apply=apply)
buy = '<button class="buy-btn" data-act="add">Add to bag</button>'
dims = [
 dict(id='gallery', name='Pictures', ask='How should the product be shown?', scope='Product pictures', options=[
  o('single','One large picture','A single image fills the picture area',[-.8,-.8,-.2,.6],[0,2,-1],'The picture area shows exactly one image.',[{'selector':'.gal img','count':{'is':1}}],{'slots':{'gallery':f'<div class="g1">{F}</div>'}}),
  o('grid','Four at once','Front, side, detail and in a room, all visible',[.6,.9,0,-.4],[1,-1,2],'Four pictures are visible together, including one of the product in a room.',[{'selector':'.gal .grid img','count':{'is':4}}],{'slots':{'gallery':f'<div class="grid">{F}{S}{D}{R}</div>'}}),
  o('strip','One large, with thumbnails','A main picture and three smaller ones to switch between',[.3,.3,.2,0],[2,0,1],'One main picture with at least three thumbnails that switch it.',[{'selector':'.gal .thumbs button','count':{'min':3}},{'selector':'.gal .big','exists':True}],{'slots':{'gallery':f'<div class="big">{F}{S}{R}</div><div class="thumbs"><button data-act="choose" data-group="view" data-value="1" aria-pressed="true" aria-label="Front">{F}</button><button data-act="choose" data-group="view" data-value="2" aria-pressed="false" aria-label="Side">{S}</button><button data-act="choose" data-group="view" data-value="3" aria-pressed="false" aria-label="In a room">{R}</button></div>'}})]),
 dict(id='info', name='What comes first', ask='What should people read first?', scope='Product information column', options=[
  o('price','Price and buying','Price, finish and the button, then the story',[.7,.2,.8,-.3],[2,-1,0],'Price and the buy action come before the story and the specifications.',[{'selector':'.pricebox','style':{'prop':'order','is':'1'}}],{'attrs':{'data-info':'price'}}),
  o('story','The story','Why the piece exists, then the price',[-.9,-.4,-.6,.6],[-1,2,-1],'The story comes before the price.',[{'selector':'.story','style':{'prop':'order','is':'1'}}],{'attrs':{'data-info':'story'}}),
  o('specs','Measurements','Dimensions and materials, then the price',[.4,.9,0,-.2],[0,-2,2],'Dimensions and materials come before the price.',[{'selector':'.specs','style':{'prop':'order','is':'1'}}],{'attrs':{'data-info':'specs'}})]),
 dict(id='action', name='Buy action', ask='How loudly should the page ask?', scope='Price block and page bottom', options=[
  o('inline','One button by the price','A single button next to the price',[.2,0,.4,0],[1,0,2],'Exactly one buy button, placed with the price, and no fixed bar.',[{'selector':'.buy-btn','count':{'is':1}},{'selector':'.sticky','exists':False}],{'slots':{'buy':buy,'sticky':''}}),
  o('sticky','Always in view','The button by the price, and a bar that stays at the bottom',[.7,.3,1,-.5],[2,-2,0],'A bar with the product name, price and buy button stays at the bottom of the screen.',[{'selector':'.sticky .buy-btn','exists':True}],{'slots':{'buy':buy,'sticky':'<div class="sticky"><span>Fold lounge chair · €1,480</span><button class="buy-btn" data-act="add">Add to bag</button></div>'}}),
  o('quiet','A quiet link','A text link instead of a button',[-.7,-.5,-1,.7],[-2,2,-1],'The buy action is a text link; there is no filled button and no fixed bar.',[{'selector':'.buy-link','exists':True},{'selector':'.buy-btn','exists':False}],{'slots':{'buy':'<a href="#" class="buy-link" data-act="add">Add to bag</a>','sticky':''}})]),
 dict(id='delivery', name='Delivery and returns', ask='When should people learn what delivery costs?', scope='Next to the buy action', options=[
  o('upfront','Stated beside the button','Time, cost and returns in three lines',[.5,.6,.3,-.3],[2,-1,2],'Delivery time, delivery cost and the return period are readable without opening anything.',[{'selector':'.dl li','count':{'min':3}}],{'slots':{'delivery':'<ul class="dl"><li>Delivered in 2 to 3 weeks</li><li>Delivery €60, carried to the room you choose</li><li>30 days to send it back</li></ul>'}}),
  o('fold','One tap away','A closed section that opens in place',[0,-.2,0,.1],[1,1.5,1],'Delivery and returns open in place from a labelled control beside the buy action.',[{'selector':'.dl-fold summary','exists':True}],{'slots':{'delivery':'<details class="dl-fold"><summary>Delivery and returns</summary><p>Delivered in 2 to 3 weeks. Delivery is €60, carried to the room you choose. You have 30 days to send it back.</p></details>'}}),
  o('link','On another page','A link to the delivery policy',[-.5,-.7,-.3,.4],[-1,1,-2],'A link to the delivery and returns policy sits beside the buy action.',[{'selector':'.dl-link','exists':True}],{'slots':{'delivery':'<a href="#" class="dl-link">Delivery and returns</a>'}})]),
 dict(id='type', name='Typography', ask='Which voice fits the brand?', scope='Product title and brand name', options=[
  o('serif','High-contrast serif','Thin and thick strokes, like a magazine title',[-.6,-.3,-.2,1],[0,2,0],'The product title is set in Bodoni Moda.',[{'selector':'.ttl','style':{'prop':'font-family','includes':'Bodoni Moda'}}],{'attrs':{'data-type':'serif'},'vars':{'--fd':"'Bodoni Moda'"}}),
  o('sans','Plain sans','Even strokes that stay readable when small',[.5,.3,.2,-.5],[2,0,2],'The product title is set in Hanken Grotesk.',[{'selector':'.ttl','style':{'prop':'font-family','includes':'Hanken Grotesk'}}],{'attrs':{'data-type':'sans'},'vars':{'--fd':"'Hanken Grotesk'"}}),
  o('condensed','Tall condensed','Narrow, loud letters, like a poster',[.3,.4,.5,.1],[1,1,-1],'The product title is set in Sofia Sans Extra Condensed.',[{'selector':'.ttl','style':{'prop':'font-family','includes':'Sofia Sans Extra Condensed'}}],{'attrs':{'data-type':'condensed'},'vars':{'--fd':"'Sofia Sans Extra Condensed'"}})]),
 dict(id='colour', name='Colour', ask='What should the page feel like before you read it?', scope='Whole page', options=[
  o('white','White and green','White page, one green for every action',[.4,.2,.3,-.4],[2,-1,1],'Page ground is #FFFFFF and the action colour is #1F5A3A.',[{'selector':':root','style':{'prop':'background-color','is':'#FFFFFF'}}],{'vars':{'--g':'#FFFFFF','--t':'#151515','--a':'#1F5A3A','--oa':'#FFFFFF'}}),
  o('paper','Warm paper','Off-white ground, dark brown text',[-.3,-.1,-.1,.4],[0,1,2],'Page ground is #F6F1E7.',[{'selector':':root','style':{'prop':'background-color','is':'#F6F1E7'}}],{'vars':{'--g':'#F6F1E7','--t':'#1E1B16','--a':'#1E1B16','--oa':'#F6F1E7'}}),
  o('ink','Dark room','Near-black ground, brass for actions',[-.7,-.4,-.2,.8],[-1,2,-1],'Page ground is #16181D.',[{'selector':':root','style':{'prop':'background-color','is':'#16181D'}}],{'vars':{'--g':'#16181D','--t':'#ECE7DD','--a':'#E3B76A','--oa':'#16181D'}})]),
 dict(id='nav', name='Navigation', ask='How much of the shop should stay in view?', scope='Top bar, every page', options=[
  o('full','Every category visible','Seating, tables, lighting, storage and the journal in the bar',[.6,.7,.1,-.3],[2,-1,1.5],'At least five category links are in the bar.',[{'selector':'.nv .links a','count':{'min':5}}],{'slots':{'navlinks':'<nav class="links" aria-label="Shop"><a href="#">Seating</a><a href="#">Tables</a><a href="#">Lighting</a><a href="#">Storage</a><a href="#">Journal</a></nav>'}}),
  o('minimal','Name, menu and bag','Categories sit behind a menu',[-.6,-.8,-.3,.5],[-1,2,0],'Only the name, a labelled menu button and the bag show in the bar.',[{'selector':'.nv .menu','exists':True},{'selector':'.nv .links a','count':{'is':0}}],{'slots':{'navlinks':'<button class="menu" data-act="toggle" data-target="menu" aria-expanded="false">Menu</button><div class="menu-panel" data-panel="menu" hidden><a href="#">Seating</a><a href="#">Tables</a><a href="#">Lighting</a><a href="#">Storage</a><a href="#">Journal</a></div>'}})]),
]
J = lambda t: dict(text=t, basis='judgement', evidence=[], challenged_by=[])
reasons = {
 'purchase': dict(gallery=J('Someone close to buying wants to check angles quickly without losing the main picture.'), info=J('A visitor who arrives ready to buy should not have to scroll to learn the price.'), action=J('On a long product page the button scrolls away. A bar keeps the next step one tap from anywhere.'),
   delivery=J('Delivery cost is part of the price. Stating it before the bag avoids a surprise at the last step.'), type=J('Prices, options and delivery terms are small text. Even strokes keep them readable.'), colour=J('One colour kept for actions makes the next step easy to find on a quiet page.'), nav=J('Visible categories let someone who came for a chair notice the table that goes with it.')),
 'desire': dict(gallery=J('One picture, given room, lets the object be looked at the way it would be in a shop window.'), info=J('A brand nobody knows yet has to give a reason to care before it names a price.'), action=J('A loud button turns an introduction into a pitch. The action stays available without competing with the object.'),
   delivery=J('Terms stay one tap away: findable for anyone who wants them, without turning the first screen into small print.'), type=J('Thin and thick strokes carry the editorial associations a design brand trades on.'), colour=J('A dark ground makes a pale object glow and slows the page down.'), nav=J('A quiet bar keeps attention on the piece. People browse less; that is the price of focus.')),
 'certainty': dict(gallery=J('People deciding on an expensive piece want every angle and the scale in a room before they commit.'), info=J('The first question about furniture is whether it fits. Measurements answer it before anything else is worth reading.'), action=J('One clear button, where the decision is made, is enough for someone who will read the whole page anyway.'),
   delivery=J('For a large item, how it arrives and whether it can go back are part of the decision.'), type=J('Tables of measurements need letters that hold up at small sizes.'), colour=J('A warm, low-glare ground suits long reading and keeps wood tones honest.'), nav=J('Someone researching will compare with other pieces, so the way to them stays visible.')),
}
def cite(goal, d, basis, ev=(), against=()):
    reasons[goal][d].update(basis=basis, evidence=list(ev), challenged_by=list(against))
# Only where a reviewed Atlas record says the same thing. Everything else stays our judgement.
cite('purchase','delivery','measured',['baymard:cart-abandonment-rate'])
cite('certainty','delivery','measured',['baymard:cart-abandonment-rate'])
cite('certainty','gallery','measured',['baymard:ensure-sufficient-image-resolution-and-zoom'])
cite('purchase','gallery','measured',['baymard:ensure-sufficient-image-resolution-and-zoom'])
cite('purchase','type','advice',['nng:legibility-readability-comprehension'])
cite('certainty','type','advice',['nng:legibility-readability-comprehension'])
cite('purchase','nav','measured',['nng:hamburger-menus'])
cite('certainty','nav','measured',['nng:hamburger-menus'])
cite('desire','nav','judgement',[],['nng:hamburger-menus'])
cite('desire','delivery','judgement',[],['baymard:cart-abandonment-rate'])
EV={'baymard:cart-abandonment-rate':('Baymard Institute: cart abandonment statistics','https://baymard.com/blog/cart-abandonment-rate'),
 'baymard:ensure-sufficient-image-resolution-and-zoom':('Baymard Institute: product image resolution and zoom',None),
 'nng:legibility-readability-comprehension':('Nielsen Norman Group: legibility, readability and comprehension',None),
 'nng:hamburger-menus':('Nielsen Norman Group: hamburger menus and hidden navigation','https://www.nngroup.com/articles/hamburger-menus/')}
pack = dict(format='visual-consensus/pack', version='0.2', id='shop', revision=1, name='Furniture product page',
 summary='A product page for one chair. A shop that wants orders, a young brand that wants to be remembered, and an expensive piece people research.', brand='Halden (fictional)', renderer='template',
 objectives=[dict(id='purchase', name='Sell the product', who='A design shop with steady traffic that wants more completed orders', line='Make the next step obvious.'),
  dict(id='desire', name='Build desire', who='A young brand that has to be remembered before it is compared', line='Make the object unforgettable.'),
  dict(id='certainty', name='Answer every doubt', who='An expensive piece that people research for weeks', line='Leave no question unanswered.')],
 traits=['pace','density','push','formality'],
 trait_words=dict(pace=['slow and atmospheric','quick and direct'], density=['plenty of empty space','a lot of information at once'], push=['letting people come to you','asking for the sale early'], formality=['everyday and plain','formal and composed']),
 basis=dict(measured='Measured in a published study', research='Published research', standard='Published standard', advice='Published expert advice', observed='Seen on a live site we looked at', judgement='Our design judgement'),
 dimensions=dims,
 controls=[dict(id='space', name='Spacing', low='Tighter', high='Airier', css_var='--sp', min=.6, max=1.6, step=.05, default=1, targets=['nav','gallery','info']),
  dict(id='density', name='Picture size', low='Taller pictures', high='Shorter pictures', css_var='--dn', min=.75, max=1.5, step=.05, default=1, targets=['gallery']),
  dict(id='scale', name='Title size', low='Smaller', high='Larger', css_var='--ts', min=.7, max=1.3, step=.05, default=1, targets=['type','info']),
  dict(id='action', name='Button prominence', low='Quieter', high='Louder', css_var='--ap', min=.7, max=1.5, step=.05, default=1, targets=['action'])],
 reasons=reasons, evidence={k:({'label':v[0],'url':v[1]} if v[1] else {'label':v[0]}) for k,v in EV.items()},
 clashes=[dict(id='quiet-link', when=dict(action='quiet', delivery='link'), text='The buy action is a quiet link and the delivery terms are on another page. Someone ready to buy has to hunt twice.', fix=dict(delivery='fold')),
  dict(id='specs-single', when=dict(info='specs', gallery='single'), text='Measurements come first, but there is only one picture to check them against.', fix=dict(gallery='grid')),
  dict(id='serif-specs', when=dict(type='serif', info='specs'), text='Measurements lead the page, in a voice chosen for atmosphere. The title and the table will pull in different directions.', fix=dict(type='sans'))],
 critical=dict(purchase=['action','delivery','info'], desire=['gallery','info','colour'], certainty=['info','delivery','gallery']),
 must_work=dict(purchase=['Add to bag works from every place it appears and shows the new count.','Delivery cost is stated before checkout.','The bag opens and closes with a keyboard.'],
  desire=['Pictures keep their proportions on every screen.','Text stays readable on the dark ground.','Everything works without animation.'],
  certainty=['Every dimension and material is text, not part of a picture.','Delivery time, cost and returns are stated in words.','The measurements can be read with a screen reader.']),
 tokens=dict(type=dict(serif=dict(display='Bodoni Moda', text='Hanken Grotesk'), sans=dict(display='Hanken Grotesk', text='Hanken Grotesk'), condensed=dict(display='Sofia Sans Extra Condensed', text='Hanken Grotesk')),
  colour=dict(white=dict(ground='#FFFFFF', text='#151515', action='#1F5A3A', onAction='#FFFFFF'), paper=dict(ground='#F6F1E7', text='#1E1B16', action='#1E1B16', onAction='#F6F1E7'), ink=dict(ground='#16181D', text='#ECE7DD', action='#E3B76A', onAction='#16181D'))),
 template=dict(html=html, css=css, slots=dict(sticky='')))
io.open('packs/shop.json', 'w', encoding='utf-8', newline='\n').write(json.dumps(pack, ensure_ascii=False, indent=1))
print('shop pack written', len(json.dumps(pack)))
