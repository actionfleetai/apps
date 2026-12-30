// Two kinds of words, written by hand: those newer than the two public lists, and
// those that SCOWL puts at the wrong level. It has "princess" behind "syntax".
// Only make.mjs reads this. The levels are those of common.ts; the words under 0
// are valid, but not common.
//
// "app+s" stands for "app" and "apps".
export const MORE: Readonly<Record<0 | 1 | 2 | 3, string>> = {
  1: `
    acid acorn actor adult airplane airport alligator alphabet amazing anchor angel anger ankle ant anymore ape app+s apron arcade archer armchair arrow
    astronaut attic aunt auntie+s axe baby babysitter+s backpack backyard+s bacon badge bag bait bake baker bakery balcony bald ballerina ballet balloon
    bamboo banana bandage bandit barber bare bark barn barrel baseball basement basket basketball bat bath bathrobe bathroom bathtub beach bead beak
    bean beanstalk+s beard beast beat beaver bedroom bedspread bedtime bee beef beetle bell belly belt bench bend bent berry bib bicycle bike bikini
    billion bird birth birthday biscuit bishop bitter blackberry blade blanket blast blaze blender+s blew blind blink blizzard blonde blood bloom
    blossom blouse blueberry blush boast bodyguard boil bone bonfire bookcase bookshelf bookshop bookstore+s boost booth boring born boss bounce bouncy
    bowl bowling boyfriend bracelet brain brake brave bread breakfast breath breathe breeze brick bride broccoli broom brownie brush bubble buckle bud
    buffalo builder bulb bull bulldog bullet bumblebee bump bumper bun bunch bunny burger burn burst bush butcher butter butterfly buzz bye cab cabbage
    cabin cabinet cactus cage cake calf calm camel camera camp camper campfire+s camping campsite+s canary candle candy cannon canoe canyon cap cape
    caramel cardigan career careless carnival carpenter carpet carriage carrot cart cartoon cash castle caterpillar cattle cauliflower cave ceiling
    celebrate celery cement centipede cereal champion chat checkers cheek cheeky cheer cheerful cheese cheeseburger cheesecake+s cheesy chef cherry
    chess chest chestnut chew chick chicken chief chili chill chilly chimney chimpanzee chin chipmunk chocolate choir chore cinema cinnamon circus clap
    classmate classroom claw clay cliff climb clip cloak closet cloth clothes clothespin clothing cloud cloudy clown clumsy coach coal coast coaster
    coat cob cobbler cockroach cocoa coconut cod coin collar comb comedy comfort comic cone cook cookbook cooker cookie cooking cool copper cord cork
    corkscrew corn cot cottage cotton couch cough cousin cow coward cowboy cowgirl crab crack cracker cradle crane crawl crayon cream creek creepy crib
    cricket crocodile crow crowd crown cruel crumb crunchy crust cub cube cucumber cuddle cuddly cupboard cupcake+s curl curly curtain curve cushion
    custard cute cyclist dad daddy dagger dairy daisy dance dancer dancing dandelion darkness dash daughter dawn daylight daytime deck deer delicious
    den dent dentist desert dessert detective diamond diary dice diesel dig dim diner dinghy dinosaur dip dirt disco dish dishwasher ditch dive dizzy
    dock doctor dodge doll dollhouse+s dolphin donkey doorbell+s doorstep doorway dot dough doughnut dove downhill downstairs drag dragon dragonfly
    drain drawer dreadful dress dresser dressing drift drill drip driveway drizzle drum drummer drumstick duck duckling dumpling dust dusty dwarf eagle
    ear earn earphone+s earthworm echo eel egg eighteen eighth eighty elbow elephant eleven elf email+s+ed+ing engine envelope exam explore eyeball
    eyebrow eyelash eyelid fabric fairy fairyland+s fake fang fantasy farmer farmhouse+s farming farmyard+s fat faucet feast feather female fence fern
    ferry festival fetch fever fiction fiddle fierce fifteen fifth fifty fig fighter fin fingernail fingertip firefly fireman fireplace firework
    fisherman fishing fist flame flamingo flannel flap flashlight flea flip flock flood florist flour flower flowerpot+s fluffy flute foam fog fold
    folder fool football footprint footstep forehead forest fork fort forty fossil fountain fourteen fox freckle freeze freezer fridge+s friendship frog
    frost frosting frosty froze frozen fruit fruitcake+s fuel funnel fur furniture galaxy gallery gallon garage gardener garlic gate gaze gazelle gem
    gentle gentleman gently ghost giant gift gigantic giggle ginger gingerbread giraffe girlfriend glasses glider glove glow glue goal goalie goat
    goblin godfather godmother gold golden goldfish golf goodbye goodness goodnight goose gorilla graduation gram grandchild grandfather grandma+s
    grandmother grandpa+s grandson granny grape grapefruit grass grasshopper gravel gravy greeting grill grin grip grocer grocery groom guest guilty
    guitar gull gum gutter gym gymnasium gymnast gymnastics ha hail hairbrush haircut hairdresser hairdryer+s hairy halfway hallway ham hamburger hammer
    hammock hamster handbag handmade handsome happiness harbor hare harvest hatch hawk hay haystack headache headband+s headlight headphone heal heap
    heaven hedgehog heel helicopter helium helmet hen herd hero hey hi hiccup highway hike hillside hilltop+s hip hippo+s hippopotamus hobby hockey hog
    hollow homemade homework honey hood hoof hook hoop hoot hop hopscotch horn hornet horror horseback horseshoe hose hotdog+s household housewife howl
    hug hum hunger hungry hunter hurricane hurt hut iceberg icicle icy igloo injury ink insect internet iron island ivy jacket jail jam jar jaw jazz
    jealous jeep+s jelly jellybean+s jellyfish jet jewel jigsaw jingle jockey jog jolly journey jug juggle juggler juice juicy jumper jungle kangaroo
    kennel ketchup kettle kick kidney kindness kingdom kiss kit kitchen kite kitten kitty kiwi knee knife knight knit knob knot koala lab lace ladder
    ladle ladybird+s ladybug lake lamb lamp lane lantern lap laptop+s lasagna+s laugh laughter laundry lava lavender lawn lawyer layer leak lean leap
    leapfrog leather leftover+s lemon lemonade leopard lettuce librarian lick lid lifeboat lifeguard lighthouse lightning lime limousine lion lip
    lipstick lit lizard llama loaf lobby lobster locker lollipop lonely lonesome loud loudness lovely luggage lullaby lumberjack lump lunchbox+es
    lunchtime lung macaroni mackerel magazine magical magician magnet maid mailbox mailman male mall mane maple marble marker marmalade mask mat mate
    math mattress maze meadow meal meat meatball+s medal medicine melody melon melt mend menu meow mermaid merry mice microwave mild milk milkshake+s
    miner mint miracle mirror mist mitten mixture mobile mole mom mommies mommy monk monkey monster mood moon moonlight mop mosquito moss moth motorbike
    motorboat+s motorcycle mountain mouse mousetrap mud muddy muffin mug mule mum mummy muscle museum mushroom mustache mustard mystery nacho+s nail
    nanny nap napkin neat necklace needle neighbor nephew nest newspaper nickel nickname nightgown nightmare nineteen ninety nod noodle noon nose
    nostril notebook nugget nurse nursery nut oak oar oatmeal oats ocean octopus ok olive onion online orange orangutan orchard orchestra ostrich otter
    ouch outdoor outfit oven overcoat owl oyster paddle pail paint paintbrush+es painter+s painting pajamas pal palace pale palm pan pancake panda
    panther pantry paperclip+s parade parking parrot parsley partner passenger password pasta paste pastry pat patchwork pavement paw pea peaceful peach
    peacock peanut pear pearl peas pebble pedal peek peel pelican pencil penguin penny pepper peppermint pepperoni+s perfume pest pet petal piano pickle
    picnic pie pig pigeon piglet+s pillow pilot pin pinch pine pineapple pinecone+s pink pinwheel+s pirate pistachio pitcher pizza plate platform player
    playful playground playhouse playmate playtime plum pocketbook pod pointy poison polar policeman polish polite pond pony poodle popcorn poppy
    popsicle+s porch porcupine pork porridge postcard postman pot potato pottery pour powder prayer pretend pretzel priest prince princess prison prize
    proud pudding puddle puff pump pumpkin pup puppet puppy purple purse puzzle pyramid queen quilt rabbit raccoon+s racing rack rail railroad railway
    rainbow raincoat raindrop rainy raisin rake ram ramp raspberry rat rattle raven recipe reindeer restaurant restroom+s rhino rhinoceros rhyme rib
    ribbon rice rich riddle rider rip ripe roar roast rob robber robe robin robot rock rocket rocky roller roof rooster rope rose rosy rotten rub ruby
    rude rug runner runway rust rusty sack saddle safari sail sailboat sailing sailor salad salmon salsa salt salty sand sandal sandbox+es sandcastle+s
    sandpaper sandwich sandy sang sank sapling sash sauce saucepan saucer sausage scar scare scarecrow scarf scarlet scary schoolbag+s schoolboy
    schoolgirl+s schoolyard+s scissors scoop scooter scoreboard+s scorpion scout sea seafood seagull+s seahorse+s seal seashell seashore seasick seaside
    seat seed seesaw selfie+s seventeen seventh seventy sew shade shadow shake shampoo shark shave shed sheep sheriff shine shiny shipwreck shirt shoe
    shopkeeper shore shoulder shout shovel shower shrimp shrub shy sick sidewalk sigh silk silver sing singer singing sink sip sir sister sixteen sixty
    skate skateboard skating skeleton ski skiing skin skinny skip skirt skull skunk sky slam sled sleeper sleepover+s sleepy sleeve sleigh slice slid
    slide slim slipper slippery slug smart smartphone+s smell smog smoke smoothie+s snack snail snake snap sneak sneaker sneaky sneeze snore snow
    snowball snowboard+s snowfall snowflake snowman snowmen snowstorm snowy snuggle soak soap soar sob soccer sock socket soda sofa soil soldier someday
    song sore soul soup sour spaceship spacesuit+s spade spaghetti spark sparkle spicy spider spill spin spinach spinning spit splash sponge spooky
    spoon sport spray sprinkle sprinkler spy squash squeak squeeze squid squirrel stack stadium stair staircase stairs stairway stale stallion stamp
    star stare starfish starlight statue steady steak steam steamboat+s steel stem stepsister stew sticker sticky sting stir stocking stolen stomach
    stool storm stormy storybook stove stranger straw strawberry strip studio submarine subway suck sunburn sundae sunflower sunglasses sunlight sunny
    sunrise sunscreen sunset sunshine supper surf surfboard surfer+s swam swamp swan swap swarm sweat sweater sweatshirt+s sweep sweet sweetcorn
    sweetheart sweetie+s swim swimmer+s swimming swimsuit+s swing sword swordfish syrup tablecloth tablespoon tablet tag tail tailor tale tall
    tambourine tame tan tangerine tap tasty taxi teacup teammate teapot tear teaspoon teddy teen teenage teenager telescope temple tennis tent tenth
    terrible terrific terrify text+ed+ing thick thief thigh thirst thirsty thirteen thirty throat throne thumb thumbnail+s thunder tickle tide tidy
    tiger tile tiny tire tired tissue toad toast toaster toddler toe toenail toffee toilet tomato tongue tool toothache toothbrush toothpaste toothpick
    torch tore torn tornado tortoise tour tourist towel tower toy tractor trail trailer trainer trampoline tray treasure treehouse+s treetop triangle
    tribe tricycle trim trombone trophy trousers trout trumpet tub tube tug tulip tuna tunnel turf turkey turnip turtle tutor twig twin twinkle ugliest
    umbrella uncle underwater underwear unicorn unlucky upstairs vacuum valentine valley vampire vanilla vase vegetable velvet vest vet village vine
    vinegar vineyard violet violin visitor volcano volleyball vowel waffle wag wage wagon waist waiter waitress wake wallet wallpaper walnut waltz wand
    wardrobe wasp waterfall watermelon wave wax weak web wedding weed weekly weigh wet whale wheat wheelchair whip whirlpool whisker whisper whistle
    wicked wig wiggle wildlife windmill windowsill+s windy wing wink winner wipe witch wizard wobble wobbly woke wolf wonderland wood woodland
    woodpecker wool workshop worm wrap wrapper wrench wrist wristband+s wristwatch xylophone yacht yak yard yarn yawn yay yeah yell yoga yogurt yolk yum
    yummy zebra zigzag zip zipper zombie zoo zookeeper+s zoom zucchini
  `,
  2: `
    abbey aboard absence absolutely academy access accordion account accurate achieve acre acrobat acting activity actress actual addition adjust
    admiral adopt adorable adore advance advantage advertise advise affect afford afloat agreement aide airbag+s airline aisle alley alloy almighty
    almond altar alter although alto altogether aluminum ambition ambulance amen amethyst amiss amount amuse anchovy ancient angle announce annual
    antelope anthem anyplace apartment apologize appeal appreciate approach approve apricot aqua aquamarine aquatic argument arise ark armor armory
    aroma arrange artery artichoke article artwork+s asparagus aspen assistant assume asteroid athlete attach attempt attend attention attitude attract
    attractive auburn audience aurora author automatic automobile available avalanche avatar+s avenue average award awhile awkward axed azalea azure
    baboon babysat babysit+s+ting bachelor background backstage backup+s bade badger badminton bagel bail balance bale ballad ballpark+s ban banjo
    banker barbecue bareback barge barista+s barley barnacle barnyard baron basic basically basil basin baton beacon beanbag+s beanie+s beech beehive
    beet behavior beige benefit beret besides bid billboard bind bingo birch bison blackbird blacksmith bladder blazer bleat blend blimp
    blog+s+ger+gers+ged+ging blot bluebell bluebird bluff blunt blur blurry boar boardwalk bobcat boiler bonnet boomerang borne botany boulder bound
    bounty bouquet boxer boxing brag braid bran brat bravo breach breadcrumb+s breadstick+s breakwater breezy brew brewery bribe bricklayer bridegroom
    brief briefly broadcast bronze brook broth brow browser+s buddy budget bugle bulge bulk bully bunker buoy burial burner burrito+s business busload+s
    butler butte buttercup buzzard byte cacao cafe+s calcium calculate canal cane canvas capable caper capital carat caravan cargo carnation carol
    carousel+s carp carpool+s cartoonist carve cascade cashew cashier casserole cassette catalog cauldron+s cavern cease cedar celeb+s cell cellar cello
    central century certain chainsaw chameleon champ chandelier channel chaos chapter character charcoal charger+s chariot chauffeur checklist+s
    checkmate+s checkout cheddar cheetah childcare chime chirp chisel chivalry choke chowder chrome citizen claim clam clan clarinet classy clerk
    closely clove clover cloves clutch coastal coax cobra coil collapse collection colorful colt column combine comeback comedian comet comfy command
    comment community company compare compass complain complaint complete completely concern concrete confident confirm confuse confusion connect
    consider contact contain content continue control convenient convince cope copycat+s coral core correctly cosmonaut costume cottonwood cougar
    counselor countdown county couple coupon courthouse courtyard cove coworker+s coyote cranberry crate crater crayfish create creature credit crest
    crimson crisis crisp crocus croquet crossbow crowbar crumble cuff cuisine culture currant current curvy customer cutlery cutter cycle cyclone
    cypress daffodil daily dam damage dame dart data daycare+s debate debut decade decent decision decoy deeply defense definitely degree delay delete
    delivery demand demon department depend depot depth describe design desire desperate destiny detail detect develop device dew differ difference
    difficulty digit digital dill dime dimple dino+s direct direction directly director disagree disappear disaster disc discount discover discuss
    discussion disk dislike display distance distant disturb diver divide doable dodgeball+s dogwood dojo+s dome domino donor donut+s dorm+s
    download+s+ed+ing downpour downtown doze drawbridge dreamy driftwood drone droop duchess duel dues duet dugout duke dump dumpster+s dune duo dusk
    duty duvet+s dye earl earring earthquake easel ebony ebook+s eclipse edit edition editor education eerie effect effort eggplant elder eldest elect
    election electric elk elm elsewhere embarrass embassy ember emerald emergency emoji+s emperor enable enchant enchanted encourage engineer enormous
    ensure enter entire entirely entrance equal equally equipment error especially espresso+s eve event eventually evergreen ewe exact excellent
    exchange exile exist expand experience experiment expert explorer express extend extreme extremely fable fade failure fairly faith fajita+s falcon
    false familiar fashion fate fault feature fencing ferret figure final finale finch fir fireball+s fireflies firewall+s firewood firmly firstly
    fishbowl+s fitness flagship flake flank flare flatbread+s flee flex flexible flick flint flipper flyer+s foggy foil footballer+s force fore forearm
    foreign formal former forth fortress fortune foster fowl fraction frame freedom freestyle frequently funky furious fury gala galley gallop gamble
    gamer+s gander gasoline geek+s gelatin general generally genie genuine geologist gill giveaway+s glacier glade glare glee glen glide glitch+es
    global globe gnat goblet goddess gondola gong goodwill gopher gourd government gradually graduate granite graph grate grease greatly greenhouse
    greet grew griddle grind growl growth grub guacamole guarantee guardian guide guitarist gust gusty hack hacksaw hairstyle+s halftime halibut halo
    handball harmful harmless harmonica harp hashtag+s hatchet haunt haven haze hazel heading headmaster headset+s heartbeat heatwave+s heavenly hedge
    heir hem hemlock hence herb hickory highland hiker hinge hiss hive hoe holly hologram+s homeland homeless homepage+s hometown+s honeymoon hoodie+s
    hopefully host hostess hotline+s hound hourly hubcap+s hula hull humid hummus hump hush hyacinth hyena hymn hyper icing ideal identical idol iguana
    illegal image immediate imp impact importance impossible improve inbox+es include income increase indeed index indigo indoor info inform inland inn
    inner inning innocent input insert insist instant instantly intend introduce investor invitation invite iris isle issue itch ivory jackal jackpot
    jade jaguar janitor javelin jawbone jay jazzy jealousy jersey jewelry jig joint joker juggling jukebox+es junk karaoke karate kebab+s keyring+s
    khaki kiddo+s kilt kindle kingfisher kneecap knockout knowledge knuckle label labor lacrosse lagoon lair lance landing lastly latest latte+s lawsuit
    lease leash lecture ledge leek legal leggings level liar licorice lifelong lifespan+s lifetime light lilac lily limestone limit linen lint literally
    livestock local location lockdown+s locomotive locust loft logic logo+s lone loneliness lookout loom loose loser lotion lottery lotus lounge loyalty
    lure lute mace magenta maggot magnolia magpie mahogany maiden majesty major makeover+s makeup mammoth manage manager mango mangrove manner manor
    manual marathon marbles mare marigold marina marine maroon marrow marsh marshal marvel mascot mason mass massive mast material mayo mayonnaise
    meaning measure mechanic media medical medium meeting mega meltdown+s member meme+s memo memorial mention mere meringue mesh metal method microbe
    microphone microscope mime mini+s minibus minivan+s mink minnow minor mistletoe misty mite mixer moat mocha+s model modern moist moisture molasses
    moose moped moral motel motion movement mozzarella muggy mulch muse mussel mute mysterious nannies nation national natural naturally naval navy
    necktie nectar negative neon nerd+s nerdy netball newt niece nightclub nightlight+s nineteenth ninja+s ninth nonsense nope normally novel nowadays
    numb nutcracker nutmeg oasis obey object oboe observe obvious obviously occasion occur octave odor offering officer offline okra omit oops opal
    opening operate opinion option orchid ordinary organize original otherwise outback outdoors outer oval overalls overboard overcast overweight packet
    paintball+s pane paprika paragraph parakeet parasol parcel parka partly partridge patient patio pattern pause pawn paycheck+s payday+s peacefully
    pecan peck peekaboo peep peg peony per perch perform period permanent permission permit personal petunia pewter pharmacist pheasant phrase pi pickup
    pier pierce piggy pike pilgrim pillar pillowcase pinball pinky pint pita+s pixel+s pixie plank plankton plastic platinum platter playdate+s
    playlist+s playoff+s plaza plot plow plumber plunger plywood podcast+s podium pointless poker policy poll pollen polo poncho ponytail+s popular
    population popup+s porpoise portrait position positive possibly potter power powerful prairie prawn prepare press pressure prevent previous prey
    prime primrose prism private produce product program progress project prone proof proper property protect protection protest prove provide pruning
    publish puck pullover puma purpose quality quantity quartz queue quiche quicksand quinoa quote radish raft rainfall rainforest+s rainstorm ramen
    random range ranger ransom rap rapid rarely react reaction reality realize reap reasonable rebel reboot+s+ed+ing recall recap receive recently
    recognize recommend record recording recover reduce reed reef reel reflection refuse regal regret regular regularly reject relative reliable
    religion rely remain remix+es+ed+ing remote replace replay reply report request research resort respect result reveal review rhubarb rid ridge
    ridiculous rim rinse roam robbery rodeo rogue role rollercoaster+s rooftop+s rook roommate roost rosemary rouge route routine rowboat rowing rudder
    rugby rumor sage saint sake salami salute sample samurai sandstone sapphire sardine sari satin savage sawdust saxophone scale scallop scalp scan
    scent scrap screenshot+s scrub scuba sculptor seam seatbelt+s seating seawater seaweed secretary secure security seedling seek seize select selfless
    senator senior sensible sensitive sensor series seriously service settle several sewing shaft shanty shawl shepherd sherbet shield shift shin
    shoelace shoreline+s shortcut+s showcase showtime+s shrine shrink shutter shuttle sickness sidekick+s sieve signal signpost sill similar sincerely
    siren sitcom+s situation skewer skill skipper skydiving slap slate sleek sleepyhead+s slick slideshow+s slight slightly sloth smiley+s smock sneer
    snorkel snout society softball solid solitaire solution solve someplace somersault somewhat songwriter+s soot soprano sorcerer sorceress soulmate+s
    source southern spa spam sparkly sparrow spatula speaker spear specially speedy spice spite split spoiler+s spotlight spruce squall stable staff
    stagecoach stain standard stapler starship+s stepfather+s stepmother+s stitch stock stopwatch stork strainer strand strap stream streamer streetcar
    strength strict strike striker struck strum stump stylish subject subtitle+s succeed success successful sudoku+s suffer suggest suggestion suitable
    suitcase summertime sumo superhero+es superpower+s superstar supply support surface surfing survive sushi suspenders sway sweets swell swift symbol
    system tabletop+s taco tadpole takeaway+s takeout tango tank tanker target tart task tattoo teak tease tech technology tee tempo tend tepee term
    termite terrace thaw theory therefore thorn threat thriller throughout thus tiara tightrope tights timeline+s timeout+s timing tinsel tint title
    tofu token tomb tongs toolbox+es toolkit+s topaz topic topping tortilla total touchscreen+s tournament tow toxic trace track trader trait translate
    transport trapeze trial trillion trio tripod troll trophies truffle tsunami+s tuba tumbler tuner turbo turquoise turret tutu+s tuxedo tweezers
    twilight typhoon typical ukulele+s unable uncertain undefeated undercover underneath underpants uniform unique unit unite university unlike unlikely
    unpaid unpleasant unplug+s+ged+ging untie unusual unwanted upcoming update upload+s+ed+ing urchin username+s vaccine valuable value variety vary
    vast vault vegan+s veggie+s veil version via vibe+s videogame+s villa viola viper visa visible vision vital vivid voicemail+s volume vulture wacky
    wafer walkway+s walrus wannabe+s wart warthog+s watering weapon weave weaver webcam+s webpage+s website+s wedge weirdly werewolf western wetsuit+s
    wheelie+s whine whirl whirlwind whisk whiteboard+s widely widescreen widow wifi wildcard+s wilderness wildfire willing willow wireless within
    woodwind workbench workbook wove wrestling yam yearbook+s yeast yep yikes yippee yup zen zinc zipline+s zodiac
  `,
  3: `
    abbreviate abide abnormal abnormally abolish abolition absolute abstract absurd abysmal acacia+s academic accelerate acceptable acceptance
    accessible accidental accompany accomplish accord accordance accountant accumulate accuracy accurately accusation accuse accustom acoustic acquire
    acronym actively acute adapt adaptation additional adequate adequately adhere adjacent adjective adjustment admin administer admirable admiration
    admission admittedly adoption advent adverse adversely advisable advisor+s advisory advocate aerial aerobic aerobics aesthetic+s affair affection
    agate+s agency aggressive airbed+s airlock+s airship+s airshow+s akin alabaster+s alas albatross+es albeit alchemy alder+s algebraic algorithm alias
    align alignment allegation allege allegedly alleviate alliance allocate allocation allowable allowance alongside alpaca+s alphabetic alteration
    alternate amaryllis+es amateur ambassador ambient ambiguity ambiguous ambitious amend amendment amino ample anagram analog analogous analogue
    analogy analysis analyst analyze anarchy anatomy ancestor anecdote anemone+s angelfish+es anguish anime annoyance annually anomaly anonymous anorak
    anthology anticipate antidote antisocial anytime apathetic apathy aphid+s apocalypse apostrophe apparatus apparent apparently appearance append
    appendix applicable applicant appoint appraisal approval arbitrary arcane archaic archetype+s archive arguable arguably arithmetic array arrival
    arrogance arrogant artificial artistic arugula+s ascend aspect assault assembler assembly assert assertion assess assessment assign assignment
    assistance associate assumption assure aster+s asterisk astronomer atheism atheist atmosphere atomic atrium+s atrocity attachment attain attendance
    attendant attendee+s attorney attribute audible auger+s augur authentic authority authorize automate awareness awl+s axiom axolotl+s backdrop+s
    backflip+s backlog backspace backstories backstory bacteria bacterium baffle bagpipe+s baguette+s baklava balsa+s balsam+s banal bandwagon bandwidth
    bankrupt banner banyan+s baobab+s barbershop+s barcode+s baroque barrack barracuda+s barrier barrister basalt basis bassist+s basswood+s
    battlement+s baud beansprout+s beekeeper+s beep+s+ed+ing beetroot+s beforehand begonia+s behalf believer bellflower+s benchmark+s beneath beneficial
    bento beryl+s bias bidder+s biker+s bilge+s billfold binary binoculars bio biography biological biologist biology bionic birdbath+s bistro+s
    bitcoin+s bitmap+s bivouac+s bizarre blackcurrant+s blackmail blatant blatantly bling blockchain bloke+s blowfish+es bluebottle+s blurb blustery
    boba bobsleigh+s boggle bogus bolero+s bonanza+s bonbon+s bongo+s booker+s borderline bosun+s bot+s bouncer+s boundary bout bowsprit+s boxwood+s
    bracket braille brainwave+s breaker+s breakout+s breakup+s brethren brewer+s brigade brilliant brioche broadband broadly broomstick+s brownish
    brushstroke+s brutal buckthorn+s budgerigar+s buffer bulletin bullseye+s bunting+s burden burgundy buss bylaw+s byproduct+s calculus calypso+s
    camellia+s campaign campground+s candidate canonical capability capacity capitalism capitalist capstan+s capture carafe+s carbon cardio caregiver+s
    carillon+s carnelian+s cassowary castanet+s catalyst+s catcher+s category causal causality caution caveat cayenne ceasefire+s celeriac+s celesta+s
    cellular censor censorship centenary centrally centurion+s ceremony cerise+s certainty chai chairman chancellor chaotic charades chard+s charitable
    charity charter chatroom+s checksum chemical chia chickadee+s chickpea+s chicory chihuahua+s chinchilla+s chive+s chopsticks choral chrysalis+es
    churro+s chutney+s ciabatta cicada+s cilantro+s cinematic circuit circuitry circular circulate cite citron+s civil civilian civilize clarify clarity
    classical classify clause clavichord+s cleanly cleanup+s clearance clematis+es clementine+s cliche+s clickbait client climate clinic clinical
    clipart clipper+s clique cloning closure clownfish cluster coarse cockatoo+s cockerel+s cockle+s coherent coincide coleslaw+s collate colleague
    collective colony columbine+s columnist+s combat combo+s commence commentary commercial commission commitment committee commodity commonly communal
    communism communist compact comparable comparison compassion compatible compel compensate competence competent competitor compile compiler
    complacent complement completion complex complexity complicate compliment comply component compose composer composite compound comprehend compress
    comprise compromise compulsion compulsory compute conceal concede conceive concept conception conceptual concertina+s concerto conch+s concise
    conclude conclusion concur condemn condense condition condone conduct conductor conference confess confidence configure confine conflict conform
    confront congestion conjecture connection connector conscience conscious consensus consent consequent consist consistent console conspiracy constant
    constantly constitute constrain constraint construct consult consultant consume consumer container contempt contend contention contest context
    continent continual continuity continuous continuum contour contract contradict contrary contrast contribute contrive controller conundrum+s
    convention converse conversely conversion convert converter convey convict conviction cooperate coordinate copse+s copyright coriander cormorant+s
    cornflower+s corona+s corporate correction correlate correspond corrupt corruption cosmic cosmology cosplay council counsel courage courseware
    coursework courtesy courtier+s couscous couture coverage cowbell+s cowshed+s cowslip+s coxswain+s crass creation creative credible cress+es
    cricketer+s criteria criterion critical criticism criticize croissant+s crossover+s crouton+s crowdfunding crucial crucible+s cruelty crumpet+s
    cryptic crypto culprit cultural cumbersome cumin+s cumulative cunning cuppa curated curiosity curiously curlew+s currency currently curriculum
    cursor customary cutoff+s cuttlefish+es cyan+s cyberspace cyborg+s cyclamen+s cyclical cylinder cynic cynical dahlia+s dale+s damselfly damson+s
    database dataset+s deadline dealership+s debacle+s debatable debugger decathlon+s decimal deckchair+s declare decline decode decor decrease dedicate
    deduce deduction deem default defeat defect defective defensive deficiency define definite definition definitive defy degenerate degrade deity
    deletion deliberate delicate dell+s delphinium+s delusion demise demo+s democracy democratic demolish denote dense density departure dependence
    dependent deposit depress depression deprive derivative derive derogatory descend deserve designate desirable despair despise despite detach
    detectable detection detector deter determine deterrent detract devastate developer deviation devious devise devoid devote diagnosis diagnostic
    diagonal diagram dialect dialogue diameter dictate dictator dignity dilemma dimension dingo+es diplomatic dipper+s dire directive directory disable
    discard discharge discipline disclaimer disconnect discourage discovery discrete discretion disguise disgust dishcloth+s dishonest dismal dismiss
    disorder disposable disposal dispose dispute disregard disrupt disruption dissimilar distinct distinctly distort distortion distract distress
    distribute district ditto diverse diversity divert divine division divorce doctrine document dogfish+es dogma dole domain domestic dominant dominate
    don donation doormat+s dormouse dory dossier+s doubtful doubtless downright downside+s downtime downturn+s dramatic drastic drawback dreary drivel
    druid+s dual dubious duff dulcimer+s duly dungarees duplicate duration dustbin duster+s dynamic eagerly earbud+s earlobe+s earmuffs earwig+s eater+s
    eccentric eclair+s ecological ecology economic economical economy ecru+s edamame edelweiss+es editorial effective efficiency efficient ego egret+s
    elaborate elderberry elderflower elderly electoral electorate electron electronic elegant element elementary eligible eliminate elite elitist embed
    emerge eminent eminently emit emoticon+s emotion emotional emphasis emphasize empirical employ employee employer employment emu+s emulate emulation
    emulator enclose encode encounter endeavor endgame endless endlessly energy enforce engage enhance enjoyable enjoyment enlarge enlighten enormously
    entail enterprise entertain enthusiasm entirety entitle entity envisage epiphanies epiphany episode equality equate equation equivalent err
    erroneous esoteric essence essential establish estate estimate estimation estuary eternal eternity ethic ethical ethnic etymology eucalyptus
    euphonium+s euphoria evaluate evaluation evenly eventual evidence evident evidently evolution evolve exaggerate examiner exceed exception excess
    excessive excite excitement exclude exclusion exclusive executable execute executive exempt exhaust exhaustive exhibit exhibition existence
    exoplanet+s exotic expansion expedition expense expertise expire expiry explicit explicitly exploit explosion explosive expose exposure expression
    extant extension extensive extent external externally extinction extract extraction extraneous extremist eyeliner eyepiece+s facilitate facility
    factor factual factually faculty fairness falafel+s falconer+s fallacious fallacy famine fandango+s fandom+s fanfiction fascinate fatal fatuous
    faulty favorable feasible feat federal fedora+s feeble feedback feminist fender fennel+s fest+s fiance+s fiancee+s fictional fielder+s fife+s
    filmmaker+s filmmaking filter finalize finance financial finite firefighting firepower fiscal fjord+s flamenco+s flaw flowerbed+s fluent fluid
    focaccia foodie+s foosball forbade forbid forbidden forcibly forecast foreigner formally format formation formerly formula formulae forsythia+s
    fortnight fortunate forum foundation foxglove+s foxtrot+s fragile fragment framework frankly frantic fraud freaky freebie+s freelancer+s freesia+s
    frequency frequent friction frivolous frontline frustrate fuchsia+s function functional fundraiser+s fusion futile futon+s galactic galleon+s
    gameplay garble gatehouse+s gateway gavotte+s gazebo+s gecko+s gelato gemstone+s gender generalize generate generation generator generic generous
    genetic genome+s genre genuinely geode+s geography geology geometry geothermal gesture ghastly gibbon+s gigabyte+s ginkgo+s ginormous girly
    gladiolus+es glam glazier+s glean globally glorious glowworm+s goldenrod+s goldfinch+es goldmine+s gooseberry goosebumps gotcha goth govern governor
    grader+s gradual graffiti grant graphic graphical grassland+s grassroots gratefully gratuitous gravity greenfly greengage+s griffin+s gross grossly
    groundhog+s grownup+s guava+s guidance guideline gumball+s gusto gypsum+s hacker haiku+s hairspray+s halberd+s handbrake+s handheld handler
    handsaw+s handset+s hardcover+s harden hardship hardware harmonium+s harmony hasten hatred havoc hawthorn+s hayloft+s hazard hazelnut+s headcount+s
    header headless headscarf headscarves headteacher+s heartland+s heliosphere helpline+s henceforth hereby heresy heritage heroic hesitate hibiscus
    hideous hideously hierarchy highlight hilarious hindsight hipster+s historian historic historical hitherto hollyhock+s homecoming+s homegrown
    homeowner+s honesty honeybee+s honeydew+s honorary hopelessly horizontal hornbeam+s hornbill+s horrendous horrific horsefly hostile hotplate+s
    hotspot+s housefly housemate+s hoverboard+s hovercraft+s hubby humane humanity humankind humanoid+s hydrangea+s hydro hydrofoil+s hype hyped
    hyperlink+s hypocrisy hypocrite hypothesis hysterical ibis+es iconic idealistic ideally identifier identify identity ideology idiom ignorance
    ignorant illegally illiterate illogical illusion illustrate imaginary imbalance immature immense immensely immersive imminent immoral immortal
    immune impair impala+s imperative imperfect imperial impersonal implement implicit implicitly imply import impose impress impression impressive
    imprison improbable impulse inability inaccuracy inaccurate inadequate inane inbound incapable incentive inchworm+s incidence incident incidental
    incline inclusion inclusive incoherent incomplete incorrect increment incur indefinite indent indicate indication indicative indicator indictment
    indie indirect indirectly individual induce induction indulge industrial industry inequality inertia inevitable inevitably infallible infamous
    infantile infect infection infer inference inferior infinite infinitely infinity inflation inflexible inflict influence infographic+s informal
    informally infrequent ingenious ingredient inhabit inhabitant inherent inherently inherit inhibit inhibition initial initialize initially initiate
    initiative inject injustice innocence innovate innovation innovative innovator+s inquire inquiry insecure insertion insidious insight insightful
    insistence insofar inspect inspection install instance instinct institute instruct instrument insult insurance intact intake integer integral
    integrate integrity intellect intense intensely intensity intensive intent intention interact interface interfere interim interior internal
    internally internship+s interpret interrupt interval intervene interview intimate intrinsic intro+s intuitive invade invalid invalidate invaluable
    invariably invasion invention inverse invert invest investment invoke involve ion irate ironic irony irrational irrelevant irritate irritation
    isolate isolation jacaranda+s jackrabbit+s jalapeno+s jargon jasmine jasper+s jetpack+s jib+s joiner+s journalist joust+s joystick+s judgment
    jumpsuit+s junction justice justify juvenile kale karma katydid+s kazoo+s kernel kestrel+s keychain+s keystroke kohlrabi+es koi kombucha
    kookaburra+s krill+s kumquat+s laboratory lacewing+s lactose lain lampshade+s landfill+s landlord landscape lapwing+s larch+es larder+s largely
    larkspur+s lately latency latter laundromat+s lavatory layout layup leach leaderboard+s leadership leafhopper+s learner+s lecturer legally legend
    legendary legible legit legitimate lemur+s lenient leprechaun+s lesser lest lethal letterbox+es liability liable liaison liberal liberty lien
    lifebuoy lifestyle likelihood likewise limitation limpet+s linden+s linear lineup+s linguistic linkage lionfish+es liquid lisp literal literary
    literate literature litmus+es livestream+s loader lobelia+s locally locate lodestone+s loganberry logbook+s logical logically login+s logistics
    logout longbow+s loophole loosely loquat+s lowland+s luau+s ludicrous lychee+s lynx+es lyric macaron+s macaroon+s macaw+s machinery madness magma
    magnetic magnitude mainframe mainsail+s mainstream maintain majority malachite+s malicious malware management manatee+s mandarin+s mandate mandatory
    manga manifestly manifesto manipulate manpower mantis+es mantra+s manually maraca+s marginal marginally marimba+s marital marjoram+s marketing
    marlin+s marmoset+s marshland+s marvelous marzipan+s massively matcha matchup+s matinee+s matrix mature maximize maximum mayfly mazurka+s meaningful
    mechanical mechanism medic+s medieval meerkat+s meetup+s megabyte membership memorable mental mentality mentally merch mercury merely merge merit
    mesa+s messaging metadata metaphor meteoroid+s meter methane metric metronome+s mic+s mica+s midge+s mighty migrate migration mildly military
    millennial+s millipede+s mimic mimosa+s mindset+s minimal minimalist minimize minimum minister minority miraculous misdirect miserable miserably
    misery misfortune mislead misled missile mission mistakenly misuse mixtape+s mnemonic mocktail+s moderate moderately moderation modest modify module
    molecular molecule momentum monarch monitor monochrome monopoly moonstone+s moorhen+s morality morally moreover mortal mortality motivate motivation
    motive motor motorhome+s motorway mulberries mulberry multimedia multiple multiply multiverse+s mundane mutter mutual mutually myrtle+s mystic
    mythical mythology naive namely narcissus+es narrative narwhal+s nasturtium+s nationally nautilus+es neatly necessity needlessly negate negativity
    neglect negligible negotiable negotiate nemesis nerve nervous network neural neutral newbie+s newfound newsroom+s nighthawk+s nightlife nil nirvana
    node nominal nominally nominate norm normality nostalgia notable notably notary notation noticeable noticeably noticeboard+s notify notion notorious
    novella+s novelty novice nuanced nuclear nuisance null numeral numeric numerical numerous nuthatch+es objection objective obligation obligatory
    oblige obnoxious obscure obscurity observer obsess obsession obsidian obsolete obstruct obtain obtainable ocarina+s occasional occupation occupy
    occurrence ocelot+s ocher+s odyssey offend offender offense offensive offhand official officially offset offspring oleander+s omission onboard
    oneself onesie+s ongoing onstage onus onyx openly operation operator opponent opposition oppress oppression opt optic optical optimal optimistic
    optimize optimum optional optionally opus orbital orca+s orchestral oregano organic organizer orient origami origin originally originate originator
    oriole+s orthodox osprey+s outage+s outcome outcry outgoing outlook output outrage outrageous outreach outright outset outsource+d outweigh overall
    overcame overcome overdraft overdrive overhead overjoyed overlap overlong overlord+s overly overnight overridden override overrode oversized
    overtone overview overwhelm ownership paella painfully paintbox+es paladin+s pallet+s pandemic+s panini+s panpipe+s paparazzi papercut+s par paradox
    parallel paramedic+s parameter paranoia paranoid parapet+s paraphrase pardon parfait+s parity parkland+s parkour parliament parochial parody parse
    partial partially particle particular partition passage passion passionate passive patent pathetic patience patronize payback payment payout+s
    payphone+s peculiar pedant pedantic pedantry penalty pending pentathlon+s perceive percent percentage perception perfection pergola+s peridot+s
    periodic peripheral perpetual persecute persimmon+s persist persistent personally personnel persuade persuasion petrel+s petrol petty pharaoh+s
    pharmacy phase phenomena phenomenon philosophy phlox+es photoshoot+s physical physically physicist physics physiology pianoforte+s piazza+s pickaxe
    pigsty pikeman pilchard+s pinata+s pincers pipeline pipette+s pitfall pizzazz placebo+s plague plainly planetary planetoid+s plasterer+s platypus
    plausible playbook+s playgroup+s plea plotter plover+s ploy plugin+s plural podcaster+s podcasting pogo polecat+s politeness political politician
    pollution polyester polymer+s polynomial pompous populace popularity populate portable portcullis+es portion portray positively possess possession
    postal postmaster postpone postscript postulate postwar potential potholder+s potluck+s poverty practical pragmatic praline+s precaution precede
    precedence precedent precious precise precisely precision predict prediction preface preferable preferably preference prefix prejudice premature
    premise premium preorder+s prep prequel+s preschool+s prescribe presence presenter+s presently preserve pressing presumably presume prevail
    prevalent prevention previewer previously pricing primarily primary primitive principal principle printout prior priority privacy privately
    privilege proactive probable procedure proceed process processor proclaim producer production productive profession professor profile profit
    profitable profound programmer prohibit projection prolong prominent promo+s promote promoter+s promotion prompt promptly pronoun pronounce
    propaganda prophet proportion proposal propose prose prosecute prospect protein protocol prototype proven provision provoke proximity psychology
    publicist+s publicity publicize publicly publisher pufferfish puffin+s pug+s pulsar+s punchline+s puncture punish punishment punt pupa+s puppeteer+s
    purchase purely purge pursue pursuit putt pyrite+s quad+s qualifier qualify quantum quasar+s query quesadilla+s quest quibble quince+s quota
    quotation radiation radical radically rampant rampart+s randomly rapidly raptor+s rash ratchet+s ratio rational rationale rationally rave ravioli+s
    re reactor readable readership readily realistic realm rearrange reasonably reassure rebrand+ed+ing rebuild receipt reception recipient reckon
    reclaim reconcile reconsider recovery recruit recruiter+s rectify recursion recursive redcurrant+s reddish redefine redirect reduction redundancy
    redundant redwood+s refer reference referendum refine reflect reflex reform reformat refrain refresh refund refusal refute regain regard regardless
    reggae regime region regional register regulation reign reinstate reiterate rejection relate relation relatively relativity relay release relevance
    relevant reliably relief relieve religious relocation reluctance reluctant remainder remark remarkable remarkably rematch+es remedy remotely removal
    rend render rendition renew repeatable repeatedly repent repertoire repetition repetitive rephrase reporter represent reproduce repulsive reputation
    require requisite researcher resemble resent reserve reside residence resident resign resist resistance resolution resolve resource respective
    respond response restart restore restrain restrict resume retail retain retire retirement retract retrieval retrieve retro retweet+s reusable
    revelation revenge revenue reverse revert revise revision revolt revolution reward rewrite rewritten rhetorical rhinestone+s rhythm ribcage+s riff+s
    rightly rigid rigorous ringmaster+s ringside+s ringtone+s risotto+s ritual riverbank+s roadrunner+s robotic robotics robust rockery romantic
    rosebush+es rosewood+s rotation roughly roundabout rout routinely rover+s rowan+s rucksack+s rumba+s rung runoff rural russet+s rutabaga+s sabotage
    sacred sacrifice sadden safeguard salamander+s salvation samba sandalwood+s sander+s sandpiper+s sanity sarcasm sarcastic sarong+s sassafras+es
    satellite satire satsuma+s savanna+s scallion+s scam+s scammer+s scandal scarab+s scarce scarcely scenario schedule scheduler scheme scholar
    schoolbook+s scientific scientist scone+s scraper+s screenplay+s screensaver+s script scrum+s scrunchie+s seamless seamlessly seaplane+s secondary
    secondly sect section sector secular seeker+s seemingly segment seismic selection selective semantic seminar sensation sensibly sentient sentiment
    separately separation separator sepia+s sequence sequential sequoia+s sermon servant server sesame session severe severely severity shale+s
    shallot+s shaman+s shard+s sheepdog+s sheer shelter shipyard+s shortage shortbread+s shortcake+s shorthand showbiz showroom+s shutdown sicken
    sidebar+s sidecar+s sienna+s signature silicon silicone silkworm+s similarity similarly simplicity simplify simplistic simulate simulation sincere
    sine sinful singular singularly sinister sitar+s situate skeptical skier+s skincare skittles skort skylark+s slalom sledge+s sloop+s slushie+s
    smore+s snapdragon+s snapper+s snobbery snowdrop+s snowmobile+s soapbox+es soapstone+s socialism socialist socially software solar solely solicitor
    solstice+s sombrero+s sonar sorbet+s sordid sorrel+s sought soulful soundtrack+s soy soybean+s spatial specialist specialize specialty species
    specific specify specimen spectral spectrum speculate speedway spigot spindle+s spinet+s spinnaker+s spinner+s spinoff+s spiritual splendid
    spokesman sponsor spool sportsman sportsmen sprat+s sprite+s sprung spur spurious spyglass+es spyware squishy sriracha stability stagehand+s stagger
    stainless stance standout+s standpoint stark starling+s starter startle startup+s starve statement static stationary statistic status staycation+s
    steadily steamer+s steampunk steamship+s steed+s stepdad+s stepmom+s steppe+s stereo stereotype sterile sterling stilt+s stimulate stingray+s
    stoat+s stoic storage storyline+s strangely strategic strategist+s strategy strengthen stress strictly stringent strive stroke structural structure
    strudel+s sturgeon+s sty+es stylist+s subjective submission submit subroutine subscribe subsequent subset subsidiary subsidize substance substitute
    subtle subtlety subtly suburbia succession successive successor sufferer suffice sufficient suffix suitably sultana+s summarize summary sunbed+s
    sunblock sundry sunfish+es sunhat+s sunshade+s sunspot+s superb superior supermodel+s supernova+s supervise supervisor supplement supplier supporter
    supposedly suppress supreme surgery surname surplus surround survey survival suspect suspend suspension suspicion suspicious sustain swag swimwear
    swum sycamore+s symbolic symmetric symmetry sympathize sympathy symphony symptom syndicate syndrome synergy synonym synonymous syntactic syntax
    synthesis systematic tactic tactical tactless tagline+s takedown+s talent tamarack+s tamarind+s tangent tapir+s tarragon+s tasteless taupe+s
    taxation taxpayer teabag+s teal teaser+s techie+s technical technique techno tedious temper temporary temptation tendency tender tense tension
    tentative terminal terminally terminate terminator tern+s terracotta terrapin+s terrarium+s territory terror terse textual theology theorem therapy
    thereafter thereby therein thereof thermos+es thesis thickness thorough thoroughly thread threaten threshold throughput thrush+es thrust tightly
    tiller+s timeframe+s timescale timetable timezone+s timpani tiresome titan+s titanic titanium+s tolerance tolerant tolerate toll tome toolbar+s
    topiary topical tourmaline+s tracker+s tradition tragedy trajectory tram+s transcript transform transient transit transition translator transmit
    trashcan+s tread treatment treaty tremendous trend triad triathlon+s trident+s trifle trigger trilogy trinity triumph trivia trivial trivially
    trucker+s truncate tugboat+s turbot+s turmeric+s tutorial tween+s typeset typically ultimate ultimately umami umber+s unaffected unattended unaware
    unbalanced unbeaten unbiased uncharted unclear undefined undergone underlay underlie undertake undertaken undertook underway underwent undo unduly
    unemployed unexpected unfamiliar unfounded unfriend+ed unhealthy uniformly uniquely universal universe unlimited unload unmute+d unnatural
    unofficial unpopular unreadable unrelated unreliable unseen unsound unstable unsuitable unto unusable unwilling unworkable unzip+s+ped upbringing
    upcycle+d upfront upscale urban urgency urgent urgently usable usage usefulness utility utopia+s utter utterly vague vaguely vain valid validity
    valve vandalism variable variance variant variation various vastly vector velocity vendor venture verb verbal verbally verbatim verbena+s verbose
    verdict verify vermilion+s versatile verse versus vertical vertically vessel viable vibraphone+s vibrato+s vice vicinity vicious victim viewpoint
    vigorously viking+s vile viol+s violence violent violently virtual virtually virtue virtuoso+s visual visually vlog+s vlogger+s vocabulary
    voiceover+s void vole+s voltage voluntary vouch vulnerable wagtail+s waistcoat+s wallaby wallflower+s warbler+s warlock+s warrant warranty wartime
    wary wasabi washbasin+s wasteful wastewater watchmaker+s waterbug+s watercress+es waterhole+s watermill+s waterslide+s weakness wealth wearable+s
    weasel webinar+s wed weevil+s weightless welfare wellbeing wellington+s wellness wetland+s whatnot whatsoever whelk+s whence whereas whereby
    whereupon whim whiplash whiting+s wholegrain wholly widespread widget+s wiki+s wildflower+s willingly windsurfer+s wingspan+s wisteria+s wit
    withdraw withdrawal withdrawn withdrew wolverine+s wondrous woodcutter+s woodlice woodlouse wording workable workflow+s workload+s workplace+s
    workspace+s worldview+s worldwide worship worthless worthwhile worthy wrath wretched wrongly yellowish yeti+s yield yogi+s yoyo+s zeppelin+s zingy
    zinnia+s zircon+s zither+s
  `,
  0: `
    ableism ableist admins adorbs adware aggregator+s airstrike+s antisemitic antisemitism antivirals arancini audiobook+s autocorrect+s+ed+ing autofill
    autofocus autoplay autotune+d aww babymoon+s backend+s backtalk bae bajillion+s bandmate+s bao+s barcoded bassline+s bazillion+s beachball+s
    beatbox+es+ed+ing+er+ers beatdown+s bedhead benchmarking bestie+s bestselling bhaji+s biofuel+s birdwatching biro+s blacklight+s blag+s+ged+ging
    blogpost+s bobblehead+s bodyboard+s bodycam+s bonobo+s bookmarked bookmarking boop+s+ed+ing botnet+s brachiosaurus breadbin+s breastfed
    breastfeed+s+ing breathalyser+s breathalyzer+s brewpub+s bromance+s brownfield bruschetta bumbag+s burpee+s bushcraft buttercream buzzkill+s
    camerawork campervan+s carjack+s+ed carpark+s cashback cashflow+s cashpoint+s catsuit+s cellphone+s chatbot+s checkbox+es cheesesteak+s
    childminder+s chillax+ed+es+ing chinstrap+s choccy ciabattas cisgender classwork clifftop+s clingfilm closeup+s codename+s+d codeword+s collab+s
    colorway+s colourway+s commenter+s conman conmen convo+s copywriting corndog+s cornflake cornflour cosplayer+s cosplaying craftwork creatives cred
    crewmember+s cringeworthy crosscheck+s crowdfund+s+ed crowdsource+s+d crowdsourcing cryptocurrencies cryptocurrency cufflink+s curation
    cyberattack+s cyberbullies cyberbully cyberbullying cybercrime+s cybersecurity da das dashcam+s datasheet+s declutter+s+ing decluttered deepfake+s
    demoed demoing demotivated dimetrodon disruptor+s doggo+s dongle+s doomscroll+s+ed+ing doorframe+s dosh downvote+s+d dragonfruit dreamcatcher+s
    dropdown+s dubstep duh dunno dweeby ebike+s eco ecommerce eek eew eggcorn+s emailer+s emo+s empath+s escooter+s esports ew eww eyepatch+es
    eyeshadow+s fab facemask+s facepalm+s+ed+ing faff+s+ed+ing fairytale+s fanbase+s fanboy+s fanfic+s fangirl+s fashionista+s fe fes fingerless
    firetruck+s fishcake+s flashmob+s flatlined flatpack+s flatscreen+s fracked fracking fraudster+s freeware frenemies frenemy freshers frisbee+s
    frontend+s frowny froyo+s fullscreen futsal gamepad+s gameshow+s gatecrash+ed+er+ers+es+ing gazillion+s genomics geocache+s+d geocaching
    geoengineering gi gif+s gis glamping goalscorer+s goalscoring gobsmacked goji goldendoodle+s gonna google+s+d googling goths gotta
    greenlight+ed+ing+s greenlit grrr guac guestbook+s gunge gurdwara+s gyoza+s hackathon+s hacktivist+s hahaha haircare haka haku halal halloumi
    handwash hangry harissa hashbrown+s hayfever hazmat headbutt+s+ed+ing headcase+s helpdesk+s hijab+s hiphop hivemind+s hiya hmmm homescreen+s homie+s
    honeypot+s hoover+s+ed+ing hotfix+es hotpot+s hyperlinked icepack+s incentivise+s+d incentivize+s+d incentivizing influencer+s inkjet+s inline innit
    interactivity interweb+s intranet+s ixnay jacuzzi+s jailbroken jeggings jetlag jetlagged jetski+s joypad+s jumpstart+s+ed+ing kabaddi kaboom kakuro
    ki kickflip+s kickstart+s+ed+ing kinda kis kitesurf+ing+er+ers knowhow labradoodle+s landmine+s lifebuoys lifecycle+s lightbox+es lightyear+s
    lipgloss+es lipsync+ed+ing listicle+s livestreamed livestreaming locavore+s lockscreen+s logouts lol longboard+s longstanding lotta lovey luchador+s
    macchiato+s malnourishment mankini+s masala masterclass+es matchday+s megachurch+es megalodon megapixel+s megastore+s meh microbead+s microblog+s
    microfiber microfibre microplastic+s microsite+s mineshaft+s minibar+s minifigure+s minigame+s minigolf misgender+ed mkay mmm mockumentary mohawk
    mojito+s moonwalk+ed+ing morph+ed moshing mousepad+s mouthguard+s mozzie+s muggle+s mugshot+s multicolour multitask+s+ed+er+ers munchie naff
    nailbiter nanobot+s nanotech nanotube+s neanderthal+s nerf+s+ed+ing netballs netbook+s netiquette newsfeed+s newsflash+es newsgroup+s nibling+s
    nightwear nimby nonogram+s noob+s nosedived nunchuck+s offsite oi onscreen onsite oof oopsie+s outsources outta overshare+s+d oversharing
    overtourism paddleboard+er+ers+ing paintballer+s+ing pakora+s panko paracetamol paraglide paraglider+s paragliding parasaurolophus parrotfish
    passcode+s passionfruit+s pawprint+s paywall+s penfriend+s pescatarian+s petabyte+s phablet phish+ing+ed+er pho photobomb+s+ed+ing photobook+s
    photobooth+s photoshop+s+ped+ping physio+s pickleball pilates pinboard+s pitbull+s pitta+s playschool+s playset+s playtest+s+ed+ing+er+ers plushie+s
    po podcasted polyamory ponzu poo poos poppadom+s popstar+s pos postie+s prebiotic+s pregame+s preinstall preinstalled preloved prenup+s preowned
    primetime proactively probiotic+s puffa puggle+s qi+s quickfire ragdoll+s ransomware reblog+ged+s regift+ed+ing+s repurpose+s+d repurposing
    respawn+s+ed+ing retweeted retweeting rewatch+es+ed+ing rewild+ed+ing ribeye+s rickroll roadmap+s robocall+s rockstar+s rollerblade+s rollerblading
    rosehip+s rulebook+s runtime+s saddo sanitiser+s sanitizer+s sarnie+s satnav+s scalability scooch scoreline+s scrapbooking scrapyard+s scratchcard+s
    screencast+s screengrab+s screenwriting seagrass+es sealife seitan setlist+s shareholding shoebox+es shoutout+s showrunner+s signup+s silkscreen
    singalong+s sitch skatepark+s skillset+s skorts slapdown sleepsuit+s smartwatch+es snowcat snowpants snuggly soba sorta soundbar+s soundbite+s
    soundcheck+s soundscape+s spacebar+s spacetime spammed spammer+s spamming spammy spams sparrowhawk+s speedrun+s+ner+ning spellcheck+s+ed+ing+er+ers
    spinosaurus spork+s sportsperson stan+s standalone starburst+s stent+s stepmum+s storytime stovetop+s stripey styrofoam subreddit+s suncream
    sunlounger+s superbug+s superfood+s superglue+d supermoon+s supervillain+s superyacht+s swansong+s tada taekwondo tankini+s taser+s taskbar
    taskforce+s te tealight+s techs telecom+s telehealth terabyte+s tes texter+s themself thingies thingy tiebreak+s tikka timelapse timeshare+s
    timeslot+s timestamp+s+ed toastie+s toolset+s touchpad+s trackpad+s trainwreck+s transgender transitioned transitioning treeline trialed triallist
    tuktuk+s turducken tweenager+s tzatziki udon ultrabook undercook+ed+s unfollow+s+ed+ing unforgiven unfriending unfriends uninstall+s+ed+ing
    unlikeable unmissable unmutes unmuting unpause+d unputdownable unreleased unsee unsubscribe+s+d unsubscribing unwatched upcycles upcycling
    upskill+ed+ing+s upvote+s+d vaper+s velcro velociraptor+s vlogged vlogging vuvuzela+s wagyu wakeboard+s+er+ers+ing walkie walkies walkthrough+s
    wanna wassup watchlist+s waterpark+s wayback waypoint+s webcast+s webcasting webcomic+s webisode+s weblog+s webmaster+s whitewater wholefood+s
    wholemeal windchime+s wingnut+s wingsuit+s wishlist+s woah woodchip+s wordsearch+es workaround+s worksite+s worktop+s worryingly yada yeet+s+ed+ing
    yogurty yonks yowza yuzu za+s zebrafish zhuzh zine+s ziplined ziplining zoetrope zoodle+s zoomer+s zumba zzz
  `,
};

/** Each word of a list in that short form. */
export const wordsOf = (text: string): string[] =>
  text
    .trim()
    .split(/\s+/)
    .flatMap((entry) => {
      const [word = '', ...endings] = entry.split('+');
      return [word, ...endings.map((ending) => word + ending)];
    });
