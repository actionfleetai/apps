// Plurals, past tenses and the like. Only make.mjs, block.ts and the tests read this.

const listed = (text: string): ReadonlySet<string> => new Set(text.trim().split(/\s+/));

/**
 * Every word that this may be a form of, right or not: "run", "runn" and
 * "runne" for "running".
 */
export function stemsOf(word: string): string[] {
  const stems = new Set<string>();
  const cut = (ending: string) => (word.endsWith(ending) ? word.slice(0, -ending.length) : '');
  if (!word.endsWith('ss')) {
    stems.add(cut('s'));
    if (/(s|x|z|ch|sh|o|i)es$/.test(word)) stems.add(cut('es'));
    if (word.endsWith('ies')) stems.add(`${cut('ies')}y`);
    if (word.endsWith('ses')) stems.add(`${cut('ses')}sis`);
    if (word.endsWith('ves')) stems.add(`${cut('ves')}f`).add(`${cut('ves')}fe`);
  }
  if (word.endsWith('ae')) stems.add(cut('e'));
  if (word.endsWith('men')) stems.add(`${cut('men')}man`);
  if (word.endsWith('lice')) stems.add(`${cut('lice')}louse`);
  if (word.endsWith('ying')) stems.add(`${cut('ying')}ie`);
  for (const ending of ['ed', 'ing', 'er', 'est']) {
    const stem = cut(ending);
    // Nor is "feed" a form of "fee".
    if (stem.length < 2 || (stem.length === 2 && stem.endsWith('e'))) continue;
    stems.add(stem).add(`${stem}e`);
    if (/(.)\1$/.test(stem)) stems.add(stem.slice(0, -1));
    if (stem.endsWith('i')) stems.add(`${stem.slice(0, -1)}y`);
    if (stem.endsWith('ck')) stems.add(stem.slice(0, -1));
  }
  stems.delete(word);
  return [...stems].filter((stem) => stem.length > 1);
}

/** These look like a form of another word, and are words of their own all the same. */
export const STANDS = listed(`
  acting algae amazing arms bathing bearing bedding beginning being besides blessed blessing boring bowling boxing briefing building
  camping ceiling charming climbing clothes clothing contest cooking cooler crooked crossing cunning cutting dancing digest diver doer
  drawing dressing dryer earnest earring evening exciting farming feeling filling finding fishing flipper forest frosting gamer gardening
  gathering glasses goods greeting harvest heading headquarters hearing helping herring his holding honest housing icing inning
  interest its jeans landing learning lice lighting lining liver marketing meaning meeting men missing modest morning news number oats
  offering offing opening outing outskirts packing painting pants parking physics politics pressing pricing priest princess protest
  pudding racing railing rasher rating reading recording request rigging rubbing rugged running sailing saying scissors seating setting
  sewing shipping shopping shorts shoulder sibling singing skating skiing slacker sometimes spelling spring stairs standing stocking
  stranger stuffing swimming tanner temper tempest thanks themselves thing timing tired topping training trimmer trousers tweed underlying
  understanding uprising warning wedding wicked willing wiring women wording wretched writing yearling
`);

/**
 * What takes -er and -est in good English. The public lists have "rubiest",
 * "leftest" and "wronger" too: those are in no list of common words.
 */
export const COMPARES = listed(`
  few late low nice old safe wide big close easy fast hard high large long near slow soon far farth furth cheap clear early great quick
  short simple small fine huge new pale rare ripe wise bald deep eerie fair full icy loud poor rich rosy bleak blond blunt brisk clean
  dizzy faint foggy funny gusty happy heavy juicy light moist muggy nasty quiet rainy rocky salty sandy scary silly sleek slick snowy spicy
  stern swift tasty windy young strange breezy bright chilly clever cloudy creepy dreamy frosty narrow skinny sleepy slight speedy spooky
  stormy strong handsome thirsty dry able blue cute dire free odd pure rude shy sly sore sure tame true vile cool airy ample bold brave busy
  calm cold cozy cosy crude damp dark dear dense dim dull edgy fat firm fit fond foul grave gray grey hazy hot keen kind lazy lean loose
  lush mad mean mild neat nippy noble nosy oily puny red sad sick soft spry stale tall taut tense tidy tiny ugly vague vain wary warm wavy
  weak wet white wild wily zany angry baggy black bland bossy brief broad bulky bumpy burly bushy canny chewy coarse corny crazy crisp cruel
  curly dingy dirty dusty empty fancy feeble fierce fishy flaky flat frail fresh fussy fuzzy gaudy gentle giddy glad gloomy grand green grim
  grimy gruff hairy handy hardy harsh hasty hefty hilly hoarse holy humble itchy jolly jumpy lanky leafy little lofty lousy lowly lucky lumpy
  meek merry messy milky moody mouldy muddy murky mushy musty naughty needy nifty nimble noisy nutty perky pesky petty picky plain plump
  polite pretty proud pudgy puffy pushy quaint ready remote risky roomy rough round rowdy runny rusty sassy scarce scant seedy severe shady
  shaky shallow sharp shiny showy slim slimy smart smelly smoky smooth soggy sorry sound spare stark steady steep stiff stout subtle sunny
  supple surly sweet tacky tart thick thin tight tough tricky warty weary weedy weird witty worthy brainy brawny catchy chatty cheery chubby chunky
  clumsy common costly crafty cranky creaky creamy crunchy crusty dainty drafty dreary dressy drowsy filthy flashy flimsy floppy fluffy
  frilly friendly frisky frizzy frothy fruity glossy greasy greedy grisly gritty groovy grouchy grubby grumpy guilty healthy hearty hungry
  kindly likely lively lonely lovely mellow mighty mossy pleasant prickly rubbery scrawny scruffy shabby shaggy shrewd shrill sincere skimpy
  slippery sloppy snappy sneaky spotty squeaky steamy sticky stingy straight strict stuffy sturdy tender touchy trendy uneasy unhappy unlucky
  unruly untidy wealthy wobbly
  beefy choosy crummy drab earthy goofy haughty hip knotty lengthy loony manly phony plush racy saucy savvy sketchy snug sparse staunch
  stealthy stocky thorny thrifty timely trashy unlikely weighty wordy
`);

