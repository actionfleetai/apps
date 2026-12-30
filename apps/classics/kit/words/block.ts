// Words kept out, because children play. Only make.mjs and the tests read this:
// no game does. It started from public lists of rude words (LICENSES.txt), and
// from reading every word that the kit gives as an answer.
//
// `word` is that word alone; `word*` is every word that begins with it. A star
// takes innocent words too: "buckra*" took "buckram". After adding one, run
//
//   node kit/words/make.mjs --stars
//
// read every word that it takes, and put the innocent ones back below.
import { stemsOf } from './forms.ts';

const listed = (text: string) => {
  const words = new Set<string>();
  const stems: string[] = [];
  for (const entry of text.trim().split(/\s+/)) {
    if (entry.endsWith('*')) stems.push(entry.slice(0, -1));
    else words.add(entry);
  }
  return Object.assign((word: string) => words.has(word) || stems.some((stem) => word.startsWith(stem)), { stems });
};

// Slurs, sexual words and swear words: in no list, and not valid either.
const never = listed(`
  abo abos blackamoor* boche boches bohunk* bubbies bubby chinaman chinamen chink* cholo cholos coloreds coloureds
  coolie* cooly coon coons dago dagoes dagos darkey* darkie* darky dikey dykey fag fagged fagging faggot* faggy fagot*
  fags fuehrer* fuhrer* gestapo* golliwog* gook gooks gooky goy goyim goyish goys greaseball* gringo* gyp gypped gypper gyppers gypping gyps
  haole* hebe hebes homo homos honkey* honkie* honky jew jewed jewfish* jewing jews jigaboo* kaffir* kafir* kike*
  kraut* lez lezz* mick micks mongolism* mongoloid* mulatto* nance nances nancies nancy nazi* negroid* negrophob*
  niggard* nigger* nitchie* octoroon* papist* peckerwood* piccaninn* pickaninn* polack* pommie* pommy poof poofs
  pooftah* poofter* poofy poove* poperies popery popish* quadroon* redneck* redskin* retard retardate* retarded
  retards sambo sambos sheeney* sheenie sheenies sheeny shegetz shicksa* shiksa* shikse* shkotzim shylock* spastic*
  spaz* spic spick spicks spics spik spiks squaw squawbush* squawfish* squawroot* squaws swastica* swastika* tommed
  tomming wetback* whitey whiteys whities wog wogs wop wops yid yids

  anal analities anality anally anilingus* anus anuses arse arses ass asses asshole* badass* bastard* bawd bawdi*
  bawdr* bawds bawdy* bazooms bimbo* bitch* blowjob* bollix* bollock* bollox* boner boners boob boobed boobie boobies
  boobing boobish boobs bordel* bosomy brothel* bugger* bullshat bullshit* bunghole* bustiest busty butthole* caca
  cacas catamite* clitor* cock cocks cocksuck* coit* condom condoms cooch* coprophi* copulat* crap crapped crapper*
  crappier crappiest crapping crappy cuckold* cum cummer cummers cunnilin* cunt* dick dicked dickhead* dicking dicks
  dildo* dingleberr* dominatri* douche* doxie doxies doxy dyke dykes ejaculat* enema* erogen* erot* faecal faeces fart
  farted farting farts fellat* floosie* floosy floozie* floozy foreskin* fornicat* frig frigged frigging frigs fuck*
  gangbang* genital* gigolo* goddam* harlot* hooker hookers horndog* hornier horniest hornily hornine* horny hymen
  hymenal hymens incest* intercourse* jackass* jism* jiveass kickass labia lech leched lecher* leches leching lewd*
  libid* lovemaking* masoch* masturbat* nipple* nookie* nooky nudie nudies nymphet* nympho nymphomania* nymphos orgas*
  orgiac orgiast* orgic orgies orgy paedophil* pecker peckers pederast* pedophil* penes penial penile penis penises
  pervert* phall* pimp pimped pimping pimpmobile* pimps piss* pizzle* poontang* porn* prepuc* prick pricks prostie*
  prostitut* pubes pubic pubis pussier pussies pussiest pussy randier randies randiest randy rape raped raper rapers
  rapes raping rapist* sadomas* schlong* schmuck* scrota* scrotum* scumbag* semen semens sex sexed sexes sexier
  sexiest sexily sexines* sexing sexploit* sexpot* sext sexts sexual* sexy shat shit shite* shithead* shits shitt*
  shmuck* slut* smartass* smut smuts smutt* sodom* sperm* striptease* strumpet* testes testic* testis tits tittie
  titties titty trollop* turd turds twat twats vagin* vulv* whore* whoring whorish* wiseass*
  clit clits fap faps felch* fuk fuks jizz* milf milfs minge* pube quim quims rimjob* wank*

  antierotic antiporn* antirape antisex antisexual* arsehole* autoerot* bestialit* bint bints buckra* cathouse*
  chickenshit* coldcock* coprolal* desex* fetishis* frottage* homoerot* homosex homosexes horseshit* hypersex* merde
  merdes motherfuck* multiorgasm* necrophil* nonerotic nonorgasm* ofay ofays oldsquaw* onan* outbitch* oversex* paraphil*
  postorgasm* priapi* pudend* renigg* semiporn* smegma* superbitch* superorgasm* supersex* swive swived swives swiving
  undersex* unerotic unsex* vibrator vibrators zoophil*
`);
/** Trees, cloth, wax, seed plants and a belt that begin like a word above. */
const allowed = listed('bawdric* buckram* chinkapin* hebephren* shittah* shittim* spermacet* spermatophyt*');

