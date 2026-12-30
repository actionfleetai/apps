// Words about one thing, for hangman and word search. Written by hand: single
// words that a family knows, 3 to 14 letters, all valid words. A list never has
// one thing under two spellings, or a word next to its own plural.
//
// The names are in British English, as the games' own text is. The words are
// those that Britain and America both know, and spell alike: no "plow", no
// "colour", no "lorry" and no "zucchini".

export interface Category {
  id: string;
  name: string;
  /**
   * Small letters, a space between two words, in the order of the alphabet. One
   * word may hold another, as "sunshine" holds "sun": a word search takes one.
   */
  words: string;
}

const cache = new Map<Category, readonly string[]>();
/**
 * The words of a category as a list. Ask for at least 5 letters for hangman:
 * "yew" and "sty" are misery there. Every category has more than 40 of those.
 */
export function wordsIn(category: Category, shortest = 3): readonly string[] {
  let words = cache.get(category);
  if (!words) cache.set(category, (words = category.words.split(' ')));
  return shortest > 3 ? words.filter((word) => word.length >= shortest) : words;
}

export const CATEGORIES: readonly Category[] = [
  {
    id: 'animals',
    name: 'Animals',
    words:
      'aardvark alligator alpaca anteater antelope ape armadillo axolotl baboon badger bat bear beaver bison boar bobcat ' +
      'buffalo bull bullfrog calf camel caribou cat chameleon cheetah chimpanzee chipmunk cobra cow coyote crocodile ' +
      'deer dingo dinosaur dog dolphin donkey dormouse elephant elk fawn ferret foal fox frog gazelle gecko gerbil ' +
      'gibbon giraffe goat gopher gorilla groundhog hamster hare hedgehog hippopotamus horse hyena iguana impala jackal ' +
      'jackrabbit jaguar kangaroo kitten koala lamb lemur leopard lion lizard llama lynx mammoth manatee marmoset ' +
      'meerkat mink mole mongoose monkey moose mouse mule newt ocelot opossum orangutan otter panda panther pig piglet ' +
      'platypus polecat pony porcupine puma puppy python rabbit raccoon ram rat rattlesnake reindeer rhinoceros ' +
      'salamander seal sheep shrew skunk sloth snake squirrel stoat tadpole tapir terrapin tiger toad tortoise turtle ' +
      'viper vole wallaby walrus warthog weasel whale wolf wolverine wombat yak zebra',
  },
  {
    id: 'birds',
    name: 'Birds',
    words:
      'albatross blackbird bluebird budgerigar buzzard canary cassowary chickadee chicken cockatoo condor cormorant ' +
      'crane crow cuckoo curlew dove duck eagle egret emu falcon finch flamingo goldfinch goose grouse gull hawk hen ' +
      'heron hornbill hummingbird ibis jackdaw jay kestrel kingfisher kite kiwi kookaburra lapwing lark macaw magpie ' +
      'mallard martin mockingbird moorhen nighthawk nightingale nuthatch oriole osprey ostrich owl parakeet parrot ' +
      'partridge peacock pelican penguin petrel pheasant pigeon plover puffin quail raven roadrunner robin rook rooster ' +
      'sandpiper seagull skylark snipe sparrow starling stork swallow swan swift tern thrush toucan turkey vulture ' +
      'wagtail warbler woodpecker wren',
  },
  {
    id: 'sea',
    name: 'In the sea',
    words:
      'anchovy anemone angelfish barnacle barracuda blowfish clam clownfish cockle cod conch coral crab crayfish ' +
      'cuttlefish dogfish dolphin eel flounder grouper haddock halibut herring jellyfish kelp krill limpet lionfish ' +
      'lobster mackerel manatee marlin mussel narwhal nautilus octopus orca oyster pilchard plaice plankton porpoise ' +
      'prawn pufferfish ray salmon sardine scallop seahorse seal seaweed shark shrimp skate snapper sole sponge sprat ' +
      'squid starfish stingray sturgeon sunfish swordfish trout tuna turbot turtle urchin walrus whale whelk whiting',
  },
  {
    id: 'bugs',
    name: 'Bugs and crawlers',
    words:
      'ant aphid bedbug bee beetle bluebottle bumblebee butterfly caterpillar centipede chrysalis cicada cockroach ' +
      'cricket damselfly dragonfly earthworm earwig firefly flea fly glowworm gnat grasshopper grub honeybee hornet ' +
      'horsefly housefly inchworm lacewing larva locust louse maggot mantis mayfly midge millipede mite mosquito moth ' +
      'pupa scarab scorpion silkworm slug snail spider tarantula termite tick wasp weevil worm',
  },
  {
    id: 'farm',
    name: 'On the farm',
    words:
      'bale barley barn barnyard beehive bull calf cart cattle chick chicken corn cow cowbell cowshed crop dairy donkey ' +
      'drake duck duckling ewe farmer farmhouse farmyard fence field foal fodder furrow gander gate goat goose gosling ' +
      'grain greenhouse harrow harvest hay hayloft haystack heifer hen herd horse lamb livestock mare meadow milk mule ' +
      'oats orchard paddock pasture pig piglet pigsty pony ram rooster rye saddle scarecrow scythe seed sheaf sheep ' +
      'sheepdog shepherd silo sow stable stallion straw sty tractor trough turkey watermill wheat windmill wool yoke',
  },
  {
    id: 'fruit',
    name: 'Fruit and nuts',
    words:
      'acorn almond apple apricot avocado banana blackberry blackcurrant blueberry boysenberry cantaloupe cashew cherry ' +
      'chestnut clementine coconut cranberry currant damson date elderberry fig gooseberry grape grapefruit greengage ' +
      'guava hazelnut honeydew kiwi kumquat lemon lime loganberry lychee mandarin mango melon mulberry nectarine olive ' +
      'orange papaya peach peanut pear pecan persimmon pineapple pistachio plantain plum pomegranate prune quince raisin ' +
      'raspberry redcurrant satsuma strawberry tamarind tangerine walnut watermelon',
  },
  {
    id: 'vegetables',
    name: 'Vegetables, herbs and spices',
    words:
      'artichoke asparagus basil bean broccoli cabbage caraway cardamom carrot cauliflower cayenne celeriac celery chard ' +
      'chickpea chicory chive cinnamon cloves coriander corn cress cucumber cumin dill endive fennel garlic ginger gourd ' +
      'horseradish kale kohlrabi leek lemongrass lentil lettuce marjoram mint mushroom mustard nutmeg okra onion oregano ' +
      'paprika parsley parsnip pea pepper peppercorn potato pumpkin radish rosemary saffron sage shallot sorrel soybean ' +
      'spinach sprout squash tarragon thyme turmeric turnip watercress yam',
  },
  {
    id: 'kitchen',
    name: 'In the kitchen',
    words:
      'apron blender bottle bowl cabinet canister carafe casserole chopsticks colander corkscrew counter cup cupboard ' +
      'cutlery dish dishcloth dishwasher fork freezer fridge funnel glass grater griddle grill jar jug kettle knife ' +
      'ladle larder lid microwave mixer mug napkin oven pan pantry pitcher plate platter pot refrigerator saucepan ' +
      'saucer shelf sieve sink skewer skillet spatula spoon steamer stove strainer tablecloth tablespoon tap teacup ' +
      'teapot teaspoon thermos tin toaster tongs tray tureen whisk wok',
  },
  {
    id: 'food',
    name: 'Good to eat',
    words:
      'bacon bagel baguette biscuit bread broth burger burrito butter casserole cereal cheese cheeseburger chop chowder ' +
      'chutney coleslaw couscous cracker crepe croissant crouton crumpet curry dumpling egg falafel fritter goulash ' +
      'gravy ham hamburger hummus kebab ketchup lasagna macaroni marmalade mayonnaise meatball muffin mustard noodle ' +
      'oatmeal pancake pasta pickle pie pizza popcorn porridge pretzel quiche ravioli rice risotto roast salad salami ' +
      'salsa sandwich sauce sausage soup spaghetti steak stew sushi syrup taco toast tofu tortilla waffle yogurt',
  },
  {
    id: 'sweets',
    name: 'Sweets and baking',
    words:
      'almond bonbon brownie bun butterscotch cake caramel cheesecake chocolate cinnamon cobbler cocoa coconut cone ' +
      'cookie cream crumble cupcake custard dessert doughnut dumpling eclair flapjack flour fruitcake fudge ginger ' +
      'gingerbread gumdrop honey icing jam jelly lollipop macaroon marshmallow marzipan meringue mint molasses mousse ' +
      'muffin nougat nutmeg pancake parfait pastry peppermint pie praline pudding scone sherbet shortbread shortcake ' +
      'sorbet spice sponge sprinkle strudel sugar sundae syrup tart toffee topping treacle trifle truffle turnover ' +
      'vanilla wafer',
  },
  {
    id: 'weather',
    name: 'Weather and seasons',
    words:
      'autumn avalanche balmy barometer blizzard blustery breeze breezy bright chill chilly climate cloud cloudburst ' +
      'cloudy cold cool cyclone damp deluge dew downpour drizzle drought dry dusty flood fog foggy forecast freezing ' +
      'frost frosty gale gust gusty hail hailstone haze hazy heat humid humidity hurricane ice icicle icy lightning mild ' +
      'mist misty monsoon muggy overcast puddle rain rainbow raindrop rainfall rainstorm shower sleet slush smog snow ' +
      'snowdrift snowfall snowflake snowstorm snowy spring squall storm stormy summer sun sunny sunrise sunset sunshine ' +
      'temperature thaw thermometer thunder thunderbolt thundercloud thunderstorm tornado typhoon warm warmth waterspout ' +
      'whirlwind wind windy winter',
  },
  {
    id: 'music',
    name: 'Musical instruments',
    words:
      'accordion bagpipe banjo bass bassoon bell bongo bugle carillon castanet celesta cello chime clarinet clavichord ' +
      'concertina cornet cowbell cymbal drum dulcimer euphonium fiddle fife flute glockenspiel gong guitar harmonica ' +
      'harmonium harp harpsichord horn kazoo keyboard lute lyre mandolin maraca marimba oboe ocarina organ panpipe piano ' +
      'pianoforte piccolo pipe recorder saxophone sitar snare spinet synthesizer tambourine timpani triangle trombone ' +
      'trumpet tuba ukulele vibraphone viol viola violin whistle xylophone zither',
  },
  {
    id: 'notes',
    name: 'Music and dance',
    words:
      'alto anthem ballad ballet band bar baritone bass beat blues bolero calypso carol choir chord chorus clef composer ' +
      'concert conductor dance duet encore fandango fanfare flamenco foxtrot gavotte gospel harmony hornpipe hum hymn ' +
      'jazz jig lullaby march mazurka melody metronome minuet music musician note octave opera orchestra overture polka ' +
      'quartet quintet rap reggae rhythm rock rumba salsa samba scale serenade shanty singer sonata song soprano swing ' +
      'symphony tango tempo tenor treble trio tune verse vibrato waltz',
  },
  {
    id: 'trees',
    name: 'Trees and woods',
    words:
      'acacia alder almond apple ash aspen avocado balsa balsam banyan baobab beech birch boxwood cacao cedar cherry ' +
      'chestnut coconut conifer cottonwood cypress dogwood ebony elder elm eucalyptus fig fir ginkgo hawthorn hazel ' +
      'hemlock hickory holly hornbeam jacaranda juniper larch laurel lemon lime linden magnolia mahogany mango mangrove ' +
      'maple mimosa mulberry myrtle oak olive orange palm peach pear pecan pine plum poplar redwood rosewood rowan ' +
      'sandalwood sassafras sequoia spruce sycamore tamarind teak walnut willow yew',
  },
  {
    id: 'flowers',
    name: 'Flowers',
    words:
      'amaryllis anemone aster azalea begonia bluebell buttercup camellia carnation chrysanthemum clematis clover ' +
      'cornflower cowslip crocus cyclamen daffodil dahlia daisy dandelion delphinium dogwood edelweiss forsythia ' +
      'foxglove freesia fuchsia gardenia geranium gladiolus goldenrod hawthorn heather hibiscus hollyhock honeysuckle ' +
      'hyacinth hydrangea iris jasmine larkspur lavender lilac lily lobelia lotus magnolia marigold narcissus nasturtium ' +
      'oleander orchid peony petunia phlox poinsettia poppy primrose rhododendron rose snapdragon snowdrop sunflower ' +
      'tulip verbena violet wallflower wisteria zinnia',
  },
  {
    id: 'garden',
    name: 'In the garden',
    words:
      'bee bench berry birdbath bloom border bulb bush butterfly compost deck earth fence fern flower flowerbed ' +
      'flowerpot fork fountain garden gardener gate gazebo gnome grass greenhouse hammock hedge hedgehog herb hoe hose ' +
      'hutch insect ivy lattice lawn leaf manure moss mower mulch mushroom nectar orchard patch path patio pebble ' +
      'perennial pergola petal plant planter pollen pond pruning rake robin rockery root rosebush seed seedling shed ' +
      'shovel shrub slug snail soil spade sprinkler sprout stem swing terrace thorn toad topiary trellis trowel vine ' +
      'watering weed wheelbarrow worm',
  },
  {
    id: 'space',
    name: 'Space',
    words:
      'alien antenna asteroid astronaut astronomer astronomy atmosphere aurora comet constellation corona cosmic ' +
      'cosmonaut cosmos countdown crater crescent eclipse equinox galaxy gravity heliosphere launch lunar meteor ' +
      'meteorite meteoroid moon moonlight nebula nova observatory orbit planet planetarium planetoid probe pulsar quasar ' +
      'radiation ring rocket satellite shuttle sky solar solstice space spacecraft spaceship spacesuit star starlight ' +
      'stratosphere sun sunspot supernova telescope universe vacuum weightless zodiac',
  },
  {
    id: 'sport',
    name: 'Sport',
    words:
      'aerobics archer archery arena athlete badminton ball baseball basketball bat bowling boxing canoe champion ' +
      'climbing coach court cricket croquet cycling dart decathlon discus dive diving fencing football goal goalkeeper ' +
      'golf gymnast gymnastics handball helmet hockey hurdle javelin jockey jog judo karate kayak lacrosse lap league ' +
      'marathon medal net netball paddle pentathlon pitcher polo pool puck racket referee relay rink rowing rugby ' +
      'running sailing score skateboard skating skier skiing slalom snowboard soccer softball sprint squash stadium ' +
      'surfing swimming team tennis tournament track trampoline trophy umpire volleyball whistle winner wrestling',
  },
  {
    id: 'games',
    name: 'Games and toys',
    words:
      'ball balloon blocks board bowling card charades chess counter crayon crossword cube dice doll domino drum ' +
      'hopscotch jigsaw joker juggling kazoo kite knight leapfrog marbles maze pawn pinball player playground playhouse ' +
      'poker puppet puzzle quiz racket rattle riddle rocket rook scooter score seesaw skateboard skittles slide snap ' +
      'solitaire spinner sticker swing tag teddy tile token top toy trampoline trick tricycle wagon whistle winner yoyo',
  },
  {
    id: 'clothes',
    name: 'Things to wear',
    words:
      'anorak apron bandanna belt beret blazer blouse bonnet boot bow bracelet cap cape cardigan cloak clog coat cravat ' +
      'dress earmuffs earring glove gown hat helmet hood jacket jeans jersey jumper kilt kimono leggings leotard loafer ' +
      'mitten moccasin necklace necktie nightgown overalls overcoat pants parka poncho pullover raincoat ring robe ' +
      'sandal sari sarong sash scarf shawl shirt shoe shorts skirt slipper smock sneaker sock sombrero stocking suit ' +
      'sunglasses sunhat sweater sweatshirt swimsuit tiara tie tights tracksuit trousers tunic turban tuxedo underwear ' +
      'uniform vest visor waistcoat watch wristband',
  },
  {
    id: 'jobs',
    name: 'Jobs',
    words:
      'accountant actor actress architect artist astronaut astronomer author babysitter baker barber barista beekeeper ' +
      'biologist blacksmith bricklayer builder butcher butler captain carpenter cartoonist cashier chauffeur chef clerk ' +
      'coach cobbler composer cook dancer decorator dentist designer detective diver doctor driver editor electrician ' +
      'engineer farmer firefighter fisherman florist gardener geologist glazier grocer hairdresser inventor janitor ' +
      'joiner journalist judge lawyer librarian lifeguard locksmith lumberjack magician mason mechanic messenger miner ' +
      'musician nurse optician painter paramedic pharmacist photographer physicist pilot plasterer plumber poet porter ' +
      'postman potter printer professor programmer ranger receptionist reporter sailor scientist sculptor secretary ' +
      'shepherd shopkeeper singer soldier surgeon surveyor tailor teacher translator umpire veterinarian waiter waitress ' +
      'watchmaker weaver welder writer zookeeper',
  },
  {
    id: 'house',
    name: 'Around the house',
    words:
      'armchair attic balcony banister basement basket bathroom bathtub bed bedroom blanket blind bookcase brick broom ' +
      'brush bucket candle carpet ceiling cellar chair chandelier chest chimney clock closet corridor cot couch cradle ' +
      'cupboard curtain cushion desk door doorbell doormat doorstep drawer dresser duster duvet fan fireplace floor ' +
      'foyer furnace garage gutter hall hallway hearth hinge kitchen ladder lamp lampshade latch laundry lobby loft ' +
      'lounge mantelpiece mat mattress mirror mop nursery ornament pantry pillow pillowcase porch portrait quilt ' +
      'radiator roof room rug shelf shower shutter sofa staircase stairs stool study table tap telephone television tile ' +
      'toilet towel vacuum vase wall wallpaper wardrobe washbasin window windowsill',
  },
  {
    id: 'tools',
    name: 'Tools and the workshop',
    words:
      'adhesive anvil auger awl axe bellows bolt brace bracket chainsaw chisel clamp crowbar cutter drill file glue ' +
      'grinder hacksaw hammer handle handsaw hatchet hinge hook jigsaw ladder lathe level lever magnet mallet nail nut ' +
      'paintbrush pickaxe pincers plane pliers plunger pocketknife pulley punch ratchet rivet rope ruler sander ' +
      'sandpaper saw sawdust scissors scraper screw screwdriver shears shovel sledgehammer stapler tape template toolbox ' +
      'trowel tweezers washer wedge wheelbarrow winch wire workbench wrench',
  },
  {
    id: 'school',
    name: 'At school',
    words:
      'algebra alphabet arithmetic assembly atlas backpack bell biology blackboard book bookcase calculator chalk ' +
      'chemistry class classmate classroom clay compass crayon desk dictionary diploma drawing encyclopedia eraser essay ' +
      'exam experiment fraction geography geometry globe glue grammar graph gymnasium headmaster history homework ink ' +
      'kindergarten laboratory learn lesson library locker lunch lunchbox map mathematics music notebook number page ' +
      'paint paper pen pencil physics playground poem poster principal project pupil question quiz read reading report ' +
      'ruler satchel school schoolbag schoolbook science scissors spelling student sum teacher term test textbook ' +
      'timetable tutor uniform vocabulary whiteboard workbook write writing',
  },
  {
    id: 'body',
    name: 'The body',
    words:
      'ankle arm artery back beard bladder bone brain brow calf cheek chest chin dimple ear earlobe elbow eye eyeball ' +
      'eyebrow eyelash eyelid face finger fingernail fingerprint fingertip fist foot forearm forehead freckle gum hair ' +
      'hand head heart heel hip jaw jawbone kidney knee kneecap knuckle leg lip liver lung mouth muscle nail navel neck ' +
      'nerve nose nostril palm rib ribcage scalp shin shoulder skeleton skin skull sole spine stomach temple tendon ' +
      'thigh throat thumb thumbnail toe toenail tongue tonsil tooth vein waist wrist',
  },
  {
    id: 'colors',
    name: 'Colours',
    words:
      'amber amethyst apricot aqua aquamarine auburn azure beige black blue bronze brown buff burgundy buttercup caramel ' +
      'cerise charcoal cherry chestnut chocolate copper coral cream crimson cyan ebony ecru emerald fawn fuchsia gold ' +
      'green hazel honey indigo ivory jade khaki lavender lemon lilac lime magenta mahogany maroon mauve mustard navy ' +
      'olive orange peach pearl periwinkle pink plum purple raspberry red rose ruby russet rust saffron salmon sand ' +
      'sapphire scarlet sepia sienna silver tan tangerine taupe teal terracotta topaz turquoise ultramarine umber ' +
      'vermilion violet white yellow',
  },
  {
    id: 'travel',
    name: 'Getting about',
    words:
      'airliner airport airship ambulance automobile balloon barge bicycle bike boat bridge bus cab camper canoe car ' +
      'caravan carriage cart chariot coach convertible crossroads ferry freighter glider gondola helicopter highway ' +
      'hovercraft hydrofoil jeep jet kayak limousine locomotive minibus moped motorbike motorboat motorcycle parachute ' +
      'pedal pickup plane raft railway road rocket rowboat sailboat scooter seaplane ship shuttle sidecar skateboard ' +
      'sled sledge sleigh snowmobile stagecoach station steamboat steamship submarine subway suitcase tandem tanker taxi ' +
      'ticket toboggan traffic trailer train tram tricycle trolley truck tugboat tunnel unicycle van wagon wheel yacht ' +
      'zeppelin',
  },
  {
    id: 'ship',
    name: 'All at sea',
    words:
      'admiral afloat aft anchor ballast barge beacon bilge bosun bow bowsprit bridge buoy cabin capstan captain cargo ' +
      'compass coxswain crew cruise current cutter deck dinghy dock dory figurehead fisherman flag flagship fleet ' +
      'flotilla fog foghorn galleon galley gangplank hatch helm hold horizon hull island jetty jib keel knot lagoon ' +
      'lifeboat lifebuoy lighthouse logbook mainsail marina mariner mast mate mermaid mooring navigator net oar ' +
      'overboard periscope pier pirate plank port porthole propeller quay raft reef regatta rigging rope rowboat rudder ' +
      'sail sailor schooner shipwreck shipyard shore skipper sloop spinnaker spyglass starboard stern stowaway submarine ' +
      'tide tiller treasure tug voyage wake wave wharf wheel wreck yacht',
  },
  {
    id: 'castle',
    name: 'Castles and knights',
    words:
      'archer axe banner banquet baron battlement cannon castle catapult cavalry chain chalice chamber champion charger ' +
      'chariot chivalry coronation countess courtier crest crossbow crown crusade dagger dragon drawbridge duchess duel ' +
      'duke dungeon earl emperor empress falconer feast flag fortress gatehouse gauntlet goblet halberd helmet herald ' +
      'horse jester joust keep king kingdom knight knighthood lady lance longbow lord mace maiden majesty mantle ' +
      'medieval minstrel moat monarch noble page palace parapet peasant pennant pikeman portcullis prince princess ' +
      'quarterstaff queen quest rampart realm regal royal saddle scroll shield siege spear spur squire stable standard ' +
      'steed sword tapestry throne torch tournament tower treasure trumpet tunic turret visor',
  },
  {
    id: 'tales',
    name: 'Fairy tales',
    words:
      'apple beanstalk beast bewitch broomstick castle cauldron charm coach cottage crown crystal curse damsel dragon ' +
      'dwarf elf enchant enchanted enchantress fable fairy fairyland folklore forest frog genie ghost giant gingerbread ' +
      'gnome goblin godmother goose griffin harp hero hunter imp king knight lamp leprechaun magic magical magician ' +
      'mermaid mirror monster myth nightingale nymph ogre orphan palace phoenix pixie poison porridge potion prince ' +
      'princess pumpkin quest riddle ring rose slipper sorcerer sorceress spell spindle sprite stepmother storyteller ' +
      'sword tale tower treasure troll unicorn villain wand warlock werewolf wish witch wizard wolf woodcutter',
  },
  {
    id: 'seaside',
    name: 'At the beach',
    words:
      'bay beach bikini boardwalk boat breakwater breeze bucket cave clam cliff coast cockle cove crab deckchair dolphin ' +
      'driftwood dune ferry fish flag flipper gull hotel island jellyfish kite lagoon lemonade lifeguard lighthouse ' +
      'limpet lotion mussel ocean paddle palm parasol pebble pelican picnic pier postcard promenade raft reef rock ' +
      'sailboat sand sandal sandcastle sandwich sea seagull seashell seashore seaside seawater seaweed shade shell shore ' +
      'shovel snorkel spade splash starfish sunburn sunglasses sunhat sunscreen sunshade sunshine surf surfboard surfer ' +
      'surfing swim swimmer swimming swimsuit tan tide towel umbrella volleyball wade wave windsurfing yacht',
  },
  {
    id: 'land',
    name: 'Hills, rivers and wild places',
    words:
      'avalanche bay beach bluff bog boulder brook canyon cape cascade cave cavern chasm cliff coast continent coral ' +
      'crag crater creek crevasse dale dell delta desert dune estuary fjord foothill forest geyser glacier glade glen ' +
      'gorge grassland gully headland heath highland hill hilltop horizon iceberg inlet island isthmus jungle knoll ' +
      'lagoon lake lowland marsh marshland meadow mesa moor mountain mountainside oasis ocean outback pass pasture peak ' +
      'peninsula plain plateau pond prairie quicksand rainforest ravine reef ridge river riverbank savanna shore spring ' +
      'steppe strait stream summit swamp tundra valley volcano wasteland waterfall wetland wilderness woodland',
  },
  {
    id: 'treasure',
    name: 'Gems, metals and rocks',
    words:
      'agate alabaster amber amethyst aquamarine basalt beryl brass bronze carnelian chalk chromium clay coal cobalt ' +
      'copper coral crystal diamond emerald flint fossil garnet gem gemstone gold granite graphite gravel gypsum iron ' +
      'jade jasper jet jewel lead limestone lodestone magnesium malachite marble mercury mica mineral moonstone nickel ' +
      'nugget obsidian onyx opal pearl pebble peridot pewter platinum pumice pyrite quartz radium rhinestone rock ruby ' +
      'sandstone sapphire shale silver slate soapstone steel talc tin titanium topaz tourmaline turquoise uranium zinc ' +
      'zircon',
  },
  {
    id: 'camping',
    name: 'Camping and hiking',
    words:
      'adventure axe backpack badge binoculars bivouac blanket boot bridge brook cabin camera camp camper campfire ' +
      'campground campsite canoe canteen canvas chipmunk cliff climb cocoa compass creek ember explore explorer firewood ' +
      'fishing flashlight forest frog glade groundsheet guide hammock hatchet hike hiker hill hillside hook insect kayak ' +
      'kettle kindling knapsack knot lake lamp landmark lantern log map marshmallow matches meadow moon mosquito ' +
      'mountain mug nature outdoors owl paddle path peg picnic pinecone pocketknife pole raft ranger rope rucksack scout ' +
      'signpost sleep smoke star stove stream summit sunrise tent thermos torch track trail trek tripod twig walk ' +
      'waterfall waterproof whistle wilderness wildlife woodland',
  },
  {
    id: 'stage',
    name: 'Circus and theatre',
    words:
      'acrobat actor actress aisle applause artist audience backstage balcony ballerina balloon band bareback bow cannon ' +
      'carnival carousel cast chorus circus clown comedian comedy costume cue curtain dancer director drama elephant ' +
      'encore fanfare footlights hoop intermission juggle juggler lion magician makeup marionette mask matinee melodrama ' +
      'microphone mime music musical orchestra ovation overture pantomime parade performer play playwright plot poster ' +
      'premiere prompter prop puppet puppeteer rehearsal ringmaster ringside rope scene scenery script seat singer ' +
      'somersault spotlight stage stagehand stilt stunt tamer tent ticket tightrope tragedy trapeze trick tumbler ' +
      'understudy unicycle usher ventriloquist wig wings',
  },
  {
    id: 'party',
    name: 'Celebrations',
    words:
      'anniversary balloon banner banquet barbecue bell birthday bonfire bouquet bow bride bridegroom bunting cake ' +
      'candle card carnival carol celebration ceremony champion chocolate clown confetti cookie costume cracker cupcake ' +
      'dance decoration dinner disco dress fair feast festival firecracker firework float friend fun game garland gift ' +
      'gingerbread greeting guest hat holiday holly host hostess icing invitation jelly joke juggler lantern laughter ' +
      'lemonade magician mask mistletoe music napkin nutcracker ornament parade parcel party picnic pinata popcorn ' +
      'present pudding pumpkin punch puppet ribbon ring sandwich sleigh snowman song sparkler speech stocking streamer ' +
      'supper surprise sweets tinsel toast toy treat turkey wedding whistle wish wrapping wreath',
  },
  {
    id: 'science',
    name: 'Science',
    words:
      'acid alloy ampere anatomy astronomy atom axis bacteria balance battery beaker biologist biology botany burner ' +
      'carbon catalyst cell charge chemical chemist chemistry circuit compass compound crystal current data density ' +
      'diagram dissolve electric electricity electron element energy engine enzyme equation evaporate evidence evolution ' +
      'experiment eyepiece filter flask force formula fossil freeze frequency friction fuse gas gear gene genetics ' +
      'geology gravity helium hydrogen hypothesis insulator iron laboratory laser lens lever light liquid litmus magnet ' +
      'magnetism matter mercury metal microbe microscope mineral mixture molecule motor neon neutron nitrogen nucleus ' +
      'observe orbit oxygen particle pendulum physicist physics pipette polymer pressure prism proof proton pulley radar ' +
      'radiation reaction robot salt scientist solid solution sound spectrum steam telescope temperature theory ' +
      'thermometer turbine vaccine vibration volt voltage water wavelength weight',
  },
];