/** Nouns, and a few others, that common lists turn into verbs: nobody says "snailing" or "barbered". */
export const NO_VERBS = listed(`
  aide alibi amnesty antique apparel ash asphalt ballast barber bean beard beaver beetle bell bench berry berth bicycle bike birch bird
  blob blouse blue bobsled bone brisk broadside brocade bronze brunch buffalo bugle bull bulldog bulletin bus bush bushel buss cab cable
  caddie candle cane canker cannon canoe canopy canvas cape capsule cartoon cashier castle catcall caucus census chaff cheek cheese chin
  chow chrome chum cinch cinder cipher circuit clerk cloth clue coal cocoon cod coke concert concrete contour cop cord corn corset costume
  cotton cow crab crater crayon crest crew crimson crust cub culture deed demise devil dew diagram diesel din discord disuse ditto dog doll
  dome domicile dude dynamite essay evidence eyeball finesse finger flannel flute flux foal footnote forearm forest fowl fox fruit fur gang
  gangrene garage garb garland gazette geld gentle ghost glamour glass glory glove goose gown gravel gravy green grime grouse gruel guest
  gull guy hackney hallmark halter hare hat hay haze hive holiday honey horde horse horseshoe hostel hostess huff hunger hurrah husband husk
  hymn hyphen jack jackknife jade jaundice jaunt jaw jazz jelly jig jigsaw jinx job joint jolly joy juice junket keen kennel keyboard keynote
  kiln kite knee kneecap knife knight kosher ladder lamb lard lazy leaflet league leash leverage limber lime lip lipstick lord mace machine
  mantle manure marble martyr mascara matte megaphone mellow midwife mike mildew mire moon mortar mothball mound mouse mousse mule muscle
  mush native neck negative nerve nettle network nitrate noise noodle nut oar okay opaque orphan outfit paddock palm pancake panhandle
  pantomime parcel pasture pearl pebble pellet pension people pep peril peroxide phony pig pike pillow pinion pink placard plane plateau
  platoon pole polka pouch pup putty pyramid quarry queen quest rabbit racket raft ramrod rat reef renegade reverence rice ridge rift room
  rook rouge ruff rut safari salve satin savage savvy scab scallop scarf scythe seam sepulchre shaft shark shin shirt shoal shrill shrimp
  sick silver skunk sky slab slate sled sleet sleigh slum smock snail snake snowplow snug sod solace sole solo spade spangle speck spice
  splint spruce squall squire squirrel stale stalemate steppe steward stiff stilt straw suction suffix suite summer syringe taboo tango
  tassel telescope tenant tent tenure tide tiff tinsel toboggan toe toilet tomahawk tomb tongue transit travesty tree trellis trench troupe
  trowel truant truck true tub tube turf twig twinge umpire upstart vagabond valet valve van vat vein vice video videotape vision visa vise
  voodoo wanton weasel weekend welt whale whisker wholesale wig wildcat windmill window witch wood
`);

/** Yet these are said. */
export const VERBS = listed(`
  bearded biked biking bronzed caddying canoeing cocooned concerted corded costumed cowed crested crusted cultured dogged domed dynamited
  evidenced fluted forested foxed furred ganged garlanded ghosted ghosting gloved hackneyed holidaying honeyed hungered jaded jaundiced
  jazzed jellied jinxed jobbing jointed knifed knighted leashed leveraged limbered limbering machined machining marbled martyred mellowed
  mellowing mildewed muscled networked networking orphaned outfitted palmed peopled plateaued quarried quarrying questing rafting ridged
  rutted scalloped silvered sledding snaked snaking soloing spangled spiced stilted telescoped tented toeing trucking tubing umpired
  umpiring videotaped videotaping whaling whiskered witching wooded
`);
