/*
 * FABRICATOR — guide content.
 *
 * Sectors are the "zones" on the map, quests are the "rooms" inside them.
 * Each quest:
 *   id      unique id (step ids are `${id}.${index}`, so append new steps at the end)
 *   t       title
 *   cost    0 = free, 1 = $, 2 = $$, 3 = $$$ (see COST_TIERS)
 *   price   rough spend for this route, as text
 *   threat  difficulty 1-5
 *   time    how long it usually takes
 *   odds    1 low, 2 medium, 3 high chance it gets you a printer (null = intel/training)
 *   sum     what the route is
 *   steps   checklist
 *   tips    NOZ-1 intel
 *   warn    hazard notice (optional)
 *   links   [label, url] pairs (optional)
 *   tags    used by the route scanner
 *   boss    marks a milestone room
 */
window.FAB_DATA = {
  COST_TIERS: ['FREE', '$', '$$', '$$$'],
  COST_LEGEND: 'FREE = $0 · $ = under $150 · $$ = $150–400 · $$$ = $400+',
  ODDS: ['', 'LOW', 'MED', 'HIGH'],

  sectors: [
    /* ───────────────────────────── 00 ───────────────────────────── */
    {
      id: 'brief', code: '00', name: 'BRIEFING DECK', route: 'RECON',
      color: '#3df5ff', icon: 'scan', grid: [1, 0],
      blurb: 'Know your target before you hunt it. Every route is faster when you know exactly which fabricator you need and what a fair deal looks like.',
      quests: [
        {
          id: 'b1', t: 'Identify the Machine Class', cost: 0, price: '$0', threat: 1, time: '1 hour', odds: null,
          sum: 'Two main species exist. FDM printers melt plastic filament layer by layer: cheap to run, strong parts, easy to learn. Resin (MSLA) printers cure liquid resin with UV light: amazing detail for miniatures and jewelry, but messy, smelly, and they need gloves, ventilation and a wash-and-cure step.',
          steps: [
            'Watch or read a beginner explainer on FDM (filament) printing',
            'Watch or read a beginner explainer on resin (MSLA) printing and its safety needs',
            'Pick your class: FDM for most things, resin for tiny detailed models',
            'Write down 3 things you actually want to print (put them in LOG → Field Notes)'
          ],
          tips: [
            'Not sure? Choose FDM. It is the better first printer for most people, and almost every free or used printer you will find is FDM.',
            'Your "3 things" list decides the size you need. Cosplay helmets need a big bed; keychains and gadget stands do not.'
          ],
          tags: ['intel']
        },
        {
          id: 'b2', t: 'Decode the Spec Sheet', cost: 0, price: '$0', threat: 1, time: '1 hour', odds: null,
          sum: 'Learn the handful of stats that matter, so you can judge any printer you come across: free, traded or bought.',
          steps: [
            'Build volume: around 180 mm is small, 220–256 mm is standard, 300 mm+ is large',
            'Auto bed leveling: learn why it saves hours of frustration for beginners',
            'Direct-drive vs Bowden extruder: direct drive handles flexible filament (TPU) better',
            'Open frame vs enclosed: enclosures help with ABS/ASA and keep kids and pets away from hot parts',
            'Bed slinger vs CoreXY: CoreXY machines are usually faster; bed slingers are simpler and cheaper'
          ],
          tips: [
            'A slower, older printer still makes great parts. Speed is a luxury, not a requirement.',
            'Prefer popular models. Big communities mean cheap parts, upgrades and a fix for every problem on video.'
          ],
          tags: ['intel']
        },
        {
          id: 'b3', t: 'Set Your Credit Ceiling', cost: 0, price: '$0', threat: 1, time: '15 min', odds: null,
          sum: 'Decide the most you will spend, including the hidden extras: filament, a few tools and spare parts.',
          steps: [
            'Choose your max spend: $0, under $150, $150–400, or $400+',
            'Budget for your first filament: a 1 kg spool of PLA is usually around $15–25',
            'Plan about $15–30 for basics: spare nozzles, a scraper, flush cutters, glue stick',
            'Enter your savings goal in LOG → Credit Cache (even $30 for supplies counts)'
          ],
          tips: [
            'Aiming for a free printer? Still keep $20–40 aside. Free printers often need one cheap part, and you will want filament on day one.'
          ],
          tags: ['intel']
        },
        {
          id: 'b4', t: 'Slicer Flight Simulator', cost: 0, price: '$0', threat: 2, time: '1–2 hours', odds: null,
          sum: 'Train before deployment. A slicer turns a 3D model into instructions for the printer. They are free, run on any computer, and you can learn them before you own a printer.',
          steps: [
            'Install a free slicer: OrcaSlicer, PrusaSlicer, UltiMaker Cura or Bambu Studio',
            'Download a free model (for example a calibration cube) from Printables or Thingiverse',
            'Slice it and scrub through the layer preview',
            'Change layer height and infill, and watch the print time and filament use change',
            'Add supports to a model with overhangs and look at how they are built'
          ],
          tips: [
            'Download slicers only from their official pages or GitHub releases. Look-alike download sites exist.',
            'Most slicers include profiles for popular printers. When you get yours, you will already know your way around.'
          ],
          links: [
            ['OrcaSlicer (GitHub)', 'https://github.com/SoftFever/OrcaSlicer'],
            ['PrusaSlicer (GitHub)', 'https://github.com/prusa3d/PrusaSlicer'],
            ['UltiMaker Cura (GitHub)', 'https://github.com/Ultimaker/Cura'],
            ['Printables models', 'https://www.printables.com'],
            ['Thingiverse models', 'https://www.thingiverse.com']
          ],
          tags: ['intel']
        },
        {
          id: 'b5', t: 'CAD Combat Training', cost: 0, price: '$0', threat: 2, time: '1–3 weeks', odds: null,
          sum: 'A printer is far more useful when you can design your own parts. Design skills also unlock free-printer routes in SIGNAL TOWERS (contests and creator rewards), and you can learn all of it without owning a printer.',
          steps: [
            'Make a free Tinkercad account and finish its starter lessons',
            'Design something simple: a name tag, a wall hook or a small box',
            'Export it as an STL or 3MF file',
            'Measure a real object with a ruler or calipers and design a part that fits it',
            'Level up your tool: Onshape (free plan), FreeCAD, or Fusion (free personal license)'
          ],
          tips: [
            'Designing parts that fit real objects (a broken knob, a phone stand for your exact phone) is the core 3D-printing superpower.',
            'Every model you design now is ready to print the day you get your machine.'
          ],
          links: [
            ['Tinkercad', 'https://www.tinkercad.com'],
            ['Onshape', 'https://www.onshape.com'],
            ['FreeCAD', 'https://www.freecad.org']
          ],
          tags: ['intel', 'design']
        },
        {
          id: 'b6', t: 'Safety Protocol', cost: 0, price: '$0', threat: 1, time: '30 min', odds: null,
          sum: 'Printers have hotends above 200 °C, heated beds and mains power. Treat them like any heating appliance.',
          steps: [
            'Pick a spot on a sturdy, non-flammable surface away from curtains and paper',
            'Make sure that room has a working smoke detector',
            'Plan ventilation (a window or an air purifier), especially for ABS/ASA or resin',
            'Plug into a wall outlet or a quality surge protector, not a chain of power strips',
            'Resin only: get nitrile gloves and safety glasses before your first print'
          ],
          tips: [
            'Used or DIY printer? Make sure thermal runaway protection is enabled in the firmware. It shuts the heater off if a temperature sensor fails.',
            'Watch your first prints. Once you trust the machine, check in on long prints regularly.'
          ],
          tags: ['intel']
        },
        {
          id: 'b7', t: 'Scout the Local Grid', cost: 0, price: '$0', threat: 1, time: '1 hour', odds: null,
          sum: 'Map your area before choosing a route. Local is king: giveaways are pickup-only, and shipping kills many good deals.',
          steps: [
            'Search "[your city] makerspace" and "[your city] library 3D printer"',
            'Find your local Buy Nothing and free-stuff groups',
            'Search local marketplace listings for printers and note typical used prices',
            'Log anything promising in LOG → Signals'
          ],
          tips: [
            'Knowing the local used price for popular models is your negotiation weapon later.'
          ],
          tags: ['intel']
        }
      ]
    },

    /* ───────────────────────────── 01 ───────────────────────────── */
    {
      id: 'salvage', code: '01', name: 'SALVAGE WASTES', route: 'FREE',
      color: '#ff8a2a', icon: 'gear', grid: [0, 1],
      blurb: 'Thousands of printers sit unused in closets and garages. Your mission: find the ones people want gone. Cost: zero credits and a little nerve.',
      quests: [
        {
          id: 's1', t: 'Broadcast a Distress Signal', cost: 0, price: '$0', threat: 1, time: 'days–weeks', odds: 3,
          sum: 'The highest-odds free route. Lots of people bought a printer during a hobby phase and it now gathers dust. Many would happily give it to someone who will actually use it.',
          steps: [
            'Write a short, friendly ask: what you want, why, and that you can pick it up',
            'Post it on your social media and in group chats',
            'Ask family, friends, coworkers, classmates and neighbors directly',
            'Follow up kindly within a week with anyone who said "maybe"',
            'Promise (and later send) a photo of the first thing you print'
          ],
          tips: [
            'Template: "I\'m getting into 3D printing! If anyone has an old printer gathering dust, I\'d love to give it a new home. I can pick it up, and I\'ll show you the first thing I make with it."',
            'Offering a thank-you print works great. People like knowing their old stuff found a good home.'
          ],
          tags: ['free', 'social', 'fast']
        },
        {
          id: 's2', t: 'Gift-Economy Ping', cost: 0, price: '$0', threat: 1, time: 'weeks', odds: 2,
          sum: 'Gift-economy groups exist exactly for this. Printers show up in them regularly, especially after people upgrade.',
          steps: [
            'Join your local Buy Nothing group (app or Facebook)',
            'Join Freecycle or Trash Nothing for your area',
            'Post an ISO ("in search of") for a 3D printer in any condition',
            'Turn on alerts for keywords: 3D printer, Ender, Prusa, Creality, Bambu, filament',
            'Give something away yourself to build goodwill in the group'
          ],
          tips: [
            'Speed wins. "I can pick up today" beats almost every other reply.',
            'Be the person who is easy to give to: polite, on time, no haggling.'
          ],
          links: [
            ['Buy Nothing Project', 'https://buynothingproject.org'],
            ['Freecycle', 'https://www.freecycle.org'],
            ['Trash Nothing', 'https://trashnothing.com']
          ],
          tags: ['free', 'local', 'social']
        },
        {
          id: 's3', t: 'Scan the Free Listings', cost: 0, price: '$0', threat: 1, time: 'ongoing', odds: 2,
          sum: 'Free sections of local marketplaces see printers more often than you would think, often listed as "broken" or "just take it".',
          steps: [
            'Check the "free stuff" section of Craigslist for your area',
            'Search Facebook Marketplace for 3D printer and filter to $0 (also try $0–50)',
            'Check Nextdoor and local community boards',
            'Save searches and turn on alerts so new listings ping you',
            'Include "broken", "for parts" and "needs work" listings: many are simple fixes'
          ],
          tips: [
            'Search for misspellings too: "3d printor", "3-D printer", "ender3", "creallity".',
            'Check twice a day. Free printers usually go within hours.'
          ],
          tags: ['free', 'local', 'fast']
        },
        {
          id: 's4', t: 'The Dead Machine', boss: true, cost: 1, price: '$0–40', threat: 3, time: 'days', odds: 3,
          sum: 'Broken printers are given away or sold for almost nothing, because owners assume they are dead. Most failures are cheap, common fixes. Repair one and you get a printer plus the skills to keep it alive.',
          steps: [
            'Learn the usual failures: clogged nozzle, failed thermistor or heater, loose belts, worn PTFE tube, bad bed leveling',
            'Ask the owner what exactly is wrong and whether it still powers on',
            'Get the unit and test one system at a time: power, heating, motion, extrusion',
            'Order the cheap replacement part (nozzles, thermistors and tubes cost a few dollars)',
            'Run a test print and celebrate'
          ],
          tips: [
            'Popular models (the Creality Ender-3 family, Prusa i3 family, Anycubic, Elegoo, Sovol, Bambu) have huge spare-parts supplies and a repair video for nearly everything.',
            'The phrase "it just stopped extruding" usually means a clog: one of the cheapest fixes there is.'
          ],
          warn: 'Unplug before touching wiring. If you see scorched connectors or melted insulation, replace those parts before powering on. Do not open the power supply unit.',
          tags: ['free', 'tinker', 'repair']
        },
        {
          id: 's5', t: 'Ride the Upgrade Wave', cost: 0, price: '$0', threat: 1, time: 'weeks', odds: 2,
          sum: 'Every time a hot new printer launches, or a big sale ends, a wave of older machines gets replaced. Their owners need somewhere to put them.',
          steps: [
            'Join 3D printing communities (Reddit, Discord, local Facebook groups)',
            'Watch for posts like "I upgraded, what do I do with my old printer?"',
            'Reply offering a good home and easy pickup',
            'Check local listings in the weeks after Black Friday, the holidays and big new launches'
          ],
          tips: [
            'The weeks after big sales are prime time: people upgrade and clear out old machines.'
          ],
          tags: ['free', 'social', 'online']
        },
        {
          id: 's6', t: 'Institutional Surplus', cost: 1, price: '$0–100', threat: 2, time: 'weeks–months', odds: 2,
          sum: 'Schools, universities, libraries and companies replace printers on budget cycles. The old ones go to surplus auctions, e-waste or anyone who asks first.',
          steps: [
            'Find your local university or school-district surplus store or auction',
            'Check government surplus auction sites for your area',
            'Email a local school tech teacher or makerspace and ask if they are retiring any printers',
            'Ask businesses that prototype (engineering firms, architects, dental labs, sign shops) the same',
            'Offer to haul it away for free'
          ],
          tips: [
            'Saving them the disposal hassle is your bargaining chip. "I\'ll pick it up this week" is a strong offer.'
          ],
          links: [
            ['GovDeals (US)', 'https://www.govdeals.com'],
            ['Public Surplus (US)', 'https://www.publicsurplus.com']
          ],
          tags: ['free', 'local', 'patience', 'school', 'work']
        },
        {
          id: 's7', t: 'E-Waste Expedition', cost: 0, price: '$0', threat: 2, time: 'weeks', odds: 1,
          sum: 'Recycling centers and repair groups sometimes see printers come through. It is a long shot, but it costs nothing to ask, and the people there know who is getting rid of what.',
          steps: [
            'Ask local e-waste recyclers whether they set aside working electronics or resell them',
            'Find a Repair Café near you: volunteers fix things for free and know the local maker scene',
            'Leave your contact details in case a printer comes in',
            'Only take items you have permission to take'
          ],
          links: [
            ['Repair Café finder', 'https://www.repaircafe.org']
          ],
          tags: ['free', 'local', 'tinker', 'patience']
        }
      ]
    },

    /* ───────────────────────────── 02 ───────────────────────────── */
    {
      id: 'signal', code: '02', name: 'SIGNAL TOWERS', route: 'EARN · WIN',
      color: '#5dff6a', icon: 'tower', grid: [1, 1],
      blurb: 'Win it, earn it, get it funded. Slower than salvage, but these routes can land you a brand-new machine for zero credits.',
      quests: [
        {
          id: 't1', t: 'Design Contest Gauntlet', cost: 0, price: '$0', threat: 3, time: 'months', odds: 1,
          sum: 'Model-sharing sites run regular design contests. Prizes have included printers, filament and gift cards. You do not need a printer to design an entry.',
          steps: [
            'Make accounts on Printables and MakerWorld',
            'Browse the current contests and read the prizes and rules',
            'Design an entry in free CAD (see BRIEFING: CAD Combat Training)',
            'Make clean images of it (renders or a friend\'s or library print) and enter before the deadline',
            'Keep entering. More entries mean better odds'
          ],
          tips: [
            'Read the rules carefully: some contests require photos of a real print. A library or makerspace printer can handle that.',
            'Winners are usually useful, original and well documented. Good photos and a clear description matter as much as the model.'
          ],
          links: [
            ['Printables contests', 'https://www.printables.com/contest'],
            ['MakerWorld', 'https://makerworld.com']
          ],
          tags: ['free', 'design', 'online', 'patience']
        },
        {
          id: 't2', t: 'Creator Points Grind', cost: 0, price: '$0', threat: 4, time: 'months', odds: 2,
          sum: 'Upload original models and earn points when people download and print them. Both Printables and MakerWorld run creator reward programs with redeemable rewards. Their catalogs change, so check what is currently offered (filament, gift cards and printer-related rewards have been options).',
          steps: [
            'Upload your first original model with good images and a clear description',
            'Read each site\'s current reward-program rules and catalog',
            'Upload consistently, for example one new model a week',
            'Make useful things people search for: organizers, holders, replacement parts',
            'Save your points toward printer rewards, store credit or gift cards'
          ],
          tips: [
            'Practical designs (cable clips, drawer organizers, gadget stands, replacement parts) get printed far more than art pieces.',
            'Remixing is allowed on many models, but check each license and credit the original designer.'
          ],
          links: [
            ['Printables', 'https://www.printables.com'],
            ['MakerWorld', 'https://makerworld.com']
          ],
          tags: ['free', 'design', 'online', 'patience', 'creator']
        },
        {
          id: 't3', t: 'Grant Uplink', cost: 0, price: '$0', threat: 3, time: '1–3 months', odds: 3,
          sum: 'Teachers, club leaders, librarians and nonprofits can get printers funded. For a group with a real plan, this is one of the best zero-cost routes to a brand-new machine.',
          steps: [
            'US public school teachers: post a classroom project request on DonorsChoose',
            'Ask your school, PTA or booster club whether there is a technology budget',
            'Search for local community-foundation, library and STEM mini-grants',
            'Write a one-page plan: what students or members will make and learn',
            'Share the campaign with family and local businesses'
          ],
          tips: [
            'A clear lesson plan ("students design and test prosthetic-hand prototypes") wins far more funding than "we want a printer".',
            'Ask for filament and spare parts in the same request.'
          ],
          links: [
            ['DonorsChoose', 'https://www.donorschoose.org']
          ],
          tags: ['free', 'school', 'writing']
        },
        {
          id: 't4', t: 'Join a Robotics or Maker Crew', cost: 0, price: '$0', threat: 2, time: 'weeks', odds: 2,
          sum: 'Robotics teams, school maker clubs, scout troops and 4-H groups often own printers and need people who can run them. Adults can volunteer as mentors.',
          steps: [
            'Find local robotics teams, maker clubs or STEM groups',
            'Join as a member, or volunteer as a mentor',
            'Offer to run and maintain the group\'s printers',
            'Ask whether retired printers can go home with active members'
          ],
          tips: [
            'Being the "printer person" on a team is fantastic training, and you hear first when equipment is replaced.'
          ],
          links: [
            ['FIRST robotics', 'https://www.firstinspires.org']
          ],
          tags: ['free', 'school', 'social', 'local']
        },
        {
          id: 't5', t: 'Corporate Requisition', cost: 0, price: '$0', threat: 2, time: 'weeks', odds: 2,
          sum: 'If your job involves design, engineering, retail displays, teaching, IT or maintenance, a printer can be a legitimate work tool. Pitch it.',
          steps: [
            'List 3 work problems a printer could solve (prototypes, jigs, replacement parts, displays)',
            'Price a suitable printer plus a year of filament',
            'Pitch it to your manager as a small tool with a fast payback',
            'Volunteer to be the printer\'s operator',
            'Ask whether retired office equipment can go to staff'
          ],
          tips: [
            'Bring one real example: "This $2 printed bracket replaces a $40 part we order every month."'
          ],
          tags: ['free', 'work']
        },
        {
          id: 't6', t: 'Wishlist Transmission', cost: 0, price: '$0', threat: 1, time: 'until the next holiday', odds: 3,
          sum: 'The birthday and holiday route. Make it easy for people to pool money toward one printer instead of buying lots of separate gifts.',
          steps: [
            'Pick a specific printer model and save a link to it (this makes gifting easy)',
            'Tell family and friends you would love contributions toward one printer',
            'Set up a simple shared fund, or ask one person to collect',
            'Send every contributor a thank-you print'
          ],
          tips: [
            'Group gifts are normal for bigger items. A clear target makes it easy to say yes.'
          ],
          tags: ['free', 'social', 'gift']
        },
        {
          id: 't7', t: 'Giveaway Sweep', cost: 0, price: '$0', threat: 1, time: 'ongoing', odds: 1,
          sum: 'Brands and creators run printer giveaways regularly. Each entry is a long shot, but entering is free.',
          steps: [
            'Follow 3D printing YouTube channels and official brand accounts',
            'Enter giveaways from official, verified accounts only',
            'Join brand newsletters (they also announce sales)',
            'Cap it at about 10 minutes a week'
          ],
          warn: 'Never pay a "shipping fee" or enter card details to claim a prize. Real giveaways do not charge you. Scammers impersonate brands and creators in comments and DMs.',
          tags: ['free', 'online', 'luck']
        },
        {
          id: 't8', t: 'Reviewer Ascension', cost: 0, price: '$0', threat: 5, time: '6+ months', odds: 1,
          sum: 'Brands send printers to people with engaged audiences. It is a long game, but "getting a 3D printer from nothing" is itself good content.',
          steps: [
            'Pick a platform: YouTube, TikTok, Instagram or a blog',
            'Document your journey: designs, library prints, repairs, this very quest',
            'Post consistently for at least 3 months',
            'Once your audience is engaged, contact brands with a short media kit'
          ],
          tips: [
            'Small, focused channels can land review units. Brands care about engagement, not only follower counts.'
          ],
          tags: ['free', 'online', 'patience', 'creator']
        }
      ]
    },

    /* ───────────────────────────── 03 ───────────────────────────── */
    {
      id: 'access', code: '03', name: 'ACCESS NODES', route: 'USE FREE',
      color: '#4da3ff', icon: 'card', grid: [2, 1],
      blurb: 'You do not need to own a fabricator to use one. These nodes let you print now, build skills, and meet the people who give printers away.',
      quests: [
        {
          id: 'a1', t: 'Library Terminal', cost: 0, price: '$0–5', threat: 1, time: 'days', odds: null,
          sum: 'Many public libraries have 3D printers, often free or for a small per-gram fee. Some also lend equipment through a "Library of Things".',
          steps: [
            'Search your library\'s website for "3D printing" or "makerspace"',
            'Book a session or submit a print request',
            'Ask whether they lend equipment (a "Library of Things")',
            'Print your first object!'
          ],
          tips: [
            'Librarians often hear about donated equipment. Tell them you are looking for a printer of your own.'
          ],
          tags: ['access', 'local', 'free']
        },
        {
          id: 'a2', t: 'Makerspace Infiltration', cost: 1, price: '$0–60/mo', threat: 2, time: 'weeks', odds: null,
          sum: 'Makerspaces, hackerspaces and Fab Labs have printers, tools and experienced members. Many offer volunteer or scholarship memberships.',
          steps: [
            'Find makerspaces, hackerspaces or Fab Labs near you',
            'Go to an open house or a free intro night',
            'Ask about volunteer-for-membership or scholarship programs',
            'Complete the 3D printer orientation and safety training',
            'Make friends. Members often sell or give away their old printers'
          ],
          tips: [
            'Makerspace members upgrade constantly. You will rarely find a better place to hear about free or cheap printers.'
          ],
          links: [
            ['Fab Lab directory', 'https://www.fablabs.io/labs'],
            ['Hackerspace list', 'https://wiki.hackerspaces.org/List_of_Hacker_Spaces']
          ],
          tags: ['access', 'local', 'social']
        },
        {
          id: 'a3', t: 'Campus Fab Lab', cost: 0, price: '$0–class fee', threat: 2, time: 'weeks', odds: null,
          sum: 'Schools, colleges and universities often have printers in the library, engineering or art departments. Community colleges may offer cheap classes that include lab access.',
          steps: [
            'Ask your school or college library, engineering or art department about printer access',
            'Take any intro workshop that grants lab access',
            'Check community-college continuing-education classes for 3D printing or CAD',
            'Ask lab staff what happens to printers when they are replaced'
          ],
          tags: ['access', 'school']
        },
        {
          id: 'a4', t: 'Ally\'s Fabricator', cost: 0, price: 'filament + snacks', threat: 1, time: 'days', odds: null,
          sum: 'Someone you know almost certainly has a printer. Learning on theirs means you will be ready on day one of owning yours.',
          steps: [
            'Find someone who prints (ask around, or in local groups)',
            'Offer to pay for filament and bring snacks',
            'Ask them to show you their workflow: slicing, leveling, maintenance',
            'Ask if you could borrow it for a weekend project'
          ],
          tips: [
            'Owners love showing off their setup. Ask good questions and you may be first in line when they upgrade.'
          ],
          tags: ['access', 'social']
        },
        {
          id: 'a5', t: 'Remote Fabrication Service', cost: 1, price: 'per print', threat: 1, time: '1–2 weeks', odds: null,
          sum: 'Online print services and local makers will print your files for you. Great for one-off parts and for testing your designs before you own a printer.',
          steps: [
            'Upload a model to an online print-service price comparison',
            'Compare with local makers (search "custom 3D printing near me")',
            'Order one print to see real-world quality',
            'Track what you spend. If it adds up, owning becomes cheaper fast'
          ],
          links: [
            ['Craftcloud price comparison', 'https://craftcloud3d.com']
          ],
          tags: ['access', 'online', 'cash']
        }
      ]
    },

    /* ───────────────────────────── 04 ───────────────────────────── */
    {
      id: 'barter', code: '04', name: 'BARTER NEXUS', route: 'TRADE',
      color: '#ff3fb4', icon: 'swap', grid: [0, 2],
      blurb: 'Credits are just one currency. Stuff, skills and time can all be swapped for a fabricator.',
      quests: [
        {
          id: 'x1', t: 'Inventory Scan', cost: 0, price: '$0', threat: 1, time: '1 day', odds: null,
          sum: 'Find out what you already own that someone else wants. Your closet is probably holding a printer\'s worth of trade value.',
          steps: [
            'List things you do not use: old consoles and games, GPUs, phones, tools, bikes, instruments, collectibles',
            'Look up what each actually sells for (sold listings on eBay are a good reference)',
            'Compare that to used printer prices in your area (see BRIEFING: Scout the Local Grid)',
            'Clean your best trade items and take good photos'
          ],
          tips: [
            'Tools, game gear and computer parts are popular with printer owners. They are often tinkerers too.'
          ],
          tags: ['trade', 'items']
        },
        {
          id: 'x2', t: 'Open Trade Channel', cost: 0, price: '$0', threat: 2, time: 'weeks', odds: 2,
          sum: 'Advertise that you will trade, and ask printer sellers directly whether they would take a swap.',
          steps: [
            'List your items with "open to trades for a 3D printer"',
            'Post in the barter section of Craigslist and local swap groups',
            'Message printer sellers: "Would you consider a trade for my ___?"',
            'Meet somewhere public and test both items before swapping'
          ],
          tips: [
            'Lead with photos of your item and stay flexible. "My item plus a little cash" deals close often.'
          ],
          warn: 'Meet in public, ideally at a police-station "safe exchange" spot. Bring a friend for bigger trades.',
          tags: ['trade', 'items', 'local']
        },
        {
          id: 'x3', t: 'Skill Exchange Protocol', cost: 0, price: '$0', threat: 2, time: 'weeks', odds: 2,
          sum: 'Your time and skills are currency. Plenty of printer owners would swap an unused machine for something they actually need done.',
          steps: [
            'List skills you can offer: tutoring, design, repairs, yard work, photos, coding, pet sitting, moving help',
            'Offer them to people with unused printers ("I\'ll build your website for your old Ender")',
            'Check local timebanks and skill-share groups',
            'Agree on the deal in writing (a text message is fine)'
          ],
          tips: [
            'Pair this with SALVAGE: Broadcast a Distress Signal. "I don\'t have cash, but I can help with ___" works.'
          ],
          tags: ['trade', 'skills', 'social']
        },
        {
          id: 'x4', t: 'Trade-Up Chain', cost: 0, price: '$0', threat: 4, time: 'months', odds: 1,
          sum: 'The classic trade-up: start with something small and trade up step by step, each swap a little more valuable, until you reach a printer. Takes patience, makes a great story.',
          steps: [
            'Pick a starting item',
            'Trade it for something slightly more valuable or more in demand',
            'Repeat, and record each trade in LOG → Signals',
            'Steer toward items printer owners want: tools, electronics, filament',
            'Make the final trade for a printer'
          ],
          tips: [
            'Post your chain publicly. People like helping a good story along, and it ties in with SIGNAL TOWERS: Reviewer Ascension.'
          ],
          tags: ['trade', 'items', 'patience', 'social']
        },
        {
          id: 'x5', t: 'Co-op Fabricator Pact', cost: 1, price: 'your share', threat: 2, time: 'weeks', odds: 3,
          sum: 'Pool money with friends for one shared printer. A $300 printer split four ways is $75 each.',
          steps: [
            'Find 2–4 friends who also want to print',
            'Agree on a printer and split the cost',
            'Agree on the rules: where it lives, filament costs, scheduling',
            'Decide what happens if someone leaves or it breaks',
            'Write the deal down and have everyone agree to it'
          ],
          tips: [
            'Keep it at the house of the person who will maintain it. Others can send files.'
          ],
          tags: ['trade', 'cash', 'social']
        },
        {
          id: 'x6', t: 'Trade-In Window', cost: 2, price: 'discounted', threat: 2, time: 'when offered', odds: 2,
          sum: 'Brands and retailers sometimes run trade-in or upgrade promotions: hand in an old printer, get a discount on a new one. Combine it with a free broken printer from SALVAGE for a big discount.',
          steps: [
            'Search "[brand] 3D printer trade-in program" for your target brands',
            'Read the terms: some accept any brand, working or not',
            'Get an old printer cheap or free (SALVAGE WASTES)',
            'Trade it in during the promotion'
          ],
          tips: [
            'These promotions come and go. Join brand newsletters so you hear about them.'
          ],
          tags: ['trade', 'cash', 'online']
        }
      ]
    },

    /* ───────────────────────────── 05 ───────────────────────────── */
    {
      id: 'forge', code: '05', name: 'FORGE DEPTHS', route: 'BUILD',
      color: '#ff5533', icon: 'hammer', grid: [1, 2],
      blurb: 'Build the fabricator yourself. You get more machine for your money, and when it breaks you will know exactly how to fix it.',
      quests: [
        {
          id: 'f1', t: 'Builder\'s Training', cost: 1, price: '$20–50 tools', threat: 2, time: '1–2 weeks', odds: null,
          sum: 'Gear up before you build. A few basic skills turn a scary kit into a fun weekend.',
          steps: [
            'Get basic tools: hex keys, screwdrivers, flush cutters, needle-nose pliers',
            'Get a cheap multimeter and learn continuity and voltage checks',
            'Learn to crimp JST and Dupont connectors',
            'Learn basic soldering on scrap wire',
            'Watch a complete build video of the printer you are considering'
          ],
          tips: [
            'These same tools and skills fix free broken printers too. See SALVAGE: The Dead Machine.'
          ],
          tags: ['build', 'tinker', 'learn']
        },
        {
          id: 'f2', t: 'Kit Assembly', cost: 2, price: '$250–1,000+', threat: 3, time: 'a weekend–2 weeks', odds: 3,
          sum: 'Kits come with every part and step-by-step instructions. They are often cheaper than the assembled version, and you learn the machine inside and out.',
          steps: [
            'Compare kits: beginner-friendly kits (such as Prusa kits) or advanced kits (Voron-style)',
            'Check the build time: beginner kits take a weekend, Voron-class builds 20–40+ hours',
            'Read the whole assembly manual BEFORE ordering',
            'Clear a workspace and gather your tools',
            'Build it one chapter at a time and test as you go'
          ],
          tips: [
            'Prusa kits famously include a bag of gummy bears to reward you after each chapter. Steal that system.'
          ],
          links: [
            ['Prusa Research', 'https://www.prusa3d.com'],
            ['Voron Design', 'https://vorondesign.com']
          ],
          tags: ['build', 'tinker', 'cash']
        },
        {
          id: 'f3', t: 'The Voron Trial', boss: true, cost: 3, price: '$400–1,500', threat: 5, time: '1–3 months', odds: 3,
          sum: 'Voron printers are open-source, high-speed designs that you source and build yourself. A serious build, but one of the most respected machines in the hobby.',
          steps: [
            'Choose a design: Voron 0.2 (small), Trident or 2.4 (larger)',
            'Read the official sourcing guide and bill of materials (BOM)',
            'Get the printed parts: from a friend, a makerspace, or the community Print It Forward program',
            'Source hardware and electronics (watch for kits, group buys and sales)',
            'Build, wire, install Klipper firmware and tune'
          ],
          tips: [
            'Join the Voron community Discord before you start. Builders there help with every step.',
            'You can print the parts at a library or makerspace (see ACCESS NODES) — that is the RepRap spirit: printers making printers.'
          ],
          warn: 'Larger Vorons often use mains-powered heated beds. If you are not comfortable with mains wiring, have someone experienced check it before powering on.',
          links: [
            ['Voron Design', 'https://vorondesign.com'],
            ['Klipper firmware', 'https://www.klipper3d.org']
          ],
          tags: ['build', 'tinker', 'cash', 'patience']
        },
        {
          id: 'f4', t: 'Frankenprinter Rebuild', cost: 1, price: '$0–120', threat: 3, time: 'weeks', odds: 3,
          sum: 'Take a cheap or free old printer and rebuild it into something great. Fresh parts and a few upgrades can make an old machine print like a new one.',
          steps: [
            'Get a cheap or free old printer (see SALVAGE WASTES)',
            'Replace worn parts: nozzle, PTFE tube, belts, bed springs or silicone spacers',
            'Add a bed probe for automatic bed leveling',
            'Optional: run Klipper firmware on a spare single-board computer or an old laptop',
            'Print an upgrade part for the printer on the printer itself'
          ],
          tips: [
            'Klipper can make old printers noticeably faster and smoother. It runs on a small Linux computer next to the printer.'
          ],
          links: [
            ['Klipper firmware', 'https://www.klipper3d.org']
          ],
          tags: ['build', 'tinker', 'repair']
        },
        {
          id: 'f5', t: 'Scrapyard RepRap', boss: true, cost: 1, price: '$50–150', threat: 5, time: '1–3 months', odds: 2,
          sum: 'The scrapyard route: stepper motors from old 2D printers and scanners, rods and belts from dead machines, then a cheap controller board and hotend. It will not beat a modern budget printer, but it is very cheap and you will understand everything.',
          steps: [
            'Collect donor electronics: inkjet printers, scanners, old machines with steppers',
            'Salvage stepper motors, smooth rods, belts, bearings and end stops',
            'Follow an open RepRap design or an e-waste printer guide',
            'Buy what you cannot salvage: controller board, hotend, heated bed, power supply',
            'Assemble, calibrate and print'
          ],
          tips: [
            'The RepRap project started the whole home 3D printing revolution. Its wiki is a rabbit hole of open designs.'
          ],
          warn: 'Never open or modify mains power supplies. Use a properly enclosed, certified power supply, and ask for help with any mains wiring.',
          links: [
            ['RepRap project', 'https://reprap.org']
          ],
          tags: ['build', 'tinker', 'patience', 'free']
        },
        {
          id: 'f6', t: 'Group Buy Raid', cost: 2, price: 'bulk pricing', threat: 2, time: 'weeks–months', odds: 2,
          sum: 'Communities organize group buys to get bulk pricing on kits and parts. Watch for them if you are planning a build.',
          steps: [
            'Join printer communities and Discords for the design you want',
            'Watch for group buys and vendor sales',
            'Only join group buys run by organizers with a track record',
            'Pay with a buyer-protected method'
          ],
          warn: 'Group buys depend on trust. Avoid new organizers with no history, and never pay with methods that have no buyer protection.',
          tags: ['build', 'cash', 'online', 'patience']
        }
      ]
    },

    /* ───────────────────────────── 06 ───────────────────────────── */
    {
      id: 'credit', code: '06', name: 'CREDIT SPIRE', route: 'BUY',
      color: '#ffd23f', icon: 'coin', grid: [2, 2],
      blurb: 'Spend smart. Between used deals, refurbished units and sales, you rarely need to pay full price.',
      quests: [
        {
          id: 'c1', t: 'Used Market Recon', cost: 1, price: '$50–250', threat: 2, time: 'days–weeks', odds: 3,
          sum: 'The used market is full of good printers at a fraction of their new price, often with upgrades and spare filament thrown in.',
          steps: [
            'Search Facebook Marketplace, Craigslist, OfferUp and eBay for printers near you',
            'Note the typical price for each model, and plan to offer below it',
            'Favor popular models with easy-to-find parts',
            'Ask sellers: why are you selling, how old is it, what has been replaced, what extras are included?'
          ],
          tips: [
            'Bundles with spare nozzles, filament and upgrades are worth far more than the printer alone.'
          ],
          tags: ['cash', 'local', 'fast']
        },
        {
          id: 'c2', t: 'The Inspection', boss: true, cost: 1, price: '—', threat: 3, time: '1 hour', odds: null,
          sum: 'Before you hand over money (or trade goods) for a used printer, run this inspection. It catches most expensive problems.',
          steps: [
            'Ask the seller to have it powered on when you arrive',
            'Heat it: hotend to about 200 °C and bed to about 60 °C, with no errors',
            'Move every axis (from the menu, or by hand with power off): smooth, no grinding or catching',
            'Check that belts are tight and the frame is square, not wobbly or bent',
            'Watch it print a small part, or see a print it made this week',
            'Check the bed surface for gouges and the nozzle for heavy damage',
            'Confirm the power cable and any needed accessories are included'
          ],
          tips: [
            'Bring a small test model on a USB stick or SD card, already sliced for that printer.',
            'Problems you find are your negotiation leverage. See The Haggle Protocol.'
          ],
          tags: ['cash', 'local']
        },
        {
          id: 'c3', t: 'The Haggle Protocol', cost: 1, price: 'saves $$', threat: 2, time: '1 day', odds: 3,
          sum: 'Polite, prepared negotiation regularly takes 10–30% off used prices. Sellers mostly want a quick, easy sale.',
          steps: [
            'Know the typical local price before you message',
            'Be polite and fast: "I can pick up today with cash. Would you take $X?"',
            'Point to real issues from your inspection to justify a lower price',
            'Ask for extras: filament, spare nozzles, tools, upgrade parts',
            'Be ready to walk away'
          ],
          warn: 'For shipped items from strangers, never pay with gift cards, wire transfers or "friends and family" payments. Pay with buyer protection, or buy locally and pay after inspecting.',
          tags: ['cash', 'local', 'social']
        },
        {
          id: 'c4', t: 'Refurb Vault', cost: 2, price: 'often 10–30% off', threat: 1, time: 'days', odds: 3,
          sum: 'Refurbished and open-box printers are often nearly new for noticeably less, sometimes with a warranty.',
          steps: [
            'Check the manufacturer\'s official refurbished or outlet store',
            'Check retailer open-box and returned-item sections',
            'Compare warranties: manufacturer-refurbished units often include one',
            'Check the return window before you buy'
          ],
          tags: ['cash', 'online', 'fast', 'easy']
        },
        {
          id: 'c5', t: 'Sale-Cycle Ambush', cost: 2, price: 'sale price', threat: 1, time: 'weeks–months', odds: 3,
          sum: 'Printer prices swing a lot during sales. Pick your target, set alerts, and strike when the price drops.',
          steps: [
            'Pick 2–3 target models',
            'Set price alerts with a price tracker',
            'Follow deal communities for 3D printers',
            'Know the big windows: Black Friday / Cyber Monday, Prime Day, brand anniversary sales, 11.11, new-model launches',
            'Buy when your target hits your target price'
          ],
          tips: [
            'When a brand launches a new model, the previous one often gets a big price drop.'
          ],
          links: [
            ['r/3Dprintingdeals', 'https://www.reddit.com/r/3Dprintingdeals/'],
            ['Slickdeals', 'https://slickdeals.net'],
            ['camelcamelcamel price tracker', 'https://camelcamelcamel.com']
          ],
          tags: ['cash', 'online', 'patience']
        },
        {
          id: 'c6', t: 'Entry-Class Acquisition', cost: 2, price: '$150–450', threat: 1, time: 'days', odds: 3,
          sum: 'Buying new is the fastest, least risky route. Modern budget printers are dramatically better than the ones from a few years ago, with auto-leveling and fast, reliable printing.',
          steps: [
            'Shortlist 3 printers in your budget',
            'Watch at least 2 independent reviews of each',
            'Check parts availability and community size for each one',
            'Add up the total: printer + shipping + tax + first filament',
            'Buy from the official store or an authorized retailer'
          ],
          tips: [
            'Popular beginner picks as of 2026 include the Bambu Lab A1 / A1 mini, Elegoo Centauri Carbon, Creality Ender-3 V3 / K-series, Prusa MINI+ / Core One, and Sovol and Anycubic models. Prices and models change quickly, so check current reviews.',
            'Want it to just work? Choose a newer machine with auto bed leveling. Want to learn and tinker? Open designs are great teachers.'
          ],
          tags: ['cash', 'easy', 'fast']
        },
        {
          id: 'c7', t: 'Discount Stacking', cost: 2, price: 'saves $', threat: 1, time: '1 day', odds: 2,
          sum: 'Stack every discount you can get: education pricing, first-order codes, cashback and reward points.',
          steps: [
            'Check for student, teacher and education discounts',
            'Sign up for the brand newsletter: many give a first-order code',
            'Use a cashback portal or card rewards on the purchase',
            'Redeem points you already have (cards, stores, apps) for gift cards'
          ],
          tips: [
            'Reward points you have already earned are basically free credits.'
          ],
          tags: ['cash', 'online']
        },
        {
          id: 'c8', t: 'Credit Generation', cost: 0, price: '$0', threat: 2, time: 'weeks', odds: 3,
          sum: 'Fund the printer yourself: sell what you do not need and pick up a short side gig, then pour it all into the Credit Cache.',
          steps: [
            'Sell unused stuff (see BARTER: Inventory Scan)',
            'Pick up a short side gig: tutoring, odd jobs, deliveries, babysitting',
            'Add every dollar to LOG → Credit Cache',
            'Check your progress weekly'
          ],
          tips: [
            'Once you own a printer, it can pay itself back. See FABRICATION CORE: Make It Pay Back.'
          ],
          tags: ['cash', 'work', 'items']
        },
        {
          id: 'c9', t: 'Payment Plans (Caution Zone)', cost: 2, price: 'monthly', threat: 3, time: 'immediate', odds: 3,
          sum: 'Some stores offer 0% payment plans. They can work if you pay on time; they are a trap if you do not.',
          steps: [
            'Only consider true 0% plans you can pay off in full, on time',
            'Read the terms: missed payments can add fees or high interest',
            'Set up automatic payments',
            'Calculate: could you save the same amount in a few months instead?'
          ],
          warn: 'If the payments would stretch your budget, use a free, trade or used route instead. A printer is not worth debt stress.',
          tags: ['cash', 'fast', 'debt']
        }
      ]
    },

    /* ───────────────────────────── 07 ───────────────────────────── */
    {
      id: 'core', code: '07', name: 'FABRICATION CORE', route: 'POST-ACQUISITION',
      color: '#b98cff', icon: 'printer', grid: [1, 3], locked: true,
      blurb: 'FABRICATOR ONLINE. New zone unlocked: dial in your machine, keep it healthy, and make it pay for itself.',
      quests: [
        {
          id: 'p1', t: 'Power-On Sequence', cost: 0, price: '$0', threat: 1, time: '1–3 hours', odds: null,
          sum: 'Unbox (or haul home), set up, and get the machine ready for its first print.',
          steps: [
            'Inspect for shipping or transport damage',
            'Assemble it, or check every screw and belt on a used machine',
            'Update the firmware from the official source',
            'Load PLA filament (the easiest material to start with)',
            'Set up your printer\'s profile in your slicer'
          ],
          tags: ['post']
        },
        {
          id: 'p2', t: 'The First Layer', boss: true, cost: 0, price: '$0', threat: 3, time: '1 evening', odds: null,
          sum: 'The first layer decides whether a print succeeds. Defeat this boss and most printing problems disappear.',
          steps: [
            'Clean the build plate with dish soap and water (or isopropyl alcohol)',
            'Level the bed, or run the automatic leveling',
            'Print a first-layer test pattern',
            'Adjust the Z offset until lines are slightly squished, smooth and touching',
            'Print a calibration cube or the classic benchmark boat'
          ],
          tips: [
            'Fingerprints ruin adhesion. Hold the plate by its edges.'
          ],
          tags: ['post']
        },
        {
          id: 'p3', t: 'Calibration Suite', cost: 0, price: '$0', threat: 3, time: 'a weekend', odds: null,
          sum: 'Tune your machine for your filament. Each calibration takes one small print.',
          steps: [
            'Print a temperature tower to find the best temperature for your filament',
            'Run a flow-rate calibration',
            'Run a retraction test to reduce stringing',
            'Run pressure advance / linear advance calibration if your printer supports it',
            'Save the results as your own filament profile'
          ],
          tips: [
            'OrcaSlicer includes built-in calibration tests for most of these.'
          ],
          tags: ['post']
        },
        {
          id: 'p4', t: 'Maintenance Routine', cost: 1, price: '$10–30', threat: 2, time: 'ongoing', odds: null,
          sum: 'A little regular maintenance prevents most failures.',
          steps: [
            'Store filament dry: a sealed bin with desiccant packs',
            'Keep the bed clean and the nozzle free of plastic buildup',
            'Check belt tension and screws monthly',
            'Clean and lubricate rods or rails as the manual recommends',
            'Keep a spare nozzle and PTFE tube on hand'
          ],
          tips: [
            'Wet filament pops, strings and turns brittle. Drying it fixes "mystery" print problems surprisingly often.'
          ],
          tags: ['post']
        },
        {
          id: 'p5', t: 'Self-Upgrade Module', cost: 0, price: 'filament', threat: 2, time: 'weeks', odds: null,
          sum: 'Print useful upgrades for your printer and your space.',
          steps: [
            'Print a spool holder or filament guide',
            'Print a tool holder for your printer tools',
            'Print a cable organizer for your setup',
            'Fix or replace something around the house with a print'
          ],
          tags: ['post']
        },
        {
          id: 'p6', t: 'Make It Pay Back', cost: 0, price: 'earns $', threat: 3, time: 'ongoing', odds: null,
          sum: 'Turn your printer into a small income source and earn back what it cost.',
          steps: [
            'Fix things at home with prints instead of buying replacements',
            'Offer custom prints to friends and family for filament cost plus your time',
            'Sell your own original designs or prints',
            'Check model licenses before selling prints of other people\'s designs (many free models are non-commercial)',
            'Log your earnings in the Credit Cache'
          ],
          tags: ['post']
        },
        {
          id: 'p7', t: 'Pay It Forward', cost: 0, price: 'filament', threat: 1, time: 'ongoing', odds: null,
          sum: 'Someone helped you get here. Close the loop.',
          steps: [
            'Send thank-you prints to everyone who helped you',
            'Print parts for someone else\'s printer build',
            'Help a newcomer get their first printer working',
            'When you upgrade one day, give your old printer to someone starting out'
          ],
          tips: [
            'This is how the whole free-printer ecosystem works. You are the veteran now.'
          ],
          tags: ['post']
        }
      ]
    }
  ],

  /* NOZ-1 field tips, shown on the map screen. */
  TIPS: [
    'Free printers usually need one cheap fix. A few dollars of parts turns "broken" into "working".',
    'Pickup speed wins giveaways. "I can come today" beats nearly every other reply.',
    'Search misspellings: "3d printor", "ender3", "creallity". Fewer people find those listings.',
    'Popular models mean cheap parts and a fix for every problem. Prioritize them.',
    'PLA first. It is the easiest material to learn on.',
    'Dry filament prints better. Damp filament pops, strings and turns brittle.',
    'Bed adhesion problems? Clean the plate first. Fingerprints are the enemy.',
    'A slow printer still makes great parts.',
    'Always say thanks with a print. Goodwill brings more leads.',
    'Check model licenses before selling prints of someone else\'s design.',
    'Real giveaways never charge a "shipping fee". That is a scam.',
    'Combine routes: free broken printer → repair skills → a working machine or a trade-up.',
    'Libraries and makerspaces are scouting grounds. The people there know who is upgrading.',
    'Every model you design now is ready to print the day you get a printer.',
    'The weeks after big sales are prime time for cheap used printers.',
    'Smoke detector in the printer room: non-negotiable gear.',
    'Inspect before you pay. Heat, move, print: if all three work, you are in good shape.',
    'Ask for the extras. Spare nozzles and half-used spools add real value to a deal.'
  ],

  /* Route scanner: each answer adds weight to tags; quests score by their tags. */
  QUIZ: [
    {
      q: 'What is your credit budget?',
      a: [
        ['$0. Free or bust.', { free: 5, access: 3, trade: 2, repair: 1, cash: -5, debt: -3 }],
        ['Under $150', { free: 3, trade: 3, repair: 2, cash: 1, local: 1, debt: -1 }],
        ['$150–400', { cash: 3, easy: 2, trade: 1, build: 1 }],
        ['$400+', { cash: 4, easy: 3, build: 2, debt: -5 }]
      ]
    },
    {
      q: 'How soon do you want a printer?',
      a: [
        ['ASAP, within days', { fast: 4, cash: 1, patience: -3 }],
        ['Within a few weeks', { fast: 1, local: 2 }],
        ['Months is fine', { patience: 3, design: 1, creator: 1 }]
      ]
    },
    {
      q: 'How do you feel about tinkering and repairs?',
      a: [
        ['I just want it to work', { easy: 4, tinker: -3, repair: -2 }],
        ['Some fiddling is fine', { repair: 2, tinker: 1 }],
        ['I love building and fixing things', { tinker: 4, build: 4, repair: 3 }]
      ]
    },
    {
      q: 'What can you trade?',
      a: [
        ['Stuff I do not use anymore', { items: 4, trade: 2 }],
        ['Skills or time', { skills: 4, trade: 1, work: 1 }],
        ['Both', { items: 3, skills: 3, trade: 3 }],
        ['Not much right now', { social: 1 }]
      ]
    },
    {
      q: 'Which of these describes you?',
      a: [
        ['Student, teacher, or club/team member', { school: 5, writing: 3 }],
        ['I have a job where a printer could help', { work: 4 }],
        ['Both', { school: 3, work: 3, writing: 2 }],
        ['Neither', { online: 1, local: 1 }]
      ]
    },
    {
      q: 'How comfortable are you asking people for things?',
      a: [
        ['Totally fine posting and asking around', { social: 4, local: 2, gift: 2 }],
        ['I would rather stay online', { online: 3, social: -2 }],
        ['Somewhere in between', { social: 1, online: 1 }]
      ]
    },
    {
      q: 'Interested in designing your own 3D models?',
      a: [
        ['Yes! I want to learn or already can', { design: 4, creator: 2 }],
        ['Maybe later', { design: 1 }],
        ['Not really', { design: -3, creator: -2 }]
      ]
    }
  ],

  /* Pilot ranks by level. */
  RANKS: [
    'SCRAP DRONE', 'SALVAGER', 'SIGNAL SEEKER', 'GRID RUNNER', 'TINKER UNIT',
    'HOTEND ADEPT', 'GANTRY KNIGHT', 'LAYER LORD', 'MASTER FABRICATOR', 'OMNIFORGE'
  ]
};