// Valid when a player finds one, but never an answer, a hint or a word to
// guess: death and cruelty, drink and drugs, the body, insults, prejudice.
const unfit = listed(`
  abduct* aborigin* abort aborted aborting abortion* abortive aborts abuse abused abuser* abuses abusing abusive*
  addict* adulter* alcohol* ale ales ambisex* amphetamine* amputat* anthrax apartheid arson* asexual* asphyxia*
  assassin* autops* barf* barmaid* barman barmen bartender* bayonet* beer beers beery behead* bestial* bigam* bigot*
  bisexual* blacks bloodbath* bloodi* bloodshed* bloodthirst* bloody bludgeon* bomb bombard* bombed bomber* bombing*
  bombs bondage* bong bongs bonk* booby booz* bosom* bourbon* bowel* bra braless brandies brandy bras brassier*
  breast* brewer* bum bummed bummer* bumming bums butt butted butting buttock* butts buxom* cadaver* cancer* cannabis
  cannibal* carcas* carnage* carnal* castrat* celiba* cemeter* cervi* cesspool* champagne* chastity chauvinis* cigar*
  circumcis* cirrho* clansm* claret* cleavage* cocain* cocked cocker cockers cockfight* cockier cockiest cockily
  cocking cocktail* cocky coffin* cognac* colored coloured commie commies concubin* contracept* coroner* corpse*
  cremat* cretin* cripple* crippling* crotch* crucifi* crucify* cyanide* damn* dead deadlier deadliest deadly death*
  debauch* decapitat* defecat* deflower* deform* dement* deprav* diarrh* die died dies dike diked dikes diking
  disembowel* dismember* distiller* dong dongs doofus* dope doped dopes dopey dopier dopiest doping dork* drown* drug
  drugged druggie* drugging drugs drunk* dumb dumber dumbest dumbly dumbness dung dungs dying dysentery dyslexi*
  effeminate* electrocut* embalm* enslave* epilep* erect erection* eskimo* eunuch* euthan* excrement* executed
  execution* fannies fanny fascis* fatso* fatty fecal feces fetal fetish* fetus* firearm* flasher* flatulen* flog flogs foetal
  foetus* fondle* fondling* foreplay* frigid* funeral* funere* gallows* gay gayer gayest gayly gays geezer* genocid*
  geld* ghetto* gin gins gipsies gipsy gonad* gonorrh* gore gored gores gorier goriest goring gory greaser* grenade* groin*
  grope* groping* guillotin* gun gunfight* gunfire* gunman gunmen gunned gunner* gunning gunpoint* guns gunshot*
  gunsling* gynec* gypsies gypsy handicap* hanged hangover* harem* hashish hearse* heathen* hell hellbent hellfire*
  hellhole* hellion* hellish* hells hemorrhoid* heroin heroins herpes heterosexual* hick hicks hijack* hillbill* ho
  hoes holocaust* homicid* homophob* homosexual* hooter* hostage* humped humping hunchback* hussies hussy hustler* hysterectom*
  idioc* idiot* illegitima* imbecil* impoten* impregnat* inbred inbreed* incontinen* inebriat* infidel* insan* insemin* interracial
  intersex* intoxicat* jihad* junkie* junky kidnap* kill killed killer* killing* kills kink kinked kinkier kinkiest
  kinks kinky knacker* knickers knocker* lager* lame lamed lamely lameness lamer lames lamest lascivious* laxative* leper*
  lepro* lesbian* leukem* lingerie liqueur* liquor* lobotom* loin loins lunacy lunatic* lust lusted lustful* lustier
  lustiest lustily lusting lusts lusty lynch* madhouse* madman madmen maim* mammies mammy manhood mania maniac*
  maniacal* manslaughter marijuana* massacre* menopaus* menstr* meth midget* mistress* molest* mongol* monogam*
  morgue* moron* morphine mortuar* murder* mutilat* naked* napalm* narc narco* narcs necro* negligee* negritude
  nicotine niggl* noose* nude nudely nuder nudes nudest nudis* nudit* obes* obscen* obstetric* opiate* opium oriental*
  ova ovar* overdos* ovul* ovum paddies paddy pallbearer* pansies pansy pantie panties panty paralytic* paraplegic* pee peed peeing
  peepshow* pees pelvi* penetrat* perver* piddl* pistol* placenta* playboy* polygam* ponce* pom poms poop* pregnan* prostate*
  prurien* psychopath* psychoses psychosis psychotic* puber* puk* pus puss queer* racialis* racis* rectal* rectum*
  reefer* revolver* rifle rifled rifles rum rums sadis* satan* savag* scum scummier scummiest scummy scums seduc* sensual*
  seraglio* sexis* sexless* sext* shag shagged shagging shags sherries sherry shotgun* sissies sissy skag* slag slags
  slain slaughter* slave slaved slaver* slaves slaving slavish* slay slayer* slaying slays sleaz* smoker* smoking
  smother* snigger* sniper* snot snots snotti* snotty sod sods spank* spinster* spook spooks spunk* stab stabbed stabbing*
  stabs stillb* stoned stoner* strangl* strangulat* stripper* stupid* suck sucked sucker* sucking suckl* sucks
  suffocat* suicid* syphili* tampon* tarty teat teats teetotal* tequila* terroris* terroriz* testosteron* thong thongs
  tipsy tit titillat* tobacco* torture* torturing tosser* transsex* transvest* tumor* tush* unisex* urin* uter* vape vaped
  vaper* vapes vaping vasectom* venereal* vibrator vibrators violat* virgin* viril* vodka* voluptuous* vomit* voyeur*
  warhead* wench* whiskey* whiskies whisky* whites willies willy wine winer* wines wino winos womb wombs xenophob* zit
  zits
`);

// Fine words, but no fun to guess, nor for a computer to play: rare, half words,
// spoken ones ("gonna"), short of an apostrophe ("hes"), or found nowhere
// without another word beside them.
const dull = listed(`
  alga alkalies antiquate anybodies anythings ashcan assaulter assort bani behalves behooves belying bettor bettors blamer brisks
  busheled buts cagier cagiest calculi cant catchment changeover char chequed clothe colones con congest crofts cuppa daemon daemons
  deeps derange destine diplomata disgruntle drabs dunno dustmen eh eigenvalue* em ergo esophagi extincts fete feted fetes feting
  fezzes fiche fiches french fro geed gimme gob gobs gonna gooier gooiest gotcha graffito grep hallo hath hes hove icier impend
  infelicit* jackknives ken kinda kohlrabies landslid lapis larges larynges leaded leaved lib linker ma maria mas maxima medias merch
  mesdames microcode* microfiche* misguide mod monies motley motlier motliest mu newsagents nones opaques orientate* overbear overbore
  overborne overlain overprice papyri pate pates pend pended pends peter phonied phonying physic pseudo qua rang rares roman sanserif
  sheller sic sicks sics slitter snugs somebodies someones sorta spacial stater subprogram* subscript subscripts substrat* synops* teed tensor
  tensors termly thesauri thieve thieved thine tripos twee underlain unlabeled unpick* unsay* vasts vie vying wanna weest whats whens
  wheres whilst wingers wive wived wiving wont wright writable zincked zincking
`);

/** These only look like a word above, or a form of one: "butter" is no more of a butt. */
const innocent = listed('assess* butter hoed hosed hoses hosing liquorice luster modest peer shatter spiced spicing spiked spiking titter*');
const unkind = (word: string): boolean => isBlocked(word) || (!innocent(word) && (unfit(word) || stemsOf(word).some(unkind)));

/** What the stars stand for, for make.mjs to print. */
export const STARS = { never: never.stems, unfit: unfit.stems, dull: dull.stems };

/** In no list at all. */
export const isBlocked = (word: string): boolean => never(word) && !allowed(word);
/** Never an answer, nor common. It may still be played, unless it is blocked. */
export const isUnfit = (word: string): boolean => dull(word) || unkind(word);

/**
 * Common words that make a poor answer. First learned plurals, then second
 * spellings of a word whose first one is an answer (nobody can tell "flier"
 * from "flyer"), then the poor ones of five letters.
 */
export const isPoor = listed(`
  appendices bacilli cacti cherubim criteria curricula foci fungi genera genii indices matrices nuclei optima phenomena radii
  spectra stigmata stimuli strata styes termini vertebrae vertices

  advisor analogue ax blond bobsleigh dialog disc donut flier fogy forego gibe stanch thresh wiz yup

  axing bayou bible booty burnt butte byway cater chars circa colic corps creed curio datum debug deify deign deity
  dimer dimly dirge doily dregs dross dully edger fetid filch filet filly filmy fiver franc freed genus
  goner goods goody halve harry hippy hotly infix inlay jeans junta karat kneed kudos letup levee libel liter lorry
  loser lymph macho madam mamma mange mangy manic manly mealy mousy mucus mumps nappy natty newsy ninny nobly nymph
  oases octal pagan pants papal parch payer penal pence piety pokey polio polyp privy prude psalm psych rabbi rabid
  ratty ravel redid retch rummy sades sally saucy serum sigma sinew sinus sizer skein skulk skort slyly snuff spate
  spoof staid stave suave taker tarry tepee tepid theta tilde tinny tonne tramp treed trill tripe tying undid undue
  unman unset upped usurp vicar weest
`);
